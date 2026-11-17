/* The single source of truth. The 3D engine and the interface both read this store and
   change it through the actions below. */
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { BUILTIN_ITEMS, BUILTIN_PLANS, STARTING_LAYOUTS } from '../data';
import type { Catalog } from '../model/catalog';
import { mergeCatalog, ownItemId, specFor } from '../model/catalog';
import { cloneEntries, elevated, newLayout, rotated, seedEntries } from '../model/layout';
import type { CatalogItem, Entry, ItemOverride, Layout, Light, Mode, Plan, Status, WallMode } from '../model/types';
import { uid } from '../model/units';
import { loadLibrary, saveLibrary } from './library';
import { fresh, prefs, urlOption } from './prefs';

export interface AppState {
  ready: boolean;
  plans: Record<string, Plan>;
  /** the working catalog: shipped items plus your own, with your edits applied */
  items: Catalog;
  /** pieces added in the app */
  ownItems: CatalogItem[];
  /** size and status edits to any item, by item id */
  overrides: Record<string, ItemOverride>;
  layouts: Record<string, Layout>;
  /** ids of starting-layout pieces already introduced, per plan */
  seeded: Record<string, string[]>;
  planId: string;
  layoutId: string;
  mode: Mode;
  light: Light;
  hq: boolean;
  walls: WallMode;
  trayOpen: boolean;
  trayGroup: string;
  measureOn: boolean;
  measureText: string;
  selected: string | null;
  /** the see-through piece being placed from the catalog; not part of the layout yet */
  placing: Entry | null;
  placingSticky: boolean;
  /** the selected or placing piece overlaps a wall, fixture or another piece */
  overlap: boolean;
  anyDoorClosed: boolean;
  toast: { id: number; msg: string } | null;
  thumbs: Record<string, string>;
  /** the add-or-edit piece dialog: null when closed, id null for a new piece */
  editor: { id: string | null } | null;
  past: Entry[][];
  future: Entry[][];
}

const HISTORY_LIMIT = 100;
const MODES: Mode[] = ['overview', 'plan', 'walk'];
const LIGHTS: Light[] = ['morning', 'midday', 'sunset', 'night'];
const WALL_MODES: WallMode[] = ['up', 'auto', 'down'];

const byId = <T extends { id: string }>(list: T[]): Record<string, T> => Object.fromEntries(list.map((x) => [x.id, x]));

function initialState(): AppState {
  const plans = byId(BUILTIN_PLANS);
  const wantPlan = urlOption('plan') || prefs.get('plan', '');
  const planId = plans[wantPlan] ? wantPlan : BUILTIN_PLANS[0].id;
  const view = urlOption('view') as Mode | null;
  const light = urlOption('light') as Light | null;
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const wide = typeof innerWidth === 'undefined' || innerWidth > 900;
  const flag = (name: string, fallback: boolean): boolean => {
    const v = urlOption(name);
    return v == null ? fallback : v === '1';
  };
  const wallsOption = ({ cut: 'down', down: 'down', full: 'up', up: 'up', auto: 'auto' } as Record<string, WallMode>)[urlOption('walls') || ''];
  const wallsSaved = prefs.get<WallMode>('walls', 'auto');
  return {
    ready: false,
    plans,
    items: mergeCatalog(BUILTIN_ITEMS, [], {}),
    ownItems: [],
    overrides: {},
    layouts: {},
    seeded: {},
    planId,
    layoutId: '',
    mode: view && MODES.includes(view) ? view : prefs.get<Mode>('mode', 'overview'),
    light: light && LIGHTS.includes(light) ? light : prefs.get<Light>('light', 'sunset'),
    hq: flag('hq', prefs.get('hq', !coarse && wide)),
    walls: wallsOption || (WALL_MODES.includes(wallsSaved) ? wallsSaved : 'auto'),
    trayOpen: flag('tray', prefs.get('tray', typeof innerWidth === 'undefined' || innerWidth > 720)),
    trayGroup: prefs.get('trayGroup', 'ours'),
    editor: null,
    measureOn: false,
    measureText: '',
    selected: null,
    placing: null,
    placingSticky: false,
    overlap: false,
    anyDoorClosed: true,
    toast: null,
    thumbs: {},
    past: [],
    future: []
  };
}

export const store = createStore<AppState>(() => initialState());
export const getState = store.getState;
const set = store.setState;

