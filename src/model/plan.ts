/* Plan helpers shared by the 3D builder, lighting, labels and the room list. */
import { insidePolygon } from './geometry';
import type { Bounds, Facing, Opening, Plan, Room, Site, Wall } from './types';

/**
 * Where an opening sits along its wall, as [start, end] distances in feet from the wall's
 * start point. `span` is already in that form; `range` is an absolute coordinate along the
 * wall's long axis.
 */
export function openingSpan(wall: Wall, o: Opening): [number, number] {
  if (o.span) return [o.span[0], o.span[1]];
  if (!o.range) throw new Error('opening needs a range or a span');
  const ax = wall.a[0], ay = wall.a[1];
  const dx = wall.b[0] - ax, dy = wall.b[1] - ay;
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const alongY = Math.abs(ux) <= Math.abs(uy);
  const u = alongY ? uy : ux;
  const a = alongY ? ay : ax;
  let s0 = (o.range[0] - a) / u;
  let s1 = (o.range[1] - a) / u;
  if (s0 > s1) [s0, s1] = [s1, s0];
  return [s0, s1];
}

/** Bounding box of everything a plan draws: the outline plus rooms that sit outside it (a balcony). */
export function planBounds(plan: Plan): Bounds {
  const xs = plan.outline.map((p) => p[0]).concat(plan.rooms.map((r) => r.rect[0]), plan.rooms.map((r) => r.rect[2]));
  const ys = plan.outline.map((p) => p[1]).concat(plan.rooms.map((r) => r.rect[1]), plan.rooms.map((r) => r.rect[3]));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Ceiling height over a point: the main ceiling, or a lowered one or soffit that covers it. */
export function ceilingAt(plan: Pick<Plan, 'ceiling' | 'drops'>, x: number, y: number): number {
  let z = plan.ceiling;
  for (const d of plan.drops || []) if (d.z < z && insidePolygon(d.poly, x, y)) z = d.z;
  return z;
}

/** Clear interior size of a room: as measured, or the rect to wall centerlines less half a wall each side. */
export function roomInterior(room: Room): { w: number; d: number } {
  if (room.size) return { w: room.size[0], d: room.size[1] };
  const trim = room.outdoor ? 0.3 : 0.45;
  return { w: room.rect[2] - room.rect[0] - trim, d: room.rect[3] - room.rect[1] - trim };
}

export function roomCenter(room: Room): { x: number; y: number } {
  return { x: (room.rect[0] + room.rect[2]) / 2, y: (room.rect[1] + room.rect[3]) / 2 };
}

const area = (r: Room) => (r.rect[2] - r.rect[0]) * (r.rect[3] - r.rect[1]);

/** Rooms that get a ceiling light in the night dollhouse view. */
export function nightLightRooms(plan: Plan, max: number): Room[] {
  if (plan.nightLights) {
    return plan.nightLights.map((id) => plan.rooms.find((r) => r.id === id)).filter((r): r is Room => !!r).slice(0, max);
  }
  const rank = (r: Room) => (r.type === 'living' ? 3 : r.type === 'kitchen' ? 2 : r.type === 'bedroom' ? 1 : 0);
  return plan.rooms
    .filter((r) => !r.small && !r.outdoor)
    .sort((a, b) => rank(b) - rank(a) || area(b) - area(a))
    .slice(0, max);
}

/** The room whose rect contains a point, preferring the smallest match. */
export function roomAt(plan: Plan, x: number, y: number): Room | null {
  let best: Room | null = null;
  for (const r of plan.rooms) {
    if (x >= r.rect[0] && x <= r.rect[2] && y >= r.rect[1] && y <= r.rect[3]) {
      if (!best || area(r) < area(best)) best = r;
    }
  }
  return best;
}

/**
 * The built-in tops small things can be set on (counters, the island, vanities, the washer
 * and dryer), as boxes in plan feet with their height. The heights match engine/builder.
 */
export function fixtureTops(plan: Plan): { x0: number; y0: number; x1: number; y1: number; top: number }[] {
  const out: { x0: number; y0: number; x1: number; y1: number; top: number }[] = [];
  for (const f of plan.fixtures) {
    const box = (w: number, d: number, top: number) => out.push({ x0: f.x, y0: f.y, x1: f.x + w, y1: f.y + d, top });
    if (f.type === 'counter') box(f.w || 0, f.d || 0, f.h || 3);
    else if (f.type === 'island' || f.type === 'dishwasher' || f.type === 'base' || f.type === 'peninsula') box(f.w || 0, f.d || 0, 3);
    else if (f.type === 'vanity') box(f.w || 0, f.d || 0, 2.85);
    else if (f.type === 'washer' || f.type === 'dryer') box(f.w || 2.3, f.d || 2.3, f.style === 'top' ? 3 : 3.1);
  }
  return out;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Which side of the building the front door is on. */
export function entrySide(plan: Plan): Facing {
  const xs = plan.outline.map((p) => p[0]), ys = plan.outline.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const doors = plan.walls.filter((w) => (w.openings || []).some((o) => o.type === 'door'));
  const wall = doors.find((w) => (w.openings || []).some((o) => o.id === 'entry')) || doors.find((w) => w.ext);
  if (!wall) return 's';
  const horizontal = Math.abs(wall.b[0] - wall.a[0]) > Math.abs(wall.b[1] - wall.a[1]);
  if (horizontal) return (wall.a[1] + wall.b[1]) / 2 > cy ? 's' : 'n';
  return (wall.a[0] + wall.b[0]) / 2 > cx ? 'e' : 'w';
}

/**
 * The surroundings for a plan. Anything the plan spells out in `site` is used as given; the
 * rest is laid out around the outline from a seed, so the same plan always looks the same.
 */
export function resolveSite(plan: Plan): Required<Site> {
  const xs = plan.outline.map((p) => p[0]), ys = plan.outline.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const hw = (maxX - minX) / 2, hd = (maxY - minY) / 2, reach = Math.max(hw, hd);
  const given = plan.site || {};
  let seed = 7;
  for (const ch of plan.id) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
  const rnd = seededRandom(seed);
  const walkway = given.walkway || entrySide(plan);

  const palms = given.palms || Array.from({ length: 10 }, (_, i): [number, number, number, number] => {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    return [cx + Math.cos(a) * (hw + 16 + rnd() * 22), cy + Math.sin(a) * (hd + 16 + rnd() * 22), 20 + rnd() * 7, 2 + rnd()];
  });
  const hedges = given.hedges || (walkway === 's' || walkway === 'n'
    ? [[minX - 4.5, minY + 2, minX - 1.5, maxY - 2], [maxX + 1.5, minY + 2, maxX + 4.5, maxY - 2]]
    : [[minX + 2, minY - 4.5, maxX - 2, minY - 1.5], [minX + 2, maxY + 1.5, maxX - 2, maxY + 4.5]]) as [number, number, number, number][];
  const trees = given.trees || Array.from({ length: 5 }, (_, i): [number, number, number] => {
    const a = (i / 5) * Math.PI * 2 + 1.1, r = reach + 30 + rnd() * 25;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1 + rnd() * 0.3];
  });
  const buildings = given.buildings || Array.from({ length: 6 }, (_, i): [number, number, number, number, number, number] => {
    const a = (i / 6) * Math.PI * 2 + 0.5, r = reach + 85 + rnd() * 40;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 50 + rnd() * 80, 46 + rnd() * 74, 30 + rnd() * 20, (rnd() - 0.5) * 0.4];
  });
  return { ground: given.ground || [cx, cy], palms, hedges, trees, buildings, walkway };
}

export const FACING_YAW: Record<string, number> = { n: 0, e: -Math.PI / 2, s: Math.PI, w: Math.PI / 2 };

export function planFacts(plan: Plan): string {
  const parts: string[] = [];
  if (plan.beds != null) parts.push(`${plan.beds} bed`);
  if (plan.baths != null) parts.push(`${plan.baths} bath`);
  if (plan.sqft != null) parts.push(`${plan.sqft.toLocaleString('en-US')} sq ft`);
  return parts.join(' · ');
}

/** A file name for a photo of a layout: "portofino-place-b1-main-2026-11-18.png", in local time. */
export function photoName(plan: Pick<Plan, 'name' | 'complex'>, layout: string, date = new Date()): string {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return [slug([plan.complex, plan.name].filter(Boolean).join(' ')), slug(layout), day].filter(Boolean).join('-') + '.png';
}
