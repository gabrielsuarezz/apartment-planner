/* The single source of truth. The 3D engine and the interface both read this store and
   change it through the actions below. */
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { BUILTIN_ITEMS, BUILTIN_PLANS, STARTING_LAYOUTS, TURNED } from '../data';
import { mirrorEntries } from '../model/mirror';
import type { Catalog } from '../model/catalog';
import { mergeCatalog, ownItemId, specFor, swapOptions } from '../model/catalog';
import { rotateAbout } from '../model/geometry';
import { carried, cloneEntries, elevated, footprint, newLayout, planSurfaces, rehung, ridersOf, rotated, seedEntries, swapped, wrapRot } from '../model/layout';
import type { Collider } from '../model/layout';
import { fitPreset, presetFromEntries, presetFromRoom, roomEntries, scoreFit, shiftedEntries } from '../model/rooms';
import type { FitReport, PresetFit, RoomPreset } from '../model/rooms';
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
  /** interface sounds on */
  sound: boolean;
  /** the grid a moved piece's center snaps to, in inches */
  grid: number;
  trayOpen: boolean;
  trayGroup: string;
  measureOn: boolean;
  measureText: string;
  /** the piece whose card shows: the one picked last */
  selected: string | null;
  /** every picked piece, the card's piece last; more than one when several are picked */
  selection: string[];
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
  /** saved room presets, shared by every plan */
  presets: RoomPreset[];
  /** the save-as-preset dialog: a room's pieces, or (roomId null) the picked pieces */
  presetSave: { roomId: string | null } | null;
  /** photo mode: the interface is hidden to frame and save a picture */
  photo: boolean;
  /** the shopping list dialog is open */
  shoppingOpen: boolean;
  /** a preset being tried in a room: see-through pieces, not part of the layout yet */
  group: GroupPlacing | null;
  past: Entry[][];
  future: Entry[][];
}

export interface GroupPlacing {
  presetId: string;
  name: string;
  roomId: string;
  /** one per quarter turn, best first */
  fits: PresetFit[];
  index: number;
  /** how far the group has been dragged from where the fit put it, in feet */
  dx: number;
  dy: number;
  /** what is wrong where it is now */
  report: FitReport;
  /** pieces already in the room that placing it takes away */
  replace: string[];
}

const HISTORY_LIMIT = 100;
const MODES: Mode[] = ['overview', 'plan', 'walk'];
const LIGHTS: Light[] = ['morning', 'midday', 'sunset', 'night'];
const WALL_MODES: WallMode[] = ['up', 'auto', 'down'];
/** Snap grid choices, in inches. */
export const GRIDS = [1, 3, 6, 12];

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
    sound: flag('sound', prefs.get('sound', true)),
    grid: GRIDS.includes(prefs.get('grid', 1)) ? prefs.get('grid', 1) : 1,
    trayOpen: flag('tray', prefs.get('tray', typeof innerWidth === 'undefined' || innerWidth > 720)),
    trayGroup: prefs.get('trayGroup', 'ours'),
    editor: null,
    presets: [],
    presetSave: null,
    shoppingOpen: false,
    photo: false,
    group: null,
    measureOn: false,
    measureText: '',
    selected: null,
    selection: [],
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
/** Every picked piece that is in the layout, in the order they were picked. */
export const selectedEntries = (s: AppState = getState()): Entry[] => {
  const entries = currentEntries(s);
  return s.selection.map((id) => entries.find((e) => e.uid === id)).filter((e): e is Entry => !!e);
};

const NO_GHOSTS: Entry[] = [];
const ghostCache = new WeakMap<GroupPlacing, Entry[]>();
/** The see-through pieces of a preset being tried, where they are right now. */
export const groupEntries = (s: AppState = getState()): Entry[] => {
  const g = s.group;
  if (!g) return NO_GHOSTS;
  let list = ghostCache.get(g);
  if (!list) {
    list = shiftedEntries(g.fits[g.index].entries, g.dx, g.dy);
    ghostCache.set(g, list);
  }
  return list;
};

// The walls and built-ins of the plan on screen, which the 3D builder knows. The engine
// registers them; without an engine (tests), presets are judged on the room's shape alone.
let colliderSource: () => Collider[] = () => [];