export function useApp<T>(selector: (s: AppState) => T): T {
  return useStore(store, selector);
}

/* ---------- reading ---------- */
export const currentPlan = (s: AppState = getState()): Plan => s.plans[s.planId];
export const currentLayout = (s: AppState = getState()): Layout | undefined => s.layouts[s.layoutId];
const NO_ENTRIES: Entry[] = [];
export const currentEntries = (s: AppState = getState()): Entry[] => s.layouts[s.layoutId]?.entries ?? NO_ENTRIES;
export const planLayouts = (s: AppState = getState()): Layout[] =>
  Object.values(s.layouts).filter((l) => l.planId === s.planId).sort((a, b) => a.name.localeCompare(b.name));
export const selectedEntry = (s: AppState = getState()): Entry | null =>
  s.placing || currentEntries(s).find((e) => e.uid === s.selected) || null;

/* ---------- history ---------- */
let coalesceKey = '';
let coalesceAt = 0;
let gesture: Entry[] | null = null;

interface CommitOptions {
  /** false for in-between steps of a drag */
  history?: boolean;
  /** edits sharing a key within a short time collapse into one undo step */
  coalesce?: string;
}

function commit(next: Entry[], opts: CommitOptions = {}): void {
  const s = getState();
  const layout = currentLayout(s);
  if (!layout) return;
  const patch: Partial<AppState> = {
    layouts: { ...s.layouts, [layout.id]: { ...layout, entries: next, updatedAt: Date.now() } }
  };
  if (opts.history !== false && !gesture) {
    const now = Date.now();
    const merge = !!opts.coalesce && opts.coalesce === coalesceKey && now - coalesceAt < 800;
    coalesceKey = opts.coalesce || '';
    coalesceAt = now;
    if (!merge) patch.past = [...s.past, cloneEntries(layout.entries)].slice(-HISTORY_LIMIT);
    patch.future = [];
  }
  set(patch);
}

const sameEntries = (a: Entry[], b: Entry[]): boolean => JSON.stringify(a) === JSON.stringify(b);

function restore(entries: Entry[], patch: Partial<AppState>): void {
  const s = getState();
  const layout = currentLayout(s);
  if (!layout) return;
  const selected = entries.some((e) => e.uid === s.selected) ? s.selected : null;
  coalesceKey = '';
  set({ ...patch, selected, layouts: { ...s.layouts, [layout.id]: { ...layout, entries, updatedAt: Date.now() } } });
}

