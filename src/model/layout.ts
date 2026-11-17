/* Pure layout logic: footprints, clearances, snapping and the edits a layout supports.
   Positions are plan feet (x east, y south); rotation is degrees, 0 = back toward north. */
import type { Catalog } from './catalog';
import { isMounted, placementOf, specFor, standsOnFloor } from './catalog';
import type { Entry, Layout, Plan, SeedEntry } from './types';
import { uid } from './units';

export const SNAP = 1 / 12;
export const FLUSH = 0.25;

/** Axis-aligned box in plan feet. */
export interface Box { x0: number; y0: number; x1: number; y1: number; wall?: boolean }

export interface Footprint extends Box { w: number; d: number }

/** Wall and fixture shapes produced by the 3D builder, reused for collisions. */
export type Collider =
  | { kind: 'seg'; ax: number; ay: number; bx: number; by: number; r: number }
  | { kind: 'box'; x0: number; y0: number; x1: number; y1: number; furniture?: boolean };

export interface Clearance { e: number; w: number; n: number; s: number; overlap: boolean }

/** A piece's true width and depth in feet plus the upright box that contains it at its rotation. */
export function footprint(entry: Entry, catalog: Catalog): Footprint {
  const s = specFor(entry, catalog);
  const a = (entry.rot * Math.PI) / 180;
  const w = s.w / 12, d = s.d / 12;
  const bw = Math.abs(w * Math.cos(a)) + Math.abs(d * Math.sin(a));
  const bd = Math.abs(w * Math.sin(a)) + Math.abs(d * Math.cos(a));
  return { w, d, x0: entry.x - bw / 2, x1: entry.x + bw / 2, y0: entry.y - bd / 2, y1: entry.y + bd / 2 };
}

/**
 * Everything a piece can bump into: fixtures, straight walls, and other floor-standing pieces.
 * Only floor-standing pieces get in each other's way: wall pieces hang above furniture, rugs
 * lie under it, and the rest sit on or hang over it.
 */
export function obstacles(self: Entry, entries: Entry[], catalog: Catalog, walls: Collider[]): Box[] {
  const list: Box[] = [];
  for (const c of walls) {
    if (c.kind === 'box') list.push(c);
    else if (Math.abs(c.ax - c.bx) < 1e-4 || Math.abs(c.ay - c.by) < 1e-4) {
      list.push({ x0: Math.min(c.ax, c.bx) - c.r, x1: Math.max(c.ax, c.bx) + c.r, y0: Math.min(c.ay, c.by) - c.r, y1: Math.max(c.ay, c.by) + c.r, wall: true });
    }
  }
  if (!standsOnFloor(specFor(self, catalog))) return list;
  for (const e of entries) {
    if (e.uid === self.uid || !standsOnFloor(specFor(e, catalog))) continue;
    list.push(footprint(e, catalog));
  }
  return list;
}

/** Distance from each side of a piece to the nearest obstacle, and whether it overlaps one. */
export function clearances(entry: Entry, catalog: Catalog, obs: Box[]): { b: Footprint; cx: number; cy: number; c: Clearance } {
  const b = footprint(entry, catalog);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const out: Clearance = { e: Infinity, w: Infinity, n: Infinity, s: Infinity, overlap: false };
  const eps = 0.02;
  for (const r of obs) {
    if (r.x0 < b.x1 - eps && r.x1 > b.x0 + eps && r.y0 < b.y1 - eps && r.y1 > b.y0 + eps) out.overlap = true;
    if (cy > r.y0 && cy < r.y1) {
      if (r.x0 >= b.x1 - eps) out.e = Math.min(out.e, Math.max(0, r.x0 - b.x1));
      if (r.x1 <= b.x0 + eps) out.w = Math.min(out.w, Math.max(0, b.x0 - r.x1));
    }
    if (cx > r.x0 && cx < r.x1) {
      if (r.y0 >= b.y1 - eps) out.s = Math.min(out.s, Math.max(0, r.y0 - b.y1));
      if (r.y1 <= b.y0 + eps) out.n = Math.min(out.n, Math.max(0, b.y0 - r.y1));
    }
  }
  return { b, cx, cy, c: out };
}

/** Pulls a piece flush against anything within three inches. Returns the adjusted position. */
export function snapFlush(entry: Entry, catalog: Catalog, obs: Box[]): { x: number; y: number } {
  const { c } = clearances(entry, catalog, obs);
  let { x, y } = entry;
  if (c.overlap) return { x, y };
  if (c.e < FLUSH) x += c.e; else if (c.w < FLUSH) x -= c.w;
  if (c.s < FLUSH) y += c.s; else if (c.n < FLUSH) y -= c.n;
  return { x, y };
}

export const snapToGrid = (v: number): number => Math.round(v / SNAP) * SNAP;

/** Rotation after a step, snapped to 15 degrees and kept within -180..180. */
export function rotated(rot: number, step: number): number {
  return ((Math.round((rot + step) / 15) * 15 + 540) % 360) - 180;
}

/** Height setting after a raise or lower, clamped to what the piece and the ceiling allow. */
export function elevated(entry: Entry, catalog: Catalog, plan: Pick<Plan, 'ceiling'>, delta: number): number | null {
  const s = specFor(entry, catalog);
  if (s.elev == null) return null;
  if (s.heightRange) return Math.max(s.heightRange[0], Math.min(s.heightRange[1], s.elev + delta));
  if (isMounted(s)) return Math.max(s.h / 2 + 6, Math.min(plan.ceiling * 12 - s.h / 2 - 6, s.elev + delta));
  return null;
}

export function seedEntries(seeds: SeedEntry[]): Entry[] {
  return seeds.map((p) => Object.assign({ uid: uid() }, p));
}

export function newLayout(planId: string, name: string, entries: Entry[]): Layout {
  return { id: `${planId}-${uid()}`, planId, name, entries, updatedAt: Date.now() };
}

/** Footprints of the pieces you cannot walk through, slightly inset, for walking and the minimap. */
export function furnitureColliders(entries: Entry[], catalog: Catalog): Collider[] {
  const solid = entries.filter((e) => {
    const p = placementOf(specFor(e, catalog));
    return p === 'floor' || p === 'wall';
  });
  return solid.map((e) => {
    const b = footprint(e, catalog);
    return { kind: 'box', x0: b.x0 + 0.05, y0: b.y0 + 0.05, x1: b.x1 - 0.05, y1: b.y1 - 0.05, furniture: true };
  });
}

export const cloneEntries = (entries: Entry[]): Entry[] => entries.map((e) => Object.assign({}, e));
