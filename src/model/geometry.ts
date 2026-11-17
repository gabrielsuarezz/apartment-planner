/* Plan geometry: rotated boxes, segments and the tests placement needs.
   Plan coordinates are feet, x east and y south. Angles are degrees unless a name says otherwise,
   and follow the layout convention: 0 = back toward north, positive turns counter-clockwise
   seen from above. */
import type { Pt } from './types';

/** A rectangle that may be rotated: center, half width, half depth, rotation in degrees. */
export interface Obb { cx: number; cy: number; hw: number; hd: number; rot: number }

/** Axis-aligned box. */
export interface Aabb { x0: number; y0: number; x1: number; y1: number }

const rad = (deg: number): number => (deg * Math.PI) / 180;

/** The direction a piece's width runs, and the direction its front faces, as unit vectors. */
export function axes(rot: number): { u: Pt; v: Pt } {
  const c = Math.cos(rad(rot)), s = Math.sin(rad(rot));
  return { u: [c, -s], v: [s, c] };
}

/** The direction the front of a piece faces. */
export const frontOf = (rot: number): Pt => axes(rot).v;

/** The rotation that makes a piece's front face the given direction. */
export function rotFacing(fx: number, fy: number): number {
  return Math.round(((Math.atan2(fx, fy) * 180) / Math.PI) * 1000) / 1000;
}

export function corners(o: Obb): Pt[] {
  const { u, v } = axes(o.rot);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [
    o.cx + u[0] * o.hw * a + v[0] * o.hd * b,
    o.cy + u[1] * o.hw * a + v[1] * o.hd * b
  ] as Pt);
}

export function boundsOf(o: Obb): Aabb {
  const pts = corners(o);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

export const boxToObb = (b: Aabb): Obb => ({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, hw: (b.x1 - b.x0) / 2, hd: (b.y1 - b.y0) / 2, rot: 0 });

/** A wall segment with a half thickness, as a thin rotated box. */
export function segmentObb(ax: number, ay: number, bx: number, by: number, r: number): Obb {
  const dx = bx - ax, dy = by - ay;
  // a box whose width runs along the segment: its u axis (cos, -sin) must equal the direction
  return { cx: (ax + bx) / 2, cy: (ay + by) / 2, hw: Math.hypot(dx, dy) / 2 + r, hd: r, rot: (Math.atan2(-dy, dx) * 180) / Math.PI };
}

/**
 * Whether two rotated boxes overlap by more than `slack` feet. Touching, or overlapping by
 * less than the slack, does not count, so pieces pushed flush against each other pass.
 */
export function overlaps(a: Obb, b: Obb, slack = 0.02): boolean {
  const A = axes(a.rot), B = axes(b.rot);
  const dx = b.cx - a.cx, dy = b.cy - a.cy;
  for (const n of [A.u, A.v, B.u, B.v]) {
    const ra = Math.abs(A.u[0] * n[0] + A.u[1] * n[1]) * a.hw + Math.abs(A.v[0] * n[0] + A.v[1] * n[1]) * a.hd;
    const rb = Math.abs(B.u[0] * n[0] + B.u[1] * n[1]) * b.hw + Math.abs(B.v[0] * n[0] + B.v[1] * n[1]) * b.hd;
    if (Math.abs(dx * n[0] + dy * n[1]) > ra + rb - slack) return false;
  }
  return true;
}

export function containsPoint(o: Obb, x: number, y: number): boolean {
  const { u, v } = axes(o.rot);
  const dx = x - o.cx, dy = y - o.cy;
  return Math.abs(dx * u[0] + dy * u[1]) <= o.hw && Math.abs(dx * v[0] + dy * v[1]) <= o.hd;
}

/** The closest point on a segment to a point, with how far along the segment it is (0..1). */
export function closestOnSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): { x: number; y: number; t: number; dist: number } {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
  const x = ax + vx * t, y = ay + vy * t;
  return { x, y, t, dist: Math.hypot(px - x, py - y) };
}

export function insidePolygon(poly: Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Rotates a point about a center by degrees, in the same sense as a piece's rotation. */
export function rotateAbout(x: number, y: number, cx: number, cy: number, deg: number): Pt {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  const dx = x - cx, dy = y - cy;
  return [cx + dx * c + dy * s, cy - dx * s + dy * c];
}
