/* Pure layout logic: footprints, clearances, snapping and the edits a layout supports.
   Positions are plan feet (x east, y south); rotation is degrees, 0 = back toward north. */
import type { Catalog } from './catalog';
import { isMounted, placementOf, specFor, standsOnFloor } from './catalog';
import { boundsOf, boxToObb, closestOnSegment, overlaps, rotFacing, segmentObb } from './geometry';
import type { Obb } from './geometry';
import type { Entry, Layout, Plan, SeedEntry } from './types';
import { uid } from './units';

export const SNAP = 1 / 12;
export const FLUSH = 0.25;

/**
 * Something a piece can bump into: an axis-aligned box in plan feet, plus its true shape
 * when that is a rotated rectangle (a turned piece of furniture or an angled wall).
 */
export interface Box { x0: number; y0: number; x1: number; y1: number; wall?: boolean; obb?: Obb; angled?: boolean }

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
    } else {
      const obb = segmentObb(c.ax, c.ay, c.bx, c.by, c.r);
      list.push({ ...boundsOf(obb), obb, wall: true, angled: true });
    }
  }
  if (!standsOnFloor(specFor(self, catalog))) return list;
  for (const e of entries) {
    if (e.uid === self.uid || !standsOnFloor(specFor(e, catalog))) continue;
    list.push({ ...footprint(e, catalog), obb: entryObb(e, catalog) });
  }
  return list;
}

/** A piece's true footprint: a rectangle turned to its rotation. */
export function entryObb(entry: Entry, catalog: Catalog): Obb {
  const s = specFor(entry, catalog);
  return { cx: entry.x, cy: entry.y, hw: s.w / 24, hd: s.d / 24, rot: entry.rot };
}

/**
 * Distance from each side of a piece to the nearest obstacle, and whether it overlaps one.
 * Overlap uses true rotated shapes. Distances are measured along the plan's axes from the
 * piece's upright bounding box, and skip angled walls, which have no single distance.
 */
export function clearances(entry: Entry, catalog: Catalog, obs: Box[]): { b: Footprint; cx: number; cy: number; c: Clearance } {
  const b = footprint(entry, catalog);
  const me = entryObb(entry, catalog);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const out: Clearance = { e: Infinity, w: Infinity, n: Infinity, s: Infinity, overlap: false };
  const eps = 0.02;
  for (const r of obs) {
    const near = r.x0 < b.x1 - eps && r.x1 > b.x0 + eps && r.y0 < b.y1 - eps && r.y1 > b.y0 + eps;
    if (near && !out.overlap && overlaps(me, r.obb || boxToObb(r), eps)) out.overlap = true;
    if (r.angled) continue;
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

/**
 * Where a wall-hung piece goes when the pointer is near a wall: centered on the closest
 * point of the nearest wall face within `reach` feet, pushed out by half its depth, and
 * turned to face the room. Returns null when no wall is close enough.
 */
export function snapToWall(px: number, py: number, depth: number, halfWidth: number, walls: Collider[], reach = 4): { x: number; y: number; rot: number } | null {
  let best: { x: number; y: number; rot: number } | null = null;
  let bestDist = reach;
  for (const c of walls) {
    if (c.kind !== 'seg') continue;
    const len = Math.hypot(c.bx - c.ax, c.by - c.ay);
    if (len < 0.5) continue;
    const q = closestOnSegment(px, py, c.ax, c.ay, c.bx, c.by);
    const dist = Math.max(0, q.dist - c.r);
    if (dist >= bestDist) continue;
    const ux = (c.bx - c.ax) / len, uy = (c.by - c.ay) / len;
    // the face on the pointer's side of the wall
    const side = (px - q.x) * -uy + (py - q.y) * ux >= 0 ? 1 : -1;
    const nx = -uy * side, ny = ux * side;
    // keep the whole piece on this stretch of wall when it fits
    let s = q.t * len;
    if (halfWidth * 2 <= len) s = Math.max(halfWidth, Math.min(len - halfWidth, s));
    const off = c.r + depth / 2 + 0.01;
    best = { x: c.ax + ux * s + nx * off, y: c.ay + uy * s + ny * off, rot: rotFacing(nx, ny) };
    bestDist = dist;
  }
  return best;
}

/** A line drawn while dragging to show what a piece has lined up with. */
export interface Guide { axis: 'x' | 'y'; at: number; from: number; to: number }

/**
 * Lines a moving piece up with its neighbors: its edges and center snap to theirs when
 * within `tol` feet. Returns the nudge to apply and the guide lines to draw.
 */
export function alignTo(b: Box, others: Box[], tol = 2 / 12, range = 12): { dx: number; dy: number; guides: Guide[] } {
  const guides: Guide[] = [];
  const pick = (axis: 'x' | 'y'): number => {
    const lo = axis === 'x' ? 'x0' : 'y0', hi = axis === 'x' ? 'x1' : 'y1';
    const plo = axis === 'x' ? 'y0' : 'x0', phi = axis === 'x' ? 'y1' : 'x1';
    const mine = [b[lo], (b[lo] + b[hi]) / 2, b[hi]];
    let best = tol, shift = 0, guide: Guide | null = null;
    for (const o of others) {
      // only neighbors: skip pieces far away across the other axis
      if (o[plo] - b[phi] > range || b[plo] - o[phi] > range) continue;
      const theirs = [o[lo], (o[lo] + o[hi]) / 2, o[hi]];
      for (const m of mine) {
        for (const t of theirs) {
          const d = Math.abs(t - m);
          if (d < best) {
            best = d;
            shift = t - m;
            guide = { axis, at: t, from: Math.min(b[plo], o[plo]), to: Math.max(b[phi], o[phi]) };
          }
        }
      }
    }
    if (guide) guides.push(guide);
    return shift;
  };
  const dx = pick('x'), dy = pick('y');
  return { dx, dy, guides };
}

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
