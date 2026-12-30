/* Furniture in the scene: keeps one 3D object per placed piece in step with the store, sets
   small things down on whatever is under them, draws the selection footprint, clearance
   guides and rotate handle, and handles hovering, dragging, turning and placing, including a
   whole room preset being tried as a see-through group. */
import * as T from 'three';
import { FURNITURE } from './furniture.js';
import { actions, currentEntries, currentPlan, getState, groupEntries, selectedEntries, selectedEntry, store, withRiders } from '../store';
import type { AppState } from '../store';
import { buildKey, placementOf, specFor } from '../model/catalog';
import type { Catalog } from '../model/catalog';
import { corners, rotFacing } from '../model/geometry';
import {
  alignTo, clearances, entryObb, footprint, furnitureColliders, obstacles, planSurfaces, restingHeight, ridersOf,
  SNAP, snapFlush, snapToGrid, snapToWall, surfaces, wrapRot
} from '../model/layout';
import type { Collider, Guide, Surface } from '../model/layout';
import { lampLights } from '../model/lighting';
import type { LampLight } from '../model/lighting';
import { ceilingAt } from '../model/plan';
import type { Entry, Mode, Placement as Where, Spec } from '../model/types';
import { fmt, uid } from '../model/units';

export interface PointerLike { clientX: number; clientY: number; altKey?: boolean }

/** The sounds the furniture tools ask for. The engine decides how (and whether) they play. */
export type Cue = 'pick' | 'drop' | 'place' | 'rotate' | 'swap' | 'remove' | 'undo' | 'snap' | 'warn';

export interface PlacementHost {
  scene: T.Scene;
  canvas: HTMLCanvasElement;
  labelLayer: HTMLElement;
  ray: T.Raycaster;
  setRay(e: PointerLike): void;
  /** Where the pointer's ray meets a level plane at `height` feet (the floor by default). */
  floorPoint(e: PointerLike, height?: number): T.Vector3 | null;
  invalidate(): void;
  getMode(): Mode;
  wallColliders(): Collider[];
  viewCenter(): [number, number];
  cue(name: Cue): void;
  signal: AbortSignal;
}

export type Placement = ReturnType<typeof createPlacement>;

/** How far a piece rises while it is carried, in feet, by where it lives. */
const LIFT: Partial<Record<Where, number>> = { floor: 0.3, surface: 0.22, rug: 0.06 };
/** Stiffness of the settle; higher lands faster. */
const SPRING = 20;
const HANDLE_PX = 13;

type BuildSpec = Spec & { ceilingIn?: number };

interface Shown {
  obj: T.Object3D;
  key: string;
  where: Where;
  /** feet off the floor the piece rests at, and the height it is drawn at right now */
  rest: number;
  y: number;
  vy: number;
  falling: boolean;
  fx: { kind: 'pop' | 'squash'; t0: number } | null;
}

interface Drag {
  kind: 'move' | 'rotate';
  /** the piece under the pointer, which snapping works on */
  id: string;
  ox: number;
  oy: number;
  /** what rests on it (one piece), or every piece that moves with it (several) */
  riders: string[];
  /** several picked pieces move together */
  group: boolean;
  copy: boolean;
  /** a click on a piece already among several picked: picks just it if the pointer never moves */
  pickOnClick: string | null;
  moved: boolean;
}