/** A tried preset with its problems worked out again for where it is now. */
function rescored(g: GroupPlacing): GroupPlacing {
  const s = getState();
  const plan = currentPlan(s);
  const room = plan.rooms.find((r) => r.id === g.roomId);
  if (!room) return g;
  const fit = g.fits[g.index];
  const gone = new Set(g.replace);
  const others = currentEntries(s).filter((e) => !gone.has(e.uid));
  const report = scoreFit(shiftedEntries(fit.entries, g.dx, g.dy), { plan, room, catalog: s.items, walls: colliderSource(), others, allowed: fit.allowed });
  return { ...g, report };
}

/** The selection made of these pieces, with the last one showing its card. */
const choose = (ids: string[]): Pick<AppState, 'selection' | 'selected'> => ({ selection: ids, selected: ids.length ? ids[ids.length - 1] : null });
const NONE = choose([]);

/* ---------- history ---------- */
let coalesceKey = '';
let coalesceAt = 0;
let gesture: Entry[] | null = null;
// what rides on each piece moved during the current gesture, fixed when it first moves
let gestureRiders = new Map<string, string[]>();

/** What is resting on a placed piece right now. */
function ridersFor(id: string): string[] {
  const s = getState();
  const entries = currentEntries(s);
  const host = entries.find((e) => e.uid === id);
  return host ? ridersOf(host, entries, s.items, planSurfaces(currentPlan(s))) : [];
}

/** These pieces and whatever rests on them: everything that moves when they move together. */
export function withRiders(ids: string[]): string[] {
  const out = ids.slice();
  for (const id of ids) for (const r of ridersFor(id)) if (!out.includes(r)) out.push(r);
  return out;
}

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
  const kept = s.selection.filter((id) => entries.some((e) => e.uid === id));
  coalesceKey = '';
  set({ ...patch, ...choose(kept), layouts: { ...s.layouts, [layout.id]: { ...layout, entries, updatedAt: Date.now() } } });
}

