/* Pure layout logic: footprints, clearances, snapping and the edits a layout supports.
   Positions are plan feet (x east, y south); rotation is degrees, 0 = back toward north. */
import type { Catalog } from './catalog';
import { isMounted, keepsBack, placementOf, specFor, standsOnFloor, topOf } from './catalog';
import { canRecolor, colorParts } from './colors';
import { boundsOf, boxToObb, closestOnSegment, containsPoint, frontOf, overlaps, rotateAbout, rotFacing, segmentObb } from './geometry';
import type { Obb } from './geometry';
import { ceilingAt, fixtureTops } from './plan';
import type { CatalogItem, Entry, Layout, Plan, SeedEntry } from './types';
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
 * Everything a piece can bump into. Walls stop everything. Built-in fixtures (counters,
 * appliances, the tub) stop what stands or lies on the floor; wall pieces hang above them and
 * tabletop pieces sit on them. Only floor-standing pieces get in each other's way: wall
 * pieces hang above furniture, rugs lie under it, and the rest sit on or hang over it.
 */
export function obstacles(self: Entry, entries: Entry[], catalog: Catalog, walls: Collider[]): Box[] {
  const list: Box[] = [];
  const where = placementOf(specFor(self, catalog));
  const fixtures = where === 'floor' || where === 'rug';
  for (const c of walls) {
    if (c.kind === 'box') { if (fixtures) list.push(c); }
    else if (Math.abs(c.ax - c.bx) < 1e-4 || Math.abs(c.ay - c.by) < 1e-4) {
      list.push({ x0: Math.min(c.ax, c.bx) - c.r, x1: Math.max(c.ax, c.bx) + c.r, y0: Math.min(c.ay, c.by) - c.r, y1: Math.max(c.ay, c.by) + c.r, wall: true });
    } else {
      const obb = segmentObb(c.ax, c.ay, c.bx, c.by, c.r);
      list.push({ ...boundsOf(obb), obb, wall: true, angled: true });
    }
  }
  if (where !== 'floor') return list;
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

/** Any angle brought into -180..180 without snapping. */
export const wrapRot = (rot: number): number => ((((rot + 180) % 360) + 360) % 360) - 180;

/* ---------- things resting on other things ---------- */

/** A flat top small things can rest on: a table, a dresser, a kitchen counter. `top` is feet off the floor. */
export interface Surface { obb: Obb; top: number; /** uid of the piece, when it is furniture */ host?: string }

const planTops = new WeakMap<object, Surface[]>();

/** The tops a plan comes with: its counters, vanities and laundry machines. */
export function planSurfaces(plan: Pick<Plan, 'fixtures'>): Surface[] {
  let list = planTops.get(plan);
  if (!list) {
    list = fixtureTops(plan as Plan).map((b) => ({ obb: boxToObb(b), top: b.top }));
    planTops.set(plan, list);
  }
  return list;
}

/** Every top in a room: the plan's built-in ones plus each placed piece that has one. */
export function surfaces(entries: Entry[], catalog: Catalog, fixed: Surface[] = []): Surface[] {
  const out = fixed.slice();
  for (const e of entries) {
    const top = topOf(specFor(e, catalog));
    if (top != null) out.push({ obb: entryObb(e, catalog), top: top / 12, host: e.uid });
  }
  return out;
}

/** What a tabletop piece is resting on: the highest top under its center. Null means the floor. */
export function supportOf(entry: Entry, catalog: Catalog, tops: Surface[]): Surface | null {
  if (placementOf(specFor(entry, catalog)) !== 'surface') return null;
  let best: Surface | null = null;
  for (const s of tops) {
    if (s.host !== entry.uid && containsPoint(s.obb, entry.x, entry.y) && (!best || s.top > best.top)) best = s;
  }
  return best;
}

/** How far off the floor a piece sits, in feet. */
export const restingHeight = (entry: Entry, catalog: Catalog, tops: Surface[]): number => supportOf(entry, catalog, tops)?.top ?? 0;

/** Uids of the pieces resting on a piece. */
export function ridersOf(host: Entry, entries: Entry[], catalog: Catalog, fixed: Surface[] = []): string[] {
  if (topOf(specFor(host, catalog)) == null) return [];
  const tops = surfaces(entries, catalog, fixed);
  return entries.filter((e) => e.uid !== host.uid && supportOf(e, catalog, tops)?.host === host.uid).map((e) => e.uid);
}

/** Moves and turns one piece, carrying the given riders along so they keep their place on it. */
export function carried(entries: Entry[], id: string, to: { x: number; y: number; rot?: number }, riders: string[] = []): Entry[] {
  const host = entries.find((e) => e.uid === id);
  if (!host) return entries;
  const rot = to.rot ?? host.rot;
  const turn = rot - host.rot;
  return entries.map((e) => {
    if (e.uid === id) return { ...e, x: to.x, y: to.y, rot };
    if (!riders.includes(e.uid)) return e;
    const [rx, ry] = turn ? rotateAbout(e.x, e.y, host.x, host.y, turn) : [e.x, e.y];
    return { ...e, x: rx + to.x - host.x, y: ry + to.y - host.y, rot: turn ? wrapRot(e.rot + turn) : e.rot };
  });
}

/* ---------- swapping one piece for another ---------- */

/**
 * The same placed piece as a different catalog item. It keeps its spot and the way it faces;
 * a piece that backs onto a wall keeps its back edge in place when the depth changes. The
 * color carries over when the new item offers the same one, and so does a hanging height.
 */
export function swapped(entry: Entry, toItem: string, catalog: Catalog): Entry {
  const to = catalog[toItem];
  if (!to || toItem === entry.item) return entry;
  const from = specFor(entry, catalog);
  const next: Entry = { uid: entry.uid, item: toItem, x: entry.x, y: entry.y, rot: entry.rot };
  if (entry.id) next.id = entry.id;
  if (to.sizes && to.defaultSize != null) next.size = to.defaultSize;
  if (entry.variant && to.variants?.some((v) => v.id === entry.variant)) next.variant = entry.variant;
  // picked colors carry over for the parts the new piece has too: a mustard sofa stays mustard
  if (entry.colors && canRecolor(to)) {
    const parts = new Set(colorParts(specFor({ item: toItem }, catalog), undefined).map((p) => p.part));
    const kept = Object.fromEntries(Object.entries(entry.colors).filter(([k]) => parts.has(k)));
    if (Object.keys(kept).length) next.colors = kept;
  }
  // a height setting carries over between pieces set the same way: two wall pieces, two
  // hanging lights or two adjustable desks (the store then keeps it within the new limits)
  const hangs = (x: CatalogItem) => placementOf(x) === 'ceiling';
  const alike = (isMounted(to) && isMounted(from)) || (hangs(to) && hangs(from)) || (!!to.heightRange && !!from.heightRange);
  if (entry.elev != null && to.defaultElev != null && alike) next.elev = entry.elev;
  const spec = specFor(next, catalog);
  if (keepsBack(from) && keepsBack(spec)) {
    const [fx, fy] = frontOf(entry.rot);
    const shift = (spec.d - from.d) / 24;
    next.x = entry.x + fx * shift;
    next.y = entry.y + fy * shift;
  }
  return next;
}

/**
 * Entries with everything that hangs on a wall flush against it again. When a plan's walls are
 * corrected, a saved TV or picture can end up inside the wall or a little off it; anything
 * within a few inches of the face it hung on is moved back to that face. Returns the same
 * array when nothing needed to move.
 */
export function rehung(entries: Entry[], catalog: Catalog, plan: Pick<Plan, 'walls'>): Entry[] {
  let changed = false;
  const out = entries.map((e) => {
    if (!catalog[e.item]) return e;
    const s = specFor(e, catalog);
    if (!isMounted(s)) return e;
    const [fx, fy] = frontOf(e.rot), half = s.d / 24;
    let best = Infinity;
    for (const w of plan.walls) {
      const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy);
      if (Math.abs(dx * fx + dy * fy) > 0.02 * len) continue;
      const along = ((e.x - w.a[0]) * dx + (e.y - w.a[1]) * dy) / len;
      if (along < 0 || along > len) continue;
      // how far to move outward to put the back of the piece on the wall's face
      const shift = w.t / 2 - ((e.x - w.a[0]) * fx + (e.y - w.a[1]) * fy - half);
      if (shift > -0.3 && shift < w.t && Math.abs(shift) < Math.abs(best)) best = shift;
    }
    if (best === Infinity || Math.abs(best) < 0.03) return e;
    changed = true;
    return { ...e, x: e.x + fx * best, y: e.y + fy * best };
  });
  return changed ? out : entries;
}

/**
 * Height setting after a raise or lower, clamped to what the piece and the ceiling allow.
 * The setting is the desktop height for an adjustable desk, the center for a wall piece, and
 * the bottom of the fixture for a hanging light. All in inches.
 */
export function elevated(entry: Entry, catalog: Catalog, plan: Pick<Plan, 'ceiling' | 'drops'>, delta: number): number | null {
  const s = specFor(entry, catalog);
  if (s.elev == null) return null;
  const ceiling = ceilingAt(plan, entry.x, entry.y) * 12;
  if (s.heightRange) return Math.max(s.heightRange[0], Math.min(s.heightRange[1], s.elev + delta));
  if (isMounted(s)) return Math.max(s.h / 2 + 6, Math.min(ceiling - s.h / 2 - 6, s.elev + delta));
  // a light too long for the room still hangs from the ceiling, so the ceiling limit wins
  if (placementOf(s) === 'ceiling') return Math.min(ceiling - s.h - 4, Math.max(24, s.elev + delta));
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