export function createPlacement(host: PlacementHost) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const group = new T.Group();
  host.scene.add(group);
  const objs = new Map<string, Shown>();
  let drag: Drag | null = null;
  // pieces being carried right now (the dragged one and whatever rests on it)
  let lifting = new Set<string>();
  let hovered: string | null = null;
  let lastSig = '';
  // each ghost's height when it was put down, so the real piece can land from there
  const lastGhost = new Map<string, { y: number; t: number }>();
  // dragging a see-through preset group: where the pointer started and the group's offset then
  let groupDrag: { px: number; py: number; dx: number; dy: number; moved: boolean } | null = null;

  const accent = new T.Color(0x0d6b67), warn = new T.Color(0xd4573d);
  const okTint = new T.Color(0x0d6b67), badTint = new T.Color(0xb3321f);
  const lineMat = new T.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.95 });
  const outlineMat = new T.LineBasicMaterial({ color: accent, depthTest: false, transparent: true });
  const fillMat = new T.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.08 });
  const alignMat = new T.MeshBasicMaterial({ color: warn, depthTest: false, transparent: true, opacity: 0.9 });
  const groupOkMat = new T.LineBasicMaterial({ color: accent, depthTest: false, transparent: true });
  const groupBadMat = new T.LineBasicMaterial({ color: warn, depthTest: false, transparent: true });
  let aligned: Guide[] = [];
  const sel = new T.Group();
  sel.visible = false;
  host.scene.add(sel);
  const guides = new T.Group();
  host.scene.add(guides);

  const labels = [0, 1, 2, 3].map(() => {
    const el = document.createElement('div');
    el.className = 'clear-label';
    el.hidden = true;
    host.labelLayer.appendChild(el);
    return { el, at: new T.Vector3() };
  });

  /* ---------- rotate handle: a knob in front of the selected piece ---------- */
  const knobTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = '#0d6b67';
    g.stroke();
    // a curved arrow
    const a0 = -Math.PI * 0.2, a1 = Math.PI * 1.25, r = 29;
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(64, 64, r, a0, a1);
    g.stroke();
    const ex = 64 + Math.cos(a1) * r, ey = 64 + Math.sin(a1) * r;
    const tx = -Math.sin(a1), ty = Math.cos(a1), nx = Math.cos(a1), ny = Math.sin(a1);
    g.fillStyle = '#0d6b67';
    g.beginPath();
    g.moveTo(ex + tx * 15, ey + ty * 15);
    g.lineTo(ex + nx * 13 - tx * 3, ey + ny * 13 - ty * 3);
    g.lineTo(ex - nx * 13 - tx * 3, ey - ny * 13 - ty * 3);
    g.closePath();
    g.fill();
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  })();
  const knobMat = new T.MeshBasicMaterial({ map: knobTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const stemMat = new T.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false });
  const knob = new T.Mesh(new T.CircleGeometry(1, 40), knobMat);
  knob.rotation.x = -Math.PI / 2;
  knob.renderOrder = 1001;
  const stem = new T.Mesh(new T.BoxGeometry(1, 0.001, 1), stemMat);
  stem.renderOrder = 1000;
  const handle = new T.Group();
  handle.add(stem, knob);
  handle.visible = false;
  host.scene.add(handle);
  // the piece the handle belongs to, and where
  let handleAt: { uid: string; x: number; y: number; rot: number; d: number; rest: number } | null = null;

  const eachMesh = (o: T.Object3D, fn: (m: T.Mesh) => void) => o.traverse((c) => { if ((c as T.Mesh).isMesh) fn(c as T.Mesh); });
  const empty = (g: T.Group) => {
    g.children.slice().forEach((c) => {
      g.remove(c);
      const geo = (c as T.Mesh).geometry;
      if (geo) geo.dispose();
    });
  };

  /* ---------- heights ---------- */
  const topsFor = (s: AppState): Surface[] => surfaces(currentEntries(s), s.items, planSurfaces(currentPlan(s)));

  const liftFor = (id: string, where: Where): number =>
    reduceMotion || !(lifting.has(id) || id === getState().placing?.uid) ? 0 : LIFT[where] ?? 0;

  /** The spec a model is built from: hanging lights also need the room's ceiling height. */
  function buildSpec(entry: Entry, items: Catalog, ceilingFt: number): BuildSpec {
    const spec = specFor(entry, items);
    return placementOf(spec) === 'ceiling' ? { ...spec, ceilingIn: ceilingFt * 12 } : spec;
  }

  /* ---------- objects ---------- */
  // A piece being placed is see-through and casts no shadow until it is put down.
  function ghostify(o: T.Object3D): void {
    eachMesh(o, (c) => {
      const m = (c.material as T.MeshStandardMaterial).clone();
      m.transparent = true;
      m.opacity = 0.6;
      if (m.emissive) m.emissiveIntensity = 0.35;
      c.material = m;
      c.castShadow = false;
    });
  }

  function tint(id: string, bad: boolean): void {
    const o = objs.get(id);
    if (!o) return;
    eachMesh(o.obj, (c) => {
      const m = c.material as T.MeshStandardMaterial;
      if (m.emissive) m.emissive.copy(bad ? badTint : okTint);
    });
  }
  function tintGhost(bad: boolean): void {
    const p = getState().placing;
    if (p) tint(p.uid, bad);
  }

  function drop(id: string): void {
    const o = objs.get(id);
    if (!o) return;
    group.remove(o.obj);
    const ghost = o.key.endsWith('|ghost');
    if (ghost) lastGhost.set(id, { y: o.y, t: performance.now() });
    eachMesh(o.obj, (c) => {
      c.geometry.dispose();
      if (ghost) (c.material as T.Material).dispose();
    });
    objs.delete(id);
    if (hovered === id) hovered = null;
  }

  function sync(): void {
    const s = getState();
    const plan = currentPlan(s);
    const tops = topsFor(s);
    const tried = groupEntries(s);
    // the tried group's tabletop pieces stand on its own tables
    const groupTops = tried.length ? surfaces(tried, s.items, planSurfaces(plan)) : tops;
    const want = new Map<string, { entry: Entry; ghost: boolean }>();
    // while a preset is tried, what it would take away is out of sight
    const away = new Set(s.group?.replace || []);
    currentEntries(s).forEach((e) => { if (!away.has(e.uid)) want.set(e.uid, { entry: e, ghost: false }); });
    if (s.placing) want.set(s.placing.uid, { entry: s.placing, ghost: true });
    tried.forEach((e) => want.set(e.uid, { entry: e, ghost: true }));
    for (const id of [...objs.keys()]) if (!want.has(id)) drop(id);
    const now = performance.now();
    for (const [id, g] of lastGhost) if (now - g.t > 1000) lastGhost.delete(id);
    want.forEach(({ entry, ghost }, id) => {
      const spec = buildSpec(entry, s.items, ceilingAt(plan, entry.x, entry.y));
      const where = placementOf(spec);
      const key = buildKey(spec) + (spec.ceilingIn ? `|c${spec.ceilingIn}` : '') + (ghost ? '|ghost' : '');
      const rest = restingHeight(entry, s.items, ghost && tried.length && s.placing?.uid !== id ? groupTops : tops);
      let o = objs.get(id);
      if (!o || o.key !== key) {
        const prev = o;
        // putting a piece down turns its ghost into the real thing over two store updates
        const fromGhost = !prev && !ghost ? lastGhost.get(id)?.y ?? null : null;
        if (fromGhost != null) lastGhost.delete(id);
        drop(id);
        const obj = FURNITURE.build(spec);
        obj.userData.uid = id;
        if (ghost) ghostify(obj);
        group.add(obj);
        const y = prev ? prev.y : fromGhost ?? rest + liftFor(id, where);
        o = { obj, key, where, rest, y, vy: prev ? prev.vy : 0, falling: fromGhost != null, fx: null };
        // a piece that turned into another model or color gives a small bounce
        if (prev && !ghost && !prev.key.endsWith('|ghost') && !reduceMotion) o.fx = { kind: 'pop', t0: performance.now() };
        objs.set(id, o);
      }
      o.where = where;
      o.rest = rest;
      o.obj.position.set(entry.x, o.y, entry.y);
      o.obj.rotation.y = (entry.rot * Math.PI) / 180;
    });
    host.invalidate();
    drawSelection();
  }

  /* ---------- selection footprint, clearance guides, rotate handle ---------- */
  function drawSelection(): void {
    empty(sel);
    empty(guides);
    labels.forEach((l) => (l.el.hidden = true));
    handleAt = null;
    handle.visible = false;
    const s = getState();
    const tried = groupEntries(s);
    if (tried.length && host.getMode() !== 'walk') {
      // a preset being tried: an outline on the floor under each piece, red where something is wrong
      sel.visible = false;
      const bad = new Set(s.group?.report.bad || []);
      const tops = surfaces(tried, s.items, planSurfaces(currentPlan(s)));
      for (const e of tried) {
        const wrong = bad.has(e.uid);
        tint(e.uid, wrong);
        if (placementOf(specFor(e, s.items)) === 'surface') continue;
        const y = restingHeight(e, s.items, tops) + 0.05;
        const loop = new T.LineLoop(new T.BufferGeometry().setFromPoints(corners(entryObb(e, s.items)).map(([x, z]) => new T.Vector3(x, y, z))), wrong ? groupBadMat : groupOkMat);
        loop.renderOrder = 998;
        guides.add(loop);
      }
      actions.setOverlap(false);
      host.invalidate();
      return;
    }
    const entry = selectedEntry(s);
    if (!entry || host.getMode() === 'walk') {
      sel.visible = false;
      actions.setOverlap(false);
      return;
    }
    if (!s.placing && s.selection.length > 1) {
      // several picked pieces: an outline around each and the lines they line up with
      sel.visible = false;
      const tops = topsFor(s);
      outlineMat.color.copy(accent);
      for (const e of selectedEntries(s)) {
        const y = restingHeight(e, s.items, tops) + 0.05;
        const loop = new T.LineLoop(new T.BufferGeometry().setFromPoints(corners(entryObb(e, s.items)).map(([x, z]) => new T.Vector3(x, y, z))), outlineMat);
        loop.renderOrder = 998;
        guides.add(loop);
      }
      drawAligned(0.16);
      actions.setOverlap(false);
      host.invalidate();
      return;
    }
    const spec = specFor(entry, s.items);
    const where = placementOf(spec);
    const rest = restingHeight(entry, s.items, topsFor(s));
    const { w, d } = footprint(entry, s.items);
    const { b, cx, cy, c } = clearances(entry, s.items, obstacles(entry, currentEntries(s), s.items, host.wallColliders()));
    const color = c.overlap ? warn : accent;
    outlineMat.color.copy(color);
    fillMat.color.copy(color);
    lineMat.color.copy(accent);
    const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => new T.Vector3(x, 0, z));
    const loop = new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), outlineMat);
    loop.renderOrder = 998;
    const fill = new T.Mesh(new T.PlaneGeometry(w, d), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.renderOrder = 997;
    sel.add(loop, fill);
    // the footprint marks where the piece rests (or will land), even while it is lifted
    sel.position.set(entry.x, rest + 0.05, entry.y);
    sel.rotation.y = (entry.rot * Math.PI) / 180;
    sel.visible = true;

    const seg = (x0: number, z0: number, x1: number, z1: number, y: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.01) return;
      const m = new T.Mesh(new T.BoxGeometry(len, 0.02, 0.06), lineMat);
      m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      m.renderOrder = 999;
      guides.add(m);
    };
    // distances to walls and furniture, along the floor; not for things on a tabletop
    if (where !== 'surface') {
      const runs: ['e' | 'w' | 's' | 'n', number, number, number, number][] = [
        ['e', b.x1, cy, b.x1 + c.e, cy],
        ['w', b.x0, cy, b.x0 - c.w, cy],
        ['s', cx, b.y1, cx, b.y1 + c.s],
        ['n', cx, b.y0, cx, b.y0 - c.n]
      ];
      runs.forEach(([k, x0, z0, x1, z1], i) => {
        const dist = c[k];
        if (!isFinite(dist) || dist < 1 / 24 || dist > 30) return;
        seg(x0, z0, x1, z1, 0.14);
        if (k === 'e' || k === 'w') seg(x1, z1 - 0.25, x1, z1 + 0.25, 0.14);
        else seg(x1 - 0.25, z1, x1 + 0.25, z1, 0.14);
        labels[i].el.textContent = fmt(dist);
        labels[i].el.hidden = false;
        labels[i].at.set((x0 + x1) / 2, 0.15, (z0 + z1) / 2);
      });
    }
    drawAligned(rest + 0.16);
    // wall pieces always face out from their wall, so only the rest get a rotate handle
    if (!s.placing && where !== 'wall' && s.selection.length === 1) {
      handleAt = { uid: entry.uid, x: entry.x, y: entry.y, rot: entry.rot, d, rest };
      handle.visible = true;
    }
    actions.setOverlap(c.overlap);
    if (s.placing) tintGhost(c.overlap);
    host.invalidate();
  }

  // lines showing what the moving piece has lined up with
  function drawAligned(y: number): void {
    aligned.forEach((gd) => {
      const len = gd.to - gd.from;
      const m = new T.Mesh(new T.BoxGeometry(gd.axis === 'x' ? 0.04 : len, 0.02, gd.axis === 'x' ? len : 0.04), alignMat);
      m.position.set(gd.axis === 'x' ? gd.at : (gd.from + gd.to) / 2, y, gd.axis === 'x' ? (gd.from + gd.to) / 2 : gd.at);
      m.renderOrder = 999;
      guides.add(m);
    });
  }

  const unsubscribe = store.subscribe((s, prev) => {
    if (currentEntries(s) !== currentEntries(prev) || s.placing !== prev.placing || s.group !== prev.group || s.items !== prev.items || s.planId !== prev.planId) sync();
    else if (s.selection !== prev.selection || s.selected !== prev.selected || s.mode !== prev.mode) drawSelection();
  });

  /* ---------- aiming and snapping ---------- */
  /**
   * Where the pointer points for a piece: the floor for most things, the top it would land on
   * for tabletop pieces, and their own height for things on walls or hanging from the ceiling.
   */
  function aim(e: PointerLike, entry: Entry): T.Vector3 | null {
    const s = getState();
    const spec = specFor(entry, s.items);
    const where = placementOf(spec);
    if (where === 'wall' || where === 'ceiling') return host.floorPoint(e, (spec.elev ?? 0) / 12);
    const p = host.floorPoint(e, 0);
    if (where !== 'surface' || !p) return p;
    // The ray comes down from above, so the first top it meets is the highest one it passes
    // through: try each top height from the highest down, and fall back to the floor.
    const tops = topsFor(s);
    const at = (q: T.Vector3) => restingHeight({ ...entry, x: q.x, y: q.z }, s.items, tops);
    const heights = [...new Set(tops.map((t) => t.top))].sort((a, b) => b - a);
    for (const top of heights) {
      const q = host.floorPoint(e, top);
      if (q && Math.abs(at(q) - top) < 1e-3) return q;
    }
    return p;
  }

  const guideSig = (gs: Guide[]): string => gs.map((g) => g.axis + g.at.toFixed(3)).join(',');

  /** Rounds to the snap grid chosen in the toolbar, or to the inch when placing freely (Alt). */
  const onGrid = (v: number, free = false): number => {
    const step = free ? SNAP : Math.max(1, getState().grid) / 12;
    return step <= SNAP ? snapToGrid(v) : Math.round(v / step) * step;
  };

  // Where a piece being moved ends up. Wall pieces jump to the nearest wall and face the room;
  // the rest line up with their neighbors, and floor pieces then pull flush to anything
  // within three inches. Holding Alt turns all of it off (except while Alt-dragging a copy).
  // `sig` describes what it snapped to, so a click sounds only when that changes.
  // `skip` lists pieces moving along with this one: they are not lined up with or pushed against.
  // A piece moving in a group does not jump to a wall, which would turn it out of the group.
  function snapped(entry: Entry, ev: PointerLike, skip: string[] = [], group = false): { x: number; y: number; rot?: number; sig: string } {
    aligned = [];
    if (ev.altKey && !(drag && drag.copy)) return { x: entry.x, y: entry.y, sig: '' };
    const s = getState();
    const spec = specFor(entry, s.items);
    const where = placementOf(spec);
    if (where === 'wall' && !group) {
      const w = snapToWall(entry.x, entry.y, spec.d / 12, spec.w / 24, host.wallColliders());
      return w ? { ...w, sig: 'wall' + w.rot } : { x: entry.x, y: entry.y, sig: '' };
    }
    const all = currentEntries(s).filter((e) => !skip.includes(e.uid));
    const neighbors = all.filter((e) => e.uid !== entry.uid && placementOf(specFor(e, s.items)) !== 'wall');
    const a = alignTo(footprint(entry, s.items), neighbors.map((e) => footprint(e, s.items)));
    const moved = { ...entry, x: entry.x + a.dx, y: entry.y + a.dy };
    if (where !== 'floor') {
      aligned = a.guides;
      return { x: moved.x, y: moved.y, sig: guideSig(a.guides) };
    }
    const flush = snapFlush(moved, s.items, obstacles(moved, all, s.items, host.wallColliders()));
    // a flush snap wins over alignment on the axis it moved
    aligned = a.guides.filter((g) => Math.abs(g.axis === 'x' ? flush.x - moved.x : flush.y - moved.y) < 1e-6);
    const pushed = (Math.abs(flush.x - moved.x) > 1e-6 ? 'fx' : '') + (Math.abs(flush.y - moved.y) > 1e-6 ? 'fy' : '');
    return { x: flush.x, y: flush.y, sig: guideSig(aligned) + pushed };
  }

  function noteSnap(sig: string): void {
    if (sig && sig !== lastSig) host.cue('snap');
    lastSig = sig;
  }

  /* ---------- placing a new piece from the catalog ---------- */
  function beginPlacing(itemId: string, sticky: boolean): void {
    const s = getState();
    const item = s.items[itemId];
    if (!item) return;
    const [x, y] = host.viewCenter();
    const e: Entry = { uid: uid(), item: itemId, x, y, rot: 0 };
    if (item.sizes && item.defaultSize != null) e.size = item.defaultSize;
    lastSig = '';
    actions.setPlacing(e, sticky);
  }

  function movePlacingTo(ev: PointerLike): void {
    const p = getState().placing;
    if (!p) return;
    const pt = aim(ev, p);
    if (!pt) return;
    const free = !!ev.altKey;
    const at = snapped({ ...p, x: onGrid(pt.x, free), y: onGrid(pt.z, free) }, ev);
    noteSnap(at.sig);
    actions.movePlacing(at.x, at.y, at.rot);
  }

  function commitPlacing(): boolean {
    aligned = [];
    lastSig = '';
    const e = actions.commitPlacing();
    if (!e) return false;
    const s = getState();
    const name = specFor(e, s.items).name;
    actions.toast(s.overlap ? `Placed ${name}. It overlaps something; drag it to adjust.` : `Placed ${name}`);
    host.cue(s.overlap ? 'warn' : 'place');
    return true;
  }

  // A piece picked with a click follows the mouse until the next click puts it down.
  window.addEventListener('pointermove', (ev) => {
    const s = getState();
    if (s.placing && s.placingSticky && ev.pointerType === 'mouse' && ev.target === host.canvas) movePlacingTo(ev);
  }, { signal: host.signal });

  window.addEventListener('keydown', (e) => {
    if (host.getMode() === 'walk') return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest && target.closest('input, textarea, select, [data-own-keys]')) return;
    // an open dialog keeps the keyboard; R or Delete there must not touch the pieces behind it
    if (document.querySelector('.pe-backdrop')) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key;
    const s = getState();
    if (mod && (k === 'z' || k === 'Z' || k === 'y' || k === 'Y')) {
      const redo = k === 'y' || k === 'Y' || e.shiftKey;
      if (redo ? s.future.length : s.past.length) host.cue('undo');
      if (redo) actions.redo(); else actions.undo();
      e.preventDefault();
      return;
    }
    if (mod && (k === 'd' || k === 'D')) {
      e.preventDefault();
      if (s.selected && !s.placing && actions.duplicateSelected()) host.cue('place');
      return;
    }
    if (mod && (k === 'a' || k === 'A')) {
      e.preventDefault();
      if (!s.placing) actions.selectAll();
      return;
    }
    if (mod || e.altKey) return;
    if (s.group) {
      // a preset being tried: R steps through the four turns, Enter puts it down, Esc lets it go
      const step = e.shiftKey ? 0.5 : SNAP;
      if (k === 'r' || k === 'R') { actions.cycleGroupFit(e.shiftKey ? -1 : 1); host.cue('rotate'); }
      else if (k === 'Enter') commitGroup();
      else if (k === 'Escape' || k === 'Delete' || k === 'Backspace') { actions.cancelGroup(); host.cue('remove'); }
      else if (k === 'ArrowLeft') actions.nudgeGroup(-step, 0);
      else if (k === 'ArrowRight') actions.nudgeGroup(step, 0);
      else if (k === 'ArrowUp') actions.nudgeGroup(0, -step);
      else if (k === 'ArrowDown') actions.nudgeGroup(0, step);
      else return;
      e.preventDefault();
      return;
    }
    if (!s.selected && !s.placing) return;
    const step = e.shiftKey ? 0.5 : SNAP;
    if (k === 'r' || k === 'R') { actions.rotateSelected(e.shiftKey ? 15 : 90); host.cue('rotate'); e.preventDefault(); }
    else if (k === 'Delete' || k === 'Backspace') { actions.removeSelected(); host.cue('remove'); e.preventDefault(); }
    else if (k === 'Escape') { if (s.placing) actions.cancelPlacing(); else actions.select(null); }
    else if (k === 'Enter' && s.placing) { commitPlacing(); e.preventDefault(); }
    else if (k === '[' || k === ']') { if (actions.cycleSwap(k === ']' ? 1 : -1)) host.cue('swap'); e.preventDefault(); }
    else if ((k === 'e' || k === 'E') && !s.placing) { actions.placeAnother(); host.cue('pick'); e.preventDefault(); }
    else if (k === 'ArrowLeft') { actions.nudgeSelected(-step, 0); e.preventDefault(); }
    else if (k === 'ArrowRight') { actions.nudgeSelected(step, 0); e.preventDefault(); }
    else if (k === 'ArrowUp') { actions.nudgeSelected(0, -step); e.preventDefault(); }
    else if (k === 'ArrowDown') { actions.nudgeSelected(0, step); e.preventDefault(); }
  }, { signal: host.signal });

  /* ---------- pointer hooks (called by the engine) ---------- */
  function hitTest(e: PointerLike): string | null {
    host.setRay(e);
    const ghost = getState().placing?.uid;
    const targets = ghost ? group.children.filter((o) => o.userData.uid !== ghost) : group.children;
    const hit = host.ray.intersectObjects(targets, true)[0];
    if (!hit) return null;
    let o: T.Object3D | null = hit.object;
    while (o && !o.userData.uid) o = o.parent;
    return o ? (o.userData.uid as string) : null;
  }

  /** The see-through piece of a tried preset under the pointer, if any. */
  function hitGhost(e: PointerLike): string | null {
    const ids = new Set(groupEntries().map((x) => x.uid));
    if (!ids.size) return null;
    host.setRay(e);
    const hit = host.ray.intersectObjects(group.children.filter((o) => ids.has(o.userData.uid)), true)[0];
    let o: T.Object3D | null = hit ? hit.object : null;
    while (o && !o.userData.uid) o = o.parent;
    return o ? (o.userData.uid as string) : null;
  }

  /** Puts a tried preset down as real pieces. */
  function commitGroup(): boolean {
    const g = getState().group;
    if (!g) return false;
    const wrong = g.report.problems > 0;
    if (!actions.commitGroup()) return false;
    host.cue(wrong ? 'warn' : 'place');
    return true;
  }

  function onHandle(e: PointerLike): boolean {
    if (!handle.visible || !handleAt) return false;
    host.setRay(e);
    return host.ray.intersectObject(knob, false).length > 0;
  }

  /* ---------- picking several pieces with a box ---------- */
  let box: { x0: number; y0: number; x1: number; y1: number; el: HTMLDivElement } | null = null;
  // the camera of the last frame, for working out what a box on screen covers
  let lastCam: T.Camera | null = null;
  function boxMove(e: PointerLike): void {
    if (!box) return;
    const r = host.labelLayer.getBoundingClientRect();
    box.x1 = e.clientX - r.left;
    box.y1 = e.clientY - r.top;
    Object.assign(box.el.style, {
      left: `${Math.min(box.x0, box.x1)}px`, top: `${Math.min(box.y0, box.y1)}px`,
      width: `${Math.abs(box.x1 - box.x0)}px`, height: `${Math.abs(box.y1 - box.y0)}px`
    });
  }

  /** What rests on a piece right now (what it carries when it moves). */
  function ridersNow(entry: Entry): string[] {
    const s = getState();
    return ridersOf(entry, currentEntries(s), s.items, planSurfaces(currentPlan(s)));
  }

  sync();

  // how many feet one screen pixel covers at a point, for the camera in use
  function feetPerPixel(cam: T.Camera, at: T.Vector3, h: number): number {
    if ((cam as T.OrthographicCamera).isOrthographicCamera) {
      const o = cam as T.OrthographicCamera;
      return (o.top - o.bottom) / o.zoom / h;
    }
    const p = cam as T.PerspectiveCamera;
    const dist = Math.max(0.5, cam.position.distanceTo(at));
    return (2 * dist * Math.tan((p.fov * Math.PI) / 360)) / h;
  }
  const knobAt = new T.Vector3();

  return {
    group,
    /** The rotate knob, for tests that need to find it on screen. */
    knob,
    /** True while a piece is being dragged or turned. */
    isDragging: (): boolean => !!drag || !!groupDrag,
    pointerDown(e: PointerEvent): boolean {
      const s = getState();
      // photo mode only frames the view
      if (s.photo) return false;
      if (s.group) {
        // a tried preset: press on any of its pieces to drag the whole group; a click puts it down
        if (!hitGhost(e)) return false;
        const p = host.floorPoint(e, 0);
        if (!p) return false;
        groupDrag = { px: p.x, py: p.z, dx: s.group.dx, dy: s.group.dy, moved: false };
        host.cue('pick');
        return true;
      }
      if (s.placing) {
        movePlacingTo(e);
        commitPlacing();
        return true;
      }
      if (onHandle(e)) {
        const entry = currentEntries(s).find((x) => x.uid === handleAt!.uid);
        if (!entry) return false;
        actions.beginGesture(entry.uid);
        drag = { kind: 'rotate', id: entry.uid, ox: 0, oy: 0, riders: ridersNow(entry), group: false, copy: false, pickOnClick: null, moved: false };
        hovered = null;
        host.cue('pick');
        return true;
      }
      const id = hitTest(e);
      if (!id) return false;
      let entry = currentEntries(s).find((x) => x.uid === id);
      if (!entry) return false;
      const p = aim(e, entry);
      if (!p) return false;
      let pickOnClick: string | null = null;
      if (e.shiftKey) {
        // Shift adds the piece to those picked, or takes it out (and then nothing is dragged)
        actions.toggleSelect(id);
        if (!getState().selection.includes(id)) {
          hovered = null;
          return true;
        }
      } else if (!s.selection.includes(id)) actions.select(id);
      else if (s.selection.length > 1) pickOnClick = id;
      actions.beginGesture(id);
      let picked = getState().selection.slice();
      let copy = false;
      // Alt-drag leaves the originals where they were and drags copies (inside the same undo step)
      if (e.altKey) {
        const before = picked;
        if (actions.duplicateSelected(true)) {
          picked = getState().selection.slice();
          const c = currentEntries().find((x) => x.uid === picked[before.indexOf(id)]);
          if (c) { entry = c; copy = true; }
        }
      }
      const group = picked.length > 1;
      // a group carries every picked piece and what rests on them; fresh copies carry nothing else
      const riders = group ? (copy ? picked : withRiders(picked)) : copy ? [] : ridersNow(entry);
      drag = { kind: 'move', id: entry.uid, ox: p.x - entry.x, oy: p.z - entry.y, riders, group, copy, pickOnClick, moved: false };
      lifting = new Set([entry.uid, ...riders]);
      lastSig = '';
      hovered = null;
      host.cue('pick');
      return true;
    },
    pointerMove(e: PointerEvent): boolean {
      if (groupDrag) {
        const g = groupDrag;
        const p = host.floorPoint(e, 0);
        if (!p) return true;
        if (Math.hypot(p.x - g.px, p.z - g.py) > 0.15) g.moved = true;
        const free = !!e.altKey;
        actions.moveGroup(onGrid(g.dx + p.x - g.px, free), onGrid(g.dy + p.z - g.py, free));
        return true;
      }
      if (!drag) return false;
      const d = drag;
      const s = getState();
      const entry = currentEntries(s).find((x) => x.uid === d.id);
      if (!entry) return true;
      if (d.kind === 'rotate') {
        const p = host.floorPoint(e, restingHeight(entry, s.items, topsFor(s)));
        if (!p) return true;
        const dx = p.x - entry.x, dy = p.z - entry.y;
        if (Math.hypot(dx, dy) < 0.1) return true;
        // the front turns to face the pointer, in 15 degree steps (1 degree with Alt)
        const step = e.altKey ? 1 : 15;
        const rot = wrapRot(Math.round(rotFacing(dx, dy) / step) * step);
        if (Math.abs(wrapRot(rot - entry.rot)) > 1e-6) {
          actions.moveEntry(entry.uid, entry.x, entry.y, rot, d.riders);
          host.cue('rotate');
        }
        return true;
      }
      const p = aim(e, entry);
      if (!p) return true;
      const free = e.altKey && !d.copy;
      const at = snapped({ ...entry, x: onGrid(p.x - d.ox, free), y: onGrid(p.z - d.oy, free) }, e, d.riders, d.group);
      noteSnap(at.sig);
      if (d.group) {
        const dx = at.x - entry.x, dy = at.y - entry.y;
        if (dx || dy) {
          actions.moveBy(d.riders, dx, dy);
          d.moved = true;
        }
      } else {
        if (at.x !== entry.x || at.y !== entry.y || (at.rot != null && at.rot !== entry.rot)) d.moved = true;
        actions.moveEntry(d.id, at.x, at.y, at.rot, d.riders);
      }
      return true;
    },
    pointerUp(): boolean {
      if (groupDrag) {
        const g = groupDrag;
        groupDrag = null;
        if (!g.moved) commitGroup();
        else host.cue(getState().group?.report.problems ? 'warn' : 'drop');
        return true;
      }
      if (!drag) return false;
      const d = drag;
      drag = null;
      aligned = [];
      lastSig = '';
      lifting.forEach((id) => { const o = objs.get(id); if (o) o.falling = true; });
      lifting = new Set();
      actions.endGesture();
      // a click on one of several picked pieces, without moving, picks just that one
      if (d.pickOnClick && !d.moved) actions.select(d.pickOnClick);
      drawSelection();
      if (d.kind === 'move' && d.moved) host.cue(getState().overlap ? 'warn' : 'drop');
      return true;
    },
    /** Hover feedback: what is under the pointer ('handle', 'piece' or nothing). Pass null when the pointer leaves. */
    hover(e: PointerLike | null): 'handle' | 'piece' | null {
      let next: string | null = null;
      let kind: 'handle' | 'piece' | null = null;
      if (getState().photo) {
        hovered = null;
        return null;
      }
      if (getState().group) {
        hovered = null;
        return e && !groupDrag && hitGhost(e) ? 'piece' : null;
      }
      if (e && !drag && !getState().placing && host.getMode() !== 'walk') {
        if (onHandle(e)) kind = 'handle';
        else {
          next = hitTest(e);
          if (next) kind = 'piece';
        }
      }
      hovered = next;
      return kind;
    },
    /** Objects to outline: the picked pieces, and the one under the pointer. */
    highlights(): { selected: T.Object3D[]; hover: T.Object3D[] } {
      const s = getState();
      if (host.getMode() === 'walk' || s.placing || s.group) return { selected: [], hover: [] };
      const picked = s.selection.map((id) => objs.get(id)?.obj).filter((o): o is T.Object3D => !!o);
      const over = hovered && !s.selection.includes(hovered) ? objs.get(hovered)?.obj : undefined;
      return { selected: picked, hover: over ? [over] : [] };
    },
    /** Starts a selection box at the pointer (Shift-drag on empty floor). */
    boxStart(e: PointerLike): void {
      const r = host.labelLayer.getBoundingClientRect();
      const el = document.createElement('div');
      el.className = 'pick-box';
      host.labelLayer.appendChild(el);
      box = { x0: e.clientX - r.left, y0: e.clientY - r.top, x1: e.clientX - r.left, y1: e.clientY - r.top, el };
      boxMove(e);
    },
    boxMove,
    /** Takes the box away without picking anything. */
    boxCancel(): void {
      if (box) box.el.remove();
      box = null;
    },
    /** Picks every piece whose middle is inside the box, along with those already picked. */
    boxEnd(): void {
      if (!box) return;
      const b = box;
      box = null;
      b.el.remove();
      if (!lastCam || (Math.abs(b.x1 - b.x0) < 4 && Math.abs(b.y1 - b.y0) < 4)) return;
      const r = host.labelLayer.getBoundingClientRect();
      const [x0, x1] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)], [y0, y1] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)];
      const mid = new T.Vector3(), bounds = new T.Box3();
      const inside = currentEntries().filter((en) => {
        const o = objs.get(en.uid);
        if (!o) return false;
        bounds.setFromObject(o.obj).getCenter(mid).project(lastCam!);
        if (mid.z > 1) return false;
        const sx = (mid.x * 0.5 + 0.5) * r.width, sy = (-mid.y * 0.5 + 0.5) * r.height;
        return sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1;
      });
      if (inside.length) {
        actions.selectMany(inside.map((en) => en.uid), true);
        host.cue('snap');
      }
    },
    deselect(): void {
      if (getState().selected) actions.select(null);
    },
    /** Where the light of every placed lamp and pendant comes from, at the height it rests. */
    lampLights(): LampLight[] {
      const s = getState();
      const tops = topsFor(s);
      return lampLights(currentEntries(s), s.items, (e) => restingHeight(e, s.items, tops));
    },
    /** Footprints of placed pieces, for walking collisions and the minimap. */
    colliders(): Collider[] {
      const s = getState();
      return furnitureColliders(currentEntries(s), s.items);
    },
    /** Redraw the guides after the walls change. */
    refresh: drawSelection,
    update(cam: T.Camera, w: number, h: number, dt: number): void {
      lastCam = cam;
      const now = performance.now();
      let moved = false;
      objs.forEach((o, id) => {
        const target = o.rest + liftFor(id, o.where);
        if (reduceMotion || (Math.abs(o.y - target) < 1e-4 && Math.abs(o.vy) < 1e-4)) {
          o.y = target;
          o.vy = 0;
        } else {
          // critically damped spring: quick, smooth, no overshoot through the floor
          const x = o.y - target, ex = Math.exp(-SPRING * dt), k = (o.vy + SPRING * x) * dt;
          o.y = target + (x + k) * ex;
          o.vy = (o.vy - SPRING * k) * ex;
        }
        if (o.falling && Math.abs(o.y - target) < 0.02) {
          o.falling = false;
          if (!reduceMotion && o.where !== 'wall' && o.where !== 'ceiling') o.fx = { kind: 'squash', t0: now };
        }
        if (o.obj.position.y !== o.y) {
          o.obj.position.y = o.y;
          moved = true;
        }
        if (o.fx) {
          const t = (now - o.fx.t0) / (o.fx.kind === 'pop' ? 380 : 240);
          if (t >= 1) {
            o.obj.scale.setScalar(1);
            o.fx = null;
          } else if (o.fx.kind === 'pop') {
            o.obj.scale.setScalar(1 + 0.07 * Math.sin(t * Math.PI) * (1 - t * 0.5));
          } else {
            // a soft landing: a little shorter and wider for a moment
            const q = 0.045 * Math.sin(t * Math.PI) * (1 - t);
            o.obj.scale.set(1 + q * 0.6, 1 - q, 1 + q * 0.6);
          }
          moved = true;
        }
      });
      if (moved) host.invalidate();

      // keep the rotate knob about the same size on screen whatever the zoom
      if (handle.visible && handleAt) {
        const live = currentEntries().find((x) => x.uid === handleAt!.uid);
        const a = live ? { ...handleAt, x: live.x, y: live.y, rot: live.rot } : handleAt;
        const fx = Math.sin((a.rot * Math.PI) / 180), fz = Math.cos((a.rot * Math.PI) / 180);
        knobAt.set(a.x, a.rest + 0.06, a.y);
        const r = HANDLE_PX * feetPerPixel(cam, knobAt, h);
        const edge = a.d / 2, dist = edge + r * 2.6;
        knob.scale.setScalar(r);
        knob.position.set(a.x + fx * dist, a.rest + 0.07, a.y + fz * dist);
        const len = Math.max(0.01, dist - r - edge);
        stem.scale.set(Math.max(0.02, r * 0.16), 1, len);
        stem.position.set(a.x + fx * (edge + len / 2), a.rest + 0.065, a.y + fz * (edge + len / 2));
        stem.rotation.y = Math.atan2(fx, fz);
      }

      labels.forEach((l) => {
        if (l.el.hidden) return;
        const v = l.at.clone().project(cam);
        l.el.style.transform = `translate(-50%, -50%) translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
      });
    },
    beginPlacing,
    movePlacingTo,
    commitPlacing,
    cancelPlacing: actions.cancelPlacing,
    dispose(): void {
      unsubscribe();
      if (box) box.el.remove();
      [...objs.keys()].forEach(drop);
      empty(sel);
      empty(guides);
      labels.forEach((l) => l.el.remove());
      knob.geometry.dispose();
      stem.geometry.dispose();
      knobMat.dispose();
      stemMat.dispose();
      knobTex.dispose();
      [lineMat, outlineMat, fillMat, alignMat, groupOkMat, groupBadMat].forEach((m) => m.dispose());
      host.scene.remove(group, sel, guides, handle);
    }
  };
}