/* ---------- actions ---------- */
export const actions = {
  /** Start of a drag: everything until `endGesture` becomes one undo step. */
  beginGesture(): void {
    if (!gesture) gesture = cloneEntries(currentEntries());
  },
  endGesture(): void {
    if (!gesture) return;
    const before = gesture;
    gesture = null;
    const s = getState();
    if (!sameEntries(before, currentEntries(s))) {
      coalesceKey = '';
      set({ past: [...s.past, before].slice(-HISTORY_LIMIT), future: [] });
    }
  },

  undo(): void {
    const s = getState();
    if (!s.past.length) return;
    const prev = s.past[s.past.length - 1];
    restore(prev, { past: s.past.slice(0, -1), future: [...s.future, cloneEntries(currentEntries(s))] });
  },
  redo(): void {
    const s = getState();
    if (!s.future.length) return;
    const next = s.future[s.future.length - 1];
    restore(next, { future: s.future.slice(0, -1), past: [...s.past, cloneEntries(currentEntries(s))] });
  },

  select(id: string | null): void {
    if (getState().selected !== id) set({ selected: id });
  },

  /** One step of a drag. A wall piece also turns to face out from the wall it snapped to. */
  moveEntry(id: string, x: number, y: number, rot?: number): void {
    commit(currentEntries().map((e) => (e.uid === id ? { ...e, x, y, rot: rot ?? e.rot } : e)), { history: false });
  },

  addEntry(entry: Entry, announce = true): Entry {
    commit([...currentEntries(), entry]);
    set({ selected: entry.uid });
    if (announce) actions.toast(`Added ${specFor(entry, getState().items).name}`);
    return entry;
  },

  rotateSelected(step: number): void {
    const s = getState();
    if (s.placing) {
      set({ placing: { ...s.placing, rot: rotated(s.placing.rot, step) } });
      return;
    }
    if (!s.selected) return;
    commit(currentEntries(s).map((e) => (e.uid === s.selected ? { ...e, rot: rotated(e.rot, step) } : e)));
  },

  nudgeSelected(dx: number, dy: number): void {
    const s = getState();
    if (s.placing) {
      set({ placing: { ...s.placing, x: s.placing.x + dx, y: s.placing.y + dy } });
      return;
    }
    if (!s.selected) return;
    commit(currentEntries(s).map((e) => (e.uid === s.selected ? { ...e, x: e.x + dx, y: e.y + dy } : e)), { coalesce: 'nudge:' + s.selected });
  },

  removeSelected(): void {
    const s = getState();
    if (s.placing) {
      set({ placing: null, placingSticky: false, selected: null });
      return;
    }
    const e = currentEntries(s).find((x) => x.uid === s.selected);
    if (!e) return;
    commit(currentEntries(s).filter((x) => x.uid !== e.uid));
    set({ selected: null });
    actions.toast(`Removed ${specFor(e, s.items).name}`);
  },

  duplicateSelected(): void {
    const s = getState();
    const e = currentEntries(s).find((x) => x.uid === s.selected);
    if (!e) return;
    const copy: Entry = { ...e, uid: uid(), x: e.x + 1, y: e.y + 1 };
    delete copy.id;
    actions.addEntry(copy);
  },

  setSize(id: string, size: string | number): void {
    const s = getState();
    if (s.placing && s.placing.uid === id) {
      set({ placing: { ...s.placing, size } });
      return;
    }
    commit(currentEntries(s).map((e) => (e.uid === id ? { ...e, size } : e)));
  },

  setSizeAll(itemId: string, size: string | number, label: string): void {
    const s = getState();
    let n = 0;
    commit(currentEntries(s).map((e) => {
      if (e.item !== itemId) return e;
      n++;
      return { ...e, size };
    }));
    actions.toast(`Set ${n} ${n === 1 ? 'piece' : 'pieces'} to ${label}`);
  },

  /** Raise or lower a wall-mounted piece or an adjustable desk, in inches. */
  setElev(delta: number): void {
    const s = getState();
    const e = selectedEntry(s);
    if (!e) return;
    const elev = elevated(e, s.items, currentPlan(s), delta);
    if (elev == null) return;
    if (s.placing) set({ placing: { ...s.placing, elev } });
    else commit(currentEntries(s).map((x) => (x.uid === e.uid ? { ...x, elev } : x)), { coalesce: 'elev:' + e.uid });
  },

  /** Switch a placed piece to another of its item's color variants. */
  setVariant(id: string, variant: string): void {
    const s = getState();
    if (s.placing && s.placing.uid === id) {
      set({ placing: { ...s.placing, variant } });
      return;
    }
    commit(currentEntries(s).map((e) => (e.uid === id ? { ...e, variant } : e)));
  },

  resetLayout(): void {
    const s = getState();
    commit(seedEntries(STARTING_LAYOUTS[s.planId] || []));
    set({ selected: null, placing: null, placingSticky: false });
    actions.toast('Furniture reset to the starting layout');
  },

  /* ----- the catalog ----- */
  /** Add a piece of your own, or replace one you added before. Returns its id. */
  saveOwnItem(item: Omit<CatalogItem, 'id'> & { id?: string }): string {
    const s = getState();
    const id = item.id || ownItemId(item.name, (x) => !!s.items[x]);
    const prev = s.ownItems.find((x) => x.id === id);
    const next: CatalogItem = { ...item, id, custom: true, rev: (prev?.rev || 0) + 1 };
    const ownItems = prev ? s.ownItems.map((x) => (x.id === id ? next : x)) : [...s.ownItems, next];
    set({ ownItems, items: mergeCatalog(BUILTIN_ITEMS, ownItems, s.overrides) });
    actions.toast(prev ? `Saved ${next.name}` : `Added ${next.name} to your pieces`);
    return id;
  },
  /** Remove one of your own pieces, along with every placed copy of it in every layout. */
  deleteOwnItem(id: string): void {
    const s = getState();
    const item = s.ownItems.find((x) => x.id === id);
    if (!item) return;
    const ownItems = s.ownItems.filter((x) => x.id !== id);
    const overrides = { ...s.overrides };
    delete overrides[id];
    const layouts: Record<string, Layout> = {};
    for (const [k, l] of Object.entries(s.layouts)) {
      layouts[k] = l.entries.some((e) => e.item === id) ? { ...l, entries: l.entries.filter((e) => e.item !== id), updatedAt: Date.now() } : l;
    }
    gesture = null;
    set({
      ownItems, overrides, layouts,
      items: mergeCatalog(BUILTIN_ITEMS, ownItems, overrides),
      past: [], future: [],
      selected: null,
      placing: s.placing && s.placing.item === id ? null : s.placing
    });
    actions.toast(`Deleted ${item.name}`);
  },
  /** Correct an item's overall size in inches. Applies to every placed copy. */
  setItemSize(id: string, size: { w?: number; d?: number; h?: number }): void {
    const s = getState();
    const item = s.items[id];
    if (!item || item.sizes) return;
    const clean = (v: number | undefined, fallback: number) => (v != null && Number.isFinite(v) && v > 0 ? Math.min(600, Math.round(v * 100) / 100) : fallback);
    const prev = s.overrides[id] || {};
    const o: ItemOverride = { ...prev, w: clean(size.w, item.w), d: clean(size.d, item.d), h: clean(size.h, item.h), rev: (prev.rev || 0) + 1 };
    const overrides = { ...s.overrides, [id]: o };
    set({ overrides, items: mergeCatalog(BUILTIN_ITEMS, s.ownItems, overrides) });
  },
  /** Go back to the size an item shipped with. */
  resetItemSize(id: string): void {
    const s = getState();
    const prev = s.overrides[id];
    if (!prev) return;
    const o: ItemOverride = { rev: (prev.rev || 0) + 1 };
    if (prev.status) o.status = prev.status;
    const overrides = { ...s.overrides, [id]: o };
    set({ overrides, items: mergeCatalog(BUILTIN_ITEMS, s.ownItems, overrides) });
    actions.toast('Size restored');
  },
  setItemStatus(id: string, status: Status): void {
    const s = getState();
    if (!s.items[id]) return;
    const overrides = { ...s.overrides, [id]: { ...(s.overrides[id] || {}), status } };
    set({ overrides, items: mergeCatalog(BUILTIN_ITEMS, s.ownItems, overrides) });
  },

  /* ----- placing a new piece ----- */
  setPlacing(entry: Entry | null, sticky = false): void {
    set({ placing: entry, placingSticky: !!entry && sticky, selected: entry ? null : getState().selected });
  },
  movePlacing(x: number, y: number, rot?: number): void {
    const p = getState().placing;
    if (p) set({ placing: { ...p, x, y, rot: rot ?? p.rot } });
  },
  /** Turns the see-through piece into a real one. Returns it, or null if nothing was being placed. */
  commitPlacing(): Entry | null {
    const p = getState().placing;
    if (!p) return null;
    set({ placing: null, placingSticky: false });
    commit([...currentEntries(), p]);
    set({ selected: p.uid });
    return p;
  },
  cancelPlacing(): void {
    if (getState().placing) set({ placing: null, placingSticky: false });
  },

  /* ----- layouts ----- */
  switchLayout(id: string): void {
    const s = getState();
    if (!s.layouts[id] || id === s.layoutId) return;
    gesture = null;
    set({ layoutId: id, selected: null, placing: null, placingSticky: false, past: [], future: [] });
    prefs.set('layout:' + s.planId, id);
  },
  createLayout(name: string, from: 'starting' | 'copy' | 'empty'): void {
    const s = getState();
    const entries = from === 'copy'
      ? currentEntries(s).map((e) => ({ ...e, uid: uid() }))
      : from === 'starting' ? seedEntries(STARTING_LAYOUTS[s.planId] || []) : [];
    const layout = newLayout(s.planId, name, entries);
    set({ layouts: { ...s.layouts, [layout.id]: layout } });
    actions.switchLayout(layout.id);
    actions.toast(`Now editing “${name}”`);
  },
  renameLayout(name: string): void {
    const s = getState();
    const layout = currentLayout(s);
    if (!layout || !name.trim()) return;
    set({ layouts: { ...s.layouts, [layout.id]: { ...layout, name: name.trim(), updatedAt: Date.now() } } });
  },
  deleteLayout(): void {
    const s = getState();
    const layout = currentLayout(s);
    const others = planLayouts(s).filter((l) => l.id !== s.layoutId);
    if (!layout || !others.length) return;
    const layouts = { ...s.layouts };
    delete layouts[layout.id];
    set({ layouts });
    actions.switchLayout(others[0].id);
    actions.toast(`Deleted “${layout.name}”`);
  },

  /* ----- plans ----- */
  setPlan(id: string): void {
    const s = getState();
    if (!s.plans[id] || id === s.planId) return;
    gesture = null;
    set({ planId: id, selected: null, placing: null, placingSticky: false, past: [], future: [], measureOn: false, overlap: false });
    prefs.set('plan', id);
    ensureLayout();
  },

  /* ----- view ----- */
  setMode(mode: Mode): void {
    set({ mode, ...(mode === 'walk' ? { measureOn: false, placing: null, placingSticky: false, selected: null } : {}) });
    prefs.set('mode', mode);
  },
  setLight(light: Light): void {
    set({ light });
    prefs.set('light', light);
  },
  setHq(hq: boolean): void {
    set({ hq });
    prefs.set('hq', hq);
  },
  setWalls(walls: WallMode): void {
    set({ walls });
    prefs.set('walls', walls);
  },
  setTrayOpen(trayOpen: boolean): void {
    set({ trayOpen, ...(trayOpen ? {} : { placing: null, placingSticky: false }) });
    prefs.set('tray', trayOpen);
  },
  setTrayGroup(trayGroup: string): void {
    set({ trayGroup });
    prefs.set('trayGroup', trayGroup);
  },
  setMeasure(measureOn: boolean): void {
    set({ measureOn, measureText: measureOn ? 'Click a start point on the floor. Lines snap straight near 0° and 90°.' : '' });
  },
  setMeasureText(measureText: string): void {
    set({ measureText });
  },
  setOverlap(overlap: boolean): void {
    if (getState().overlap !== overlap) set({ overlap });
  },
  setAnyDoorClosed(anyDoorClosed: boolean): void {
    if (getState().anyDoorClosed !== anyDoorClosed) set({ anyDoorClosed });
  },
  setThumb(id: string, url: string): void {
    set({ thumbs: { ...getState().thumbs, [id]: url } });
  },
  /** Open the dialog to add a piece (null) or edit one of your own. */
  openEditor(id: string | null): void {
    set({ editor: { id } });
  },
  closeEditor(): void {
    set({ editor: null });
  },
  toast(msg: string): void {
    set({ toast: { id: Date.now() + Math.random(), msg } });
  }
};