/* ---------- actions ---------- */
export const actions = {
  /**
   * Start of a drag: everything until `endGesture` becomes one undo step. What rides on a
   * piece is fixed for the whole drag (when the drag begins for the piece named here, or
   * when any other piece first moves), so a table cannot scoop up things it passes under.
   */
  beginGesture(id?: string): void {
    if (gesture) return;
    gesture = cloneEntries(currentEntries());
    gestureRiders = new Map();
    if (id) gestureRiders.set(id, ridersFor(id));
  },
  endGesture(): void {
    if (!gesture) return;
    const before = gesture;
    gesture = null;
    gestureRiders = new Map();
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

  /** Pick one piece, or none. */
  select(id: string | null): void {
    const s = getState();
    if (s.selected === id && s.selection.length === (id ? 1 : 0)) return;
    set(choose(id ? [id] : []));
  },
  /** Add a piece to the picked ones, or take it out if it is already picked. */
  toggleSelect(id: string): void {
    const s = getState();
    set(choose(s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id]));
  },
  /** Pick several pieces at once (added to those already picked when `add`); the last shows its card. */
  selectMany(ids: string[], add = false): void {
    const s = getState();
    const known = new Set(currentEntries(s).map((e) => e.uid));
    const list = (add ? [...s.selection, ...ids] : ids).filter((id, i, all) => known.has(id) && all.indexOf(id) === i);
    set(choose(list));
  },
  selectAll(): void {
    actions.selectMany(currentEntries().map((e) => e.uid));
  },

  /** One step of dragging several pieces: every piece listed moves by the same amount. */
  moveBy(ids: string[], dx: number, dy: number): void {
    if (!dx && !dy) return;
    const moving = new Set(ids);
    commit(currentEntries().map((e) => (moving.has(e.uid) ? { ...e, x: e.x + dx, y: e.y + dy } : e)), { history: false });
  },

  /**
   * One step of a drag. A wall piece also turns to face out from the wall it snapped to, and
   * whatever rests on the piece goes with it: the `riders` given, or else what rested on it
   * when the drag began (or right now, outside a drag).
   */
  moveEntry(id: string, x: number, y: number, rot?: number, riders?: string[]): void {
    let along = riders;
    if (!along && gesture) {
      if (!gestureRiders.has(id)) gestureRiders.set(id, ridersFor(id));
      along = gestureRiders.get(id);
    }
    commit(carried(currentEntries(), id, { x, y, rot }, along ?? ridersFor(id)), { history: false });
  },

  addEntry(entry: Entry, announce = true): Entry {
    commit([...currentEntries(), entry]);
    set(choose([entry.uid]));
    if (announce) actions.toast(`Added ${specFor(entry, getState().items).name}`);
    return entry;
  },

  /** Turn the picked piece in place, or several picked pieces together about their middle. */
  rotateSelected(step: number): void {
    const s = getState();
    if (s.placing) {
      set({ placing: { ...s.placing, rot: rotated(s.placing.rot, step) } });
      return;
    }
    const picked = selectedEntries(s);
    if (picked.length === 1) {
      const e = picked[0];
      commit(carried(currentEntries(s), e.uid, { x: e.x, y: e.y, rot: rotated(e.rot, step) }, ridersFor(e.uid)));
      return;
    }
    if (!picked.length) return;
    const boxes = picked.map((e) => footprint(e, s.items));
    const cx = (Math.min(...boxes.map((b) => b.x0)) + Math.max(...boxes.map((b) => b.x1))) / 2;
    const cy = (Math.min(...boxes.map((b) => b.y0)) + Math.max(...boxes.map((b) => b.y1))) / 2;
    const moving = new Set(withRiders(s.selection));
    commit(currentEntries(s).map((e) => {
      if (!moving.has(e.uid)) return e;
      const [x, y] = rotateAbout(e.x, e.y, cx, cy, step);
      return { ...e, x, y, rot: wrapRot(e.rot + step) };
    }));
  },

  nudgeSelected(dx: number, dy: number): void {
    const s = getState();
    if (s.placing) {
      set({ placing: { ...s.placing, x: s.placing.x + dx, y: s.placing.y + dy } });
      return;
    }
    if (!selectedEntries(s).length) return;
    const moving = new Set(withRiders(s.selection));
    commit(currentEntries(s).map((e) => (moving.has(e.uid) ? { ...e, x: e.x + dx, y: e.y + dy } : e)), { coalesce: 'nudge:' + s.selection.join(',') });
  },

  removeSelected(): void {
    const s = getState();
    if (s.placing) {
      set({ placing: null, placingSticky: false, ...NONE });
      return;
    }
    const picked = selectedEntries(s);
    if (!picked.length) return;
    const gone = new Set(picked.map((e) => e.uid));
    commit(currentEntries(s).filter((x) => !gone.has(x.uid)));
    set(NONE);
    actions.toast(picked.length === 1 ? `Removed ${specFor(picked[0], s.items).name}` : `Removed ${picked.length} pieces`);
  },

  /**
   * Copies of the picked pieces, a foot away, or exactly on top when `inPlace` (to be dragged
   * off). The copies become the picked pieces. Returns the copy of the piece whose card shows.
   */
  duplicateSelected(inPlace = false): Entry | null {
    const s = getState();
    const picked = selectedEntries(s);
    if (!picked.length) return null;
    const off = inPlace ? 0 : 1;
    const copies = picked.map((e) => {
      const c: Entry = { ...e, uid: uid(), x: e.x + off, y: e.y + off };
      delete c.id;
      return c;
    });
    commit([...currentEntries(s), ...copies]);
    set(choose(copies.map((c) => c.uid)));
    if (!inPlace) actions.toast(copies.length === 1 ? `Added ${specFor(copies[0], s.items).name}` : `Copied ${copies.length} pieces`);
    return copies[copies.length - 1];
  },

  /** Pick up another one of the selected piece, same color and size, to put down with the mouse. */
  placeAnother(): void {
    const s = getState();
    if (s.selection.length > 1) return;
    const e = currentEntries(s).find((x) => x.uid === s.selected);
    if (!e) return;
    const copy: Entry = { ...e, uid: uid() };
    delete copy.id;
    actions.setPlacing(copy, true);
  },

  /**
   * Replace the selected piece with another catalog item, keeping its place in the room. A
   * height carried over is kept within what the new piece and the ceiling allow, and things
   * standing on the piece move with it if it shifts to keep its back to the wall.
   */
  swapSelected(toItem: string): void {
    const s = getState();
    if (!s.items[toItem]) return;
    const plan = currentPlan(s);
    const fit = (e: Entry): Entry => {
      if (e.elev == null) return e;
      const elev = elevated(e, s.items, plan, 0);
      return elev == null || elev === e.elev ? e : { ...e, elev };
    };
    if (s.placing) {
      if (s.placing.item !== toItem) set({ placing: fit(swapped(s.placing, toItem, s.items)) });
      return;
    }
    const e = currentEntries(s).find((x) => x.uid === s.selected);
    if (!e || e.item === toItem) return;
    const next = fit(swapped(e, toItem, s.items));
    const list = carried(currentEntries(s), e.uid, { x: next.x, y: next.y }, ridersFor(e.uid)).map((x) => (x.uid === e.uid ? next : x));
    // flipping through options counts as one change, so one undo brings back the original
    commit(list, { coalesce: 'swap:' + e.uid });
  },

  /** Swap the selected piece for the next (1) or previous (-1) one of its kind. True if it changed. */
  cycleSwap(dir: 1 | -1): boolean {
    const s = getState();
    const e = selectedEntry(s);
    if (!e || s.selection.length > 1) return false;
    const options = swapOptions(specFor(e, s.items), s.items);
    const i = options.findIndex((x) => x.id === e.item);
    if (i < 0 || options.length < 2) return false;
    const next = options[(i + dir + options.length) % options.length];
    actions.swapSelected(next.id);
    actions.toast(`${next.name} · ${((i + dir + options.length) % options.length) + 1} of ${options.length}`);
    return true;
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
    // a preset color replaces any color picked by hand for the same parts, so the click shows
    const pick = (e: Entry): Entry => {
      const next: Entry = { ...e, variant };
      const sets = s.items[e.item]?.variants?.find((v) => v.id === variant)?.finish || {};
      if (e.colors) {
        const kept = Object.fromEntries(Object.entries(e.colors).filter(([k]) => !(k in sets)));
        if (Object.keys(kept).length) next.colors = kept;
        else delete next.colors;
      }
      return next;
    };
    if (s.placing && s.placing.uid === id) {
      set({ placing: pick(s.placing) });
      return;
    }
    commit(currentEntries(s).map((e) => (e.uid === id ? pick(e) : e)));
  },

  /**
   * Recolor one part of a placed piece (a finish description such as "fabric:#c9952e:velvet"),
   * or put the part back to the item's own color with null. Dragging a color picker collapses
   * into one undo step.
   */
  setColor(id: string, part: string, desc: string | null): void {
    const s = getState();
    const paint = (e: Entry): Entry => {
      const colors = { ...(e.colors || {}) };
      if (desc == null) delete colors[part];
      else colors[part] = desc;
      const next = { ...e };
      if (Object.keys(colors).length) next.colors = colors;
      else delete next.colors;
      return next;
    };
    if (s.placing && s.placing.uid === id) {
      set({ placing: paint(s.placing) });
      return;
    }
    commit(currentEntries(s).map((e) => (e.uid === id ? paint(e) : e)), { coalesce: `color:${id}:${part}` });
  },

  /** Put every part of a placed piece back to the item's own colors. */
  clearColors(id: string): void {
    const s = getState();
    const plain = (e: Entry): Entry => { const { colors: _drop, ...rest } = e; return rest; };
    if (s.placing && s.placing.uid === id) {
      set({ placing: plain(s.placing) });
      return;
    }
    commit(currentEntries(s).map((e) => (e.uid === id ? plain(e) : e)));
  },

  resetLayout(): void {
    const s = getState();
    commit(seedEntries(STARTING_LAYOUTS[s.planId] || []));
    set({ ...NONE, placing: null, placingSticky: false, group: null });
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
      ...NONE,
      placing: s.placing && s.placing.item === id ? null : s.placing,
      group: s.group?.fits.some((f) => f.entries.some((e) => e.item === id)) ? null : s.group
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
    set({ placing: entry, placingSticky: !!entry && sticky, ...(entry ? { ...NONE, group: null } : {}) });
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
    set(choose([p.uid]));
    return p;
  },
  cancelPlacing(): void {
    if (getState().placing) set({ placing: null, placingSticky: false });
  },

  /* ----- room presets ----- */
  /** Let the engine supply the walls and built-ins presets are checked against. */
  setColliderSource(fn: () => Collider[]): void {
    colliderSource = fn;
  },
  /** Open the save dialog for a room's pieces, or for the picked pieces (null). */
  openPresetSave(roomId: string | null): void {
    set({ presetSave: { roomId } });
  },
  /** Photo mode hides the interface; entering it lets go of everything being edited. */
  setPhoto(photo: boolean): void {
    set(photo ? { photo, ...NONE, placing: null, placingSticky: false, group: null, measureOn: false, shoppingOpen: false } : { photo });
  },
  setShoppingOpen(shoppingOpen: boolean): void {
    set({ shoppingOpen });
  },
  closePresetSave(): void {
    set({ presetSave: null });
  },
  /** Save a room's pieces, or the picked pieces and what rests on them, as a preset. */
  savePreset(name: string, roomId: string | null): RoomPreset | null {
    const s = getState();
    const plan = currentPlan(s);
    const clean = name.trim() || 'Preset';
    const id = `preset-${uid()}`;
    const preset = roomId
      ? presetFromRoom(plan, roomId, currentEntries(s), s.items, clean, id)
      : presetFromEntries(plan, withRiders(s.selection).map((u) => currentEntries(s).find((e) => e.uid === u)).filter((e): e is Entry => !!e), s.items, clean, id);
    if (!preset) {
      actions.toast(roomId ? 'There is nothing in that room to save' : 'Pick some pieces to save first');
      return null;
    }
    set({ presets: [...s.presets, preset], presetSave: null });
    actions.toast(`Saved “${clean}”: ${preset.pieces.length} ${preset.pieces.length === 1 ? 'piece' : 'pieces'}`);
    return preset;
  },
  renamePreset(id: string, name: string): void {
    const s = getState();
    if (!name.trim()) return;
    set({ presets: s.presets.map((p) => (p.id === id ? { ...p, name: name.trim() } : p)) });
  },
  deletePreset(id: string): void {
    const s = getState();
    const p = s.presets.find((x) => x.id === id);
    if (!p) return;
    set({ presets: s.presets.filter((x) => x.id !== id), group: s.group?.presetId === id ? null : s.group });
    actions.toast(`Deleted “${p.name}”`);
  },
  /**
   * Try a preset in a room of the plan on screen: works out all four turns and shows the best
   * as see-through pieces to drag and turn before placing. With `replace`, what is in the room
   * now is taken away when it is placed. Returns false when nothing can be tried.
   */
  applyPreset(presetId: string, roomId: string, replace = false): boolean {
    const s = getState();
    const preset = s.presets.find((p) => p.id === presetId);
    const plan = currentPlan(s);
    if (!preset || !plan.rooms.some((r) => r.id === roomId)) return false;
    const gone = replace ? withRiders(roomEntries(plan, roomId, currentEntries(s)).map((e) => e.uid)) : [];
    const others = currentEntries(s).filter((e) => !gone.includes(e.uid));
    const fits = fitPreset(preset, plan, roomId, s.items, { walls: colliderSource(), others });
    if (!fits.length || !fits[0].entries.length) {
      actions.toast('None of the pieces in that preset are in the catalog any more');
      return false;
    }
    const f = fits[0];
    gesture = null;
    set({
      group: { presetId, name: preset.name, roomId, fits, index: 0, dx: 0, dy: 0, report: { problems: f.problems, notes: f.notes, bad: f.bad }, replace: gone },
      placing: null, placingSticky: false, ...NONE
    });
    return true;
  },
  /** Move the see-through group to an offset from where its fit put it. */
  moveGroup(dx: number, dy: number): void {
    const g = getState().group;
    if (!g || (g.dx === dx && g.dy === dy)) return;
    set({ group: rescored({ ...g, dx, dy }) });
  },
  nudgeGroup(dx: number, dy: number): void {
    const g = getState().group;
    if (g) actions.moveGroup(g.dx + dx, g.dy + dy);
  },
  /** Step to the next (1) or previous (-1) of the four turns, back where that fit puts it. */
  cycleGroupFit(dir: 1 | -1 = 1): void {
    const g = getState().group;
    if (!g || g.fits.length < 2) return;
    const index = (g.index + dir + g.fits.length) % g.fits.length;
    set({ group: rescored({ ...g, index, dx: 0, dy: 0 }) });
  },
  /** Put the tried preset down as real pieces, in one undo step. Returns how many were placed. */
  commitGroup(): number {
    const s = getState();
    const g = s.group;
    if (!g) return 0;
    const placed = groupEntries(s);
    const gone = new Set(g.replace);
    set({ group: null });
    commit([...currentEntries(s).filter((e) => !gone.has(e.uid)), ...placed]);
    set(choose(placed.map((e) => e.uid)));
    const problems = g.report.problems;
    actions.toast(`Placed “${g.name}”${problems ? `. ${problems === 1 ? 'One thing needs' : `${problems} things need`} a look.` : ''}`);
    return placed.length;
  },
  cancelGroup(): void {
    if (getState().group) set({ group: null });
  },

  /* ----- layouts ----- */
  switchLayout(id: string): void {
    const s = getState();
    if (!s.layouts[id] || id === s.layoutId) return;
    gesture = null;
    set({ layoutId: id, ...NONE, placing: null, placingSticky: false, group: null, past: [], future: [] });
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
    set({ planId: id, ...NONE, placing: null, placingSticky: false, group: null, past: [], future: [], measureOn: false, overlap: false });
    prefs.set('plan', id);
    ensureLayout();
  },

  /* ----- view ----- */
  setMode(mode: Mode): void {
    set({ mode, ...(mode === 'walk' ? { measureOn: false, placing: null, placingSticky: false, group: null, ...NONE } : {}) });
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
  setSound(sound: boolean): void {
    set({ sound });
    prefs.set('sound', sound);
  },
  setGrid(grid: number): void {
    if (!GRIDS.includes(grid)) return;
    set({ grid });
    prefs.set('grid', grid);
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

/**
 * Copies arrangements saved on B1 to the mirrored B1, once: only while the mirrored plan has
 * none of its own. The originals stay where they are. Opens the mirrored plan too, unless the
 * address asks for a particular one. True if it copied anything.
 */
function carryToTurnedPlan(): boolean {
  const s = getState();
  const { from, to, seedId } = TURNED;
  const all = Object.values(s.layouts);
  const old = all.filter((l) => l.planId === from.id);
  if (!old.length || all.some((l) => l.planId === to.id)) return false;
  const layouts = { ...s.layouts };
  const active = prefs.get('layout:' + from.id, '');
  old.forEach((l) => {
    const entries = mirrorEntries(from, cloneEntries(l.entries)).map((e) => (e.id ? { ...e, id: seedId(e.id) } : e));
    const copy = { ...newLayout(to.id, l.name, entries), updatedAt: l.updatedAt };
    layouts[copy.id] = copy;
    if (l.id === active) prefs.set('layout:' + to.id, copy.id);
  });
  const seeded = { ...s.seeded, [to.id]: (s.seeded[from.id] || []).map(seedId) };
  set({ layouts, seeded });
  if (!urlOption('plan') && s.planId === from.id) {
    set({ planId: to.id });
    prefs.set('plan', to.id);
  }
  return true;
}

/* ---------- start-up and saving ---------- */
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving = false;

export async function initStore(): Promise<void> {
  const saved = fresh ? null : await loadLibrary();
  if (saved) {
    const items = mergeCatalog(BUILTIN_ITEMS, saved.ownItems, saved.overrides);
    const plans = getState().plans;
    set({
      layouts: Object.fromEntries(Object.entries(saved.layouts).map(([id, l]) => {
        const entries = plans[l.planId] ? rehung(l.entries, items, plans[l.planId]) : l.entries;
        return [id, entries === l.entries ? l : { ...l, entries }];
      })),
      seeded: saved.seeded,
      ownItems: saved.ownItems,
      overrides: saved.overrides,
      presets: saved.presets,
      items
    });
  }
  const carried = carryToTurnedPlan();
  ensureLayout();
  set({ ready: true });

  if (fresh || saving) return;
  saving = true;
  const save = () => {
    const now = getState();
    void saveLibrary({ layouts: now.layouts, seeded: now.seeded, ownItems: now.ownItems, overrides: now.overrides, presets: now.presets });
  };
  if (carried) save();
  store.subscribe((s, prev) => {
    if (s.layouts === prev.layouts && s.seeded === prev.seeded && s.ownItems === prev.ownItems && s.overrides === prev.overrides && s.presets === prev.presets) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  });
}
