/* Furniture in the scene: keeps one 3D object per placed piece in step with the store, draws
   the selection footprint and clearance guides, and handles dragging and placing. */
import * as T from 'three';
import { FURNITURE } from './furniture.js';
import { actions, currentEntries, getState, selectedEntry, store } from '../store';
import { buildKey, placementOf, specFor } from '../model/catalog';
import { alignTo, clearances, footprint, furnitureColliders, obstacles, SNAP, snapFlush, snapToGrid, snapToWall } from '../model/layout';
import type { Collider, Guide } from '../model/layout';
import type { Entry, Mode } from '../model/types';
import { fmt, uid } from '../model/units';

export interface PointerLike { clientX: number; clientY: number; altKey?: boolean }

export interface PlacementHost {
  scene: T.Scene;
  canvas: HTMLCanvasElement;
  labelLayer: HTMLElement;
  ray: T.Raycaster;
  setRay(e: PointerLike): void;
  floorPoint(e: PointerLike): T.Vector3 | null;
  invalidate(): void;
  getMode(): Mode;
  wallColliders(): Collider[];
  viewCenter(): [number, number];
  signal: AbortSignal;
}

export type Placement = ReturnType<typeof createPlacement>;

export function createPlacement(host: PlacementHost) {
  const group = new T.Group();
  host.scene.add(group);
  const objs = new Map<string, { obj: T.Object3D; key: string }>();
  const pops = new Map<string, number>();
  let drag: { id: string; ox: number; oy: number } | null = null;

  const accent = new T.Color(0x0d6b67), warn = new T.Color(0xd4573d);
  const okTint = new T.Color(0x0d6b67), badTint = new T.Color(0xb3321f);
  const lineMat = new T.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.95 });
  const outlineMat = new T.LineBasicMaterial({ color: accent, depthTest: false, transparent: true });
  const fillMat = new T.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.08 });
  const alignMat = new T.MeshBasicMaterial({ color: warn, depthTest: false, transparent: true, opacity: 0.9 });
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

  const eachMesh = (o: T.Object3D, fn: (m: T.Mesh) => void) => o.traverse((c) => { if ((c as T.Mesh).isMesh) fn(c as T.Mesh); });
  const empty = (g: T.Group) => {
    g.children.slice().forEach((c) => {
      g.remove(c);
      const geo = (c as T.Mesh).geometry;
      if (geo) geo.dispose();
    });
  };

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

  function tintGhost(bad: boolean): void {
    const p = getState().placing;
    const o = p && objs.get(p.uid);
    if (!o) return;
    eachMesh(o.obj, (c) => {
      const m = c.material as T.MeshStandardMaterial;
      if (m.emissive) m.emissive.copy(bad ? badTint : okTint);
    });
  }

  function drop(id: string): void {
    const o = objs.get(id);
    if (!o) return;
    group.remove(o.obj);
    const ghost = o.key.endsWith('|ghost');
    eachMesh(o.obj, (c) => {
      c.geometry.dispose();
      if (ghost) (c.material as T.Material).dispose();
    });
    objs.delete(id);
  }

  function sync(): void {
    const s = getState();
    const want = new Map<string, { entry: Entry; ghost: boolean }>();
    currentEntries(s).forEach((e) => want.set(e.uid, { entry: e, ghost: false }));
    if (s.placing) want.set(s.placing.uid, { entry: s.placing, ghost: true });
    for (const id of [...objs.keys()]) if (!want.has(id)) drop(id);
    want.forEach(({ entry, ghost }, id) => {
      const spec = specFor(entry, s.items);
      const key = buildKey(spec) + (ghost ? '|ghost' : '');
      let o = objs.get(id);
      if (!o || o.key !== key) {
        drop(id);
        const obj = FURNITURE.build(spec);
        obj.userData.uid = id;
        if (ghost) ghostify(obj);
        group.add(obj);
        o = { obj, key };
        objs.set(id, o);
      }
      o.obj.position.set(entry.x, 0, entry.y);
      o.obj.rotation.y = (entry.rot * Math.PI) / 180;
    });
    host.invalidate();
    drawSelection();
  }

  /* ---------- selection footprint and clearance guides ---------- */
  function drawSelection(): void {
    empty(sel);
    empty(guides);
    labels.forEach((l) => (l.el.hidden = true));
    const s = getState();
    const entry = selectedEntry(s);
    if (!entry || host.getMode() === 'walk') {
      sel.visible = false;
      actions.setOverlap(false);
      return;
    }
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
    sel.position.set(entry.x, 0.05, entry.y);
    sel.rotation.y = (entry.rot * Math.PI) / 180;
    sel.visible = true;

    const seg = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.01) return;
      const m = new T.Mesh(new T.BoxGeometry(len, 0.02, 0.06), lineMat);
      m.position.set((x0 + x1) / 2, 0.14, (z0 + z1) / 2);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      m.renderOrder = 999;
      guides.add(m);
    };
    const runs: ['e' | 'w' | 's' | 'n', number, number, number, number][] = [
      ['e', b.x1, cy, b.x1 + c.e, cy],
      ['w', b.x0, cy, b.x0 - c.w, cy],
      ['s', cx, b.y1, cx, b.y1 + c.s],
      ['n', cx, b.y0, cx, b.y0 - c.n]
    ];
    runs.forEach(([k, x0, z0, x1, z1], i) => {
      const dist = c[k];
      if (!isFinite(dist) || dist < 1 / 24 || dist > 30) return;
      seg(x0, z0, x1, z1);
      if (k === 'e' || k === 'w') seg(x1, z1 - 0.25, x1, z1 + 0.25);
      else seg(x1 - 0.25, z1, x1 + 0.25, z1);
      labels[i].el.textContent = fmt(dist);
      labels[i].el.hidden = false;
      labels[i].at.set((x0 + x1) / 2, 0.15, (z0 + z1) / 2);
    });
    // lines showing what the piece has lined up with while it is being moved
    aligned.forEach((gd) => {
      const len = gd.to - gd.from;
      const m = new T.Mesh(new T.BoxGeometry(gd.axis === 'x' ? 0.04 : len, 0.02, gd.axis === 'x' ? len : 0.04), alignMat);
      m.position.set(gd.axis === 'x' ? gd.at : (gd.from + gd.to) / 2, 0.16, gd.axis === 'x' ? (gd.from + gd.to) / 2 : gd.at);
      m.renderOrder = 999;
      guides.add(m);
    });
    actions.setOverlap(c.overlap);
    if (s.placing) tintGhost(c.overlap);
    host.invalidate();
  }

  const unsubscribe = store.subscribe((s, prev) => {
    if (currentEntries(s) !== currentEntries(prev) || s.placing !== prev.placing || s.items !== prev.items) sync();
    else if (s.selected !== prev.selected || s.mode !== prev.mode) drawSelection();
  });

  /* ---------- snapping ---------- */
  // Where a piece being moved ends up. Wall pieces jump to the nearest wall and face the room;
  // the rest line up with their neighbors, and floor pieces then pull flush to anything
  // within three inches. Holding Alt turns all of it off.
  function snapped(entry: Entry, ev: PointerLike): { x: number; y: number; rot?: number } {
    aligned = [];
    if (ev.altKey) return { x: entry.x, y: entry.y };
    const s = getState();
    const spec = specFor(entry, s.items);
    const where = placementOf(spec);
    if (where === 'wall') {
      return snapToWall(entry.x, entry.y, spec.d / 12, spec.w / 24, host.wallColliders()) || { x: entry.x, y: entry.y };
    }
    const all = currentEntries(s);
    const neighbors = all.filter((e) => e.uid !== entry.uid && placementOf(specFor(e, s.items)) !== 'wall');
    const a = alignTo(footprint(entry, s.items), neighbors.map((e) => footprint(e, s.items)));
    const moved = { ...entry, x: entry.x + a.dx, y: entry.y + a.dy };
    if (where !== 'floor') {
      aligned = a.guides;
      return { x: moved.x, y: moved.y };
    }
    const flush = snapFlush(moved, s.items, obstacles(moved, all, s.items, host.wallColliders()));
    // a flush snap wins over alignment on the axis it moved
    aligned = a.guides.filter((g) => Math.abs(g.axis === 'x' ? flush.x - moved.x : flush.y - moved.y) < 1e-6);
    return flush;
  }

  /* ---------- placing a new piece from the catalog ---------- */

  function beginPlacing(itemId: string, sticky: boolean): void {
    const s = getState();
    const item = s.items[itemId];
    if (!item) return;
    const [x, y] = host.viewCenter();
    const e: Entry = { uid: uid(), item: itemId, x, y, rot: 0 };
    if (item.sizes && item.defaultSize != null) e.size = item.defaultSize;
    actions.setPlacing(e, sticky);
  }

  function movePlacingTo(ev: PointerLike): void {
    const p = getState().placing;
    if (!p) return;
    const pt = host.floorPoint(ev);
    if (!pt) return;
    const moved = { ...p, x: snapToGrid(pt.x), y: snapToGrid(pt.z) };
    const at = snapped(moved, ev);
    actions.movePlacing(at.x, at.y, at.rot);
  }

  function commitPlacing(): boolean {
    aligned = [];
    const e = actions.commitPlacing();
    if (!e) return false;
    pops.set(e.uid, performance.now());
    const s = getState();
    const name = specFor(e, s.items).name;
    actions.toast(s.overlap ? `Placed ${name}. It overlaps something; drag it to adjust.` : `Placed ${name}`);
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
    if (target && target.closest && target.closest('input, textarea, select')) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (mod && (k === 'z' || k === 'Z')) {
      if (e.shiftKey) actions.redo(); else actions.undo();
      e.preventDefault();
      return;
    }
    if (mod && (k === 'y' || k === 'Y')) { actions.redo(); e.preventDefault(); return; }
    if (mod) return;
    const s = getState();
    if (!s.selected && !s.placing) return;
    const step = e.shiftKey ? 0.5 : SNAP;
    if (k === 'r' || k === 'R') { actions.rotateSelected(e.shiftKey ? 15 : 90); e.preventDefault(); }
    else if (k === 'Delete' || k === 'Backspace') { actions.removeSelected(); e.preventDefault(); }
    else if (k === 'Escape') { if (s.placing) actions.cancelPlacing(); else actions.select(null); }
    else if (k === 'Enter' && s.placing) { commitPlacing(); e.preventDefault(); }
    else if (k === 'ArrowLeft') { actions.nudgeSelected(-step, 0); e.preventDefault(); }
    else if (k === 'ArrowRight') { actions.nudgeSelected(step, 0); e.preventDefault(); }
    else if (k === 'ArrowUp') { actions.nudgeSelected(0, -step); e.preventDefault(); }
    else if (k === 'ArrowDown') { actions.nudgeSelected(0, step); e.preventDefault(); }
  }, { signal: host.signal });

  /* ---------- pointer hooks (called by the engine) ---------- */
  function hitTest(e: PointerLike): string | null {
    host.setRay(e);
    const hit = host.ray.intersectObjects(group.children, true)[0];
    if (!hit) return null;
    let o: T.Object3D | null = hit.object;
    while (o && !o.userData.uid) o = o.parent;
    return o ? (o.userData.uid as string) : null;
  }

  sync();

  return {
    group,
    pointerDown(e: PointerEvent): boolean {
      if (getState().placing) {
        movePlacingTo(e);
        commitPlacing();
        return true;
      }
      const id = hitTest(e);
      if (!id) return false;
      const entry = currentEntries().find((x) => x.uid === id);
      const p = host.floorPoint(e);
      if (!entry || !p) return false;
      actions.select(id);
      actions.beginGesture();
      drag = { id, ox: p.x - entry.x, oy: p.z - entry.y };
      return true;
    },
    pointerMove(e: PointerEvent): boolean {
      if (!drag) return false;
      const p = host.floorPoint(e);
      const entry = currentEntries().find((x) => x.uid === drag!.id);
      if (!p || !entry) return true;
      const moved = { ...entry, x: snapToGrid(p.x - drag.ox), y: snapToGrid(p.z - drag.oy) };
      const at = snapped(moved, e);
      actions.moveEntry(drag.id, at.x, at.y, at.rot);
      return true;
    },
    pointerUp(): boolean {
      if (!drag) return false;
      drag = null;
      aligned = [];
      actions.endGesture();
      drawSelection();
      return true;
    },
    deselect(): void {
      if (getState().selected) actions.select(null);
    },
    /** Footprints of placed pieces, for walking collisions and the minimap. */
    colliders(): Collider[] {
      const s = getState();
      return furnitureColliders(currentEntries(s), s.items);
    },
    /** Redraw the guides after the walls change. */
    refresh: drawSelection,
    update(cam: T.Camera, w: number, h: number): void {
      if (pops.size) {
        const now = performance.now();
        pops.forEach((t0, id) => {
          const o = objs.get(id);
          const k = (now - t0) / 380;
          if (!o || k >= 1) {
            if (o) o.obj.scale.setScalar(1);
            pops.delete(id);
          } else o.obj.scale.setScalar(1 + 0.07 * Math.sin(k * Math.PI) * (1 - k * 0.5));
          host.invalidate();
        });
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
      [...objs.keys()].forEach(drop);
      empty(sel);
      empty(guides);
      labels.forEach((l) => l.el.remove());
      host.scene.remove(group, sel, guides);
    }
  };
}