/* ---------- layouts for the current plan ---------- */

/** Makes sure the current plan has an active layout, and adds starting pieces it has not seen yet. */
function ensureLayout(): void {
  const s = getState();
  const seeds = STARTING_LAYOUTS[s.planId] || [];
  const mine = planLayouts(s);
  let layouts = s.layouts;
  let layoutId = prefs.get('layout:' + s.planId, '');
  if (!mine.length) {
    const first = newLayout(s.planId, 'Main', seedEntries(seeds));
    layouts = { ...layouts, [first.id]: first };
    layoutId = first.id;
  } else {
    if (!layouts[layoutId] || layouts[layoutId].planId !== s.planId) layoutId = mine.sort((a, b) => b.updatedAt - a.updatedAt)[0].id;
    // Pieces added to the starting layout after an arrangement was saved still appear, once.
    const seen = s.seeded[s.planId] || [];
    const unseen = seeds.filter((p) => !seen.includes(p.id));
    if (unseen.length) {
      const layout = layouts[layoutId];
      layouts = { ...layouts, [layoutId]: { ...layout, entries: layout.entries.concat(seedEntries(unseen)) } };
    }
  }
  set({ layouts, layoutId, seeded: { ...s.seeded, [s.planId]: seeds.map((p) => p.id) }, past: [], future: [] });
}

/* ---------- start-up and saving ---------- */
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving = false;

export async function initStore(): Promise<void> {
  const saved = fresh ? null : await loadLibrary();
  if (saved) {
    set({
      layouts: saved.layouts,
      seeded: saved.seeded,
      ownItems: saved.ownItems,
      overrides: saved.overrides,
      items: mergeCatalog(BUILTIN_ITEMS, saved.ownItems, saved.overrides)
    });
  }
  ensureLayout();
  set({ ready: true });

  if (fresh || saving) return;
  saving = true;
  store.subscribe((s, prev) => {
    if (s.layouts === prev.layouts && s.seeded === prev.seeded && s.ownItems === prev.ownItems && s.overrides === prev.overrides) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const now = getState();
      void saveLibrary({ layouts: now.layouts, seeded: now.seeded, ownItems: now.ownItems, overrides: now.overrides });
    }, 400);
  });
}
