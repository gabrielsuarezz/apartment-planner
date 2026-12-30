/* Which inside walls can stand in the cutaway view: the ones that do not come between the camera
   and the floor of the room being looked at. */
import { roomAt } from './plan';
import type { Plan, Pt, Room } from './types';

export interface Eye { x: number; y: number; z: number }

/** Closer than this to the point it turns around, the camera is looking at one room. */
export const CLOSE = 40;

const cache = new WeakMap<Room, Pt[]>();

/** Points spread over a room's floor, leaving out any that belong to a smaller room inside its box. */
export function floorPoints(plan: Plan, room: Room): Pt[] {
  let pts = cache.get(room);
  if (!pts) {
    const [x0, y0, x1, y1] = room.rect, n = 7, inset = 0.8;
    pts = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = x0 + inset + ((x1 - x0 - 2 * inset) * i) / (n - 1);
      const y = y0 + inset + ((y1 - y0 - 2 * inset) * j) / (n - 1);
      if (roomAt(plan, x, y) === room) pts.push([x, y]);
    }
    cache.set(room, pts);
  }
  return pts;
}

/** The share of `points` a wall of this height hides from the camera, 0 to 1. */
export function hiddenShare(a: Pt, b: Pt, height: number, eye: Eye, points: Pt[]): number {
  if (!points.length) return 0;
  const wx = b[0] - a[0], wy = b[1] - a[1];
  let hidden = 0;
  for (const [px, py] of points) {
    const dx = px - eye.x, dy = py - eye.y;
    const det = dx * wy - dy * wx;
    if (Math.abs(det) < 1e-9) continue;
    // t runs from the camera to the point, s along the wall
    const t = ((a[0] - eye.x) * wy - (a[1] - eye.y) * wx) / det;
    const s = ((a[0] - eye.x) * dy - (a[1] - eye.y) * dx) / det;
    if (t > 0 && t < 1 && s > -0.02 && s < 1.02 && eye.z * (1 - t) < height) hidden++;
  }
  return hidden / points.length;
}
