/* Room presets: a furnished room, or a picked group of pieces, saved so it can be set up again
   in any room of any plan. Positions are feet from the middle of the preset's frame, on the
   plan's axes (x east, y south). Furniture is never scaled; only where it stands changes. */
import type { Catalog } from './catalog';
import { placementOf, specFor, standsOnFloor } from './catalog';
import type { Aabb } from './geometry';
import { boxToObb, closestOnSegment, corners, frontOf, insidePolygon, overlaps, rotateAbout } from './geometry';
import type { Collider } from './layout';
import { entryObb, footprint, obstacles, planSurfaces, snapToWall, supportOf, surfaces, wrapRot } from './layout';
import { roomAt } from './plan';
import type { Entry, Facing, FinishMap, Plan, Room, RoomType } from './types';
import { fmt, uid } from './units';

export interface PresetPiece {
  item: string;
  size?: string | number;
  variant?: string;
  colors?: FinishMap;
  elev?: number;
  /** footprint center, feet from the middle of the frame */
  x: number;
  y: number;
  rot: number;
  /** index of the piece this one rests on (a vase on a table) */
  on?: number;
  /** the walls the piece stood against when saved: the gap in feet, by side */
  walls?: Partial<Record<Facing, number>>;
}

export interface RoomPreset {
  id: string;
  name: string;
  /** a whole room, or a picked group */
  kind: 'room' | 'group';
  roomType?: RoomType;
  /** frame size in feet: the room's clear interior, or the box around a group */
  w: number;
  d: number;
  pieces: PresetPiece[];
  createdAt: number;
  from?: { planId: string; plan: string; room?: string };
}

/** Within this many feet of a wall, a piece counts as standing against it. */
export const NEAR = 1.5;
/** Pieces closer than this to each other move as one (chairs at a table, a bed and its nightstands). */
const LINK = 0.75;
/** A free piece this close to one standing against a wall, and facing it, keeps its distance to it. */
const FOLLOW = 3;
const SIDES: Facing[] = ['n', 'e', 's', 'w'];
const NORMAL: Record<Facing, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const round = (v: number): number => Math.round(v * 10000) / 10000 + 0;

/** A room's clear floor: its rect brought in to the wall faces, and which sides have a wall at all. */
export interface RoomBox extends Aabb { walled: Record<Facing, boolean> }

/**
 * The clear floor of a room. Room rects run to wall centerlines, so each side comes in by half
 * the thickness of the wall standing on it (the wall covering most of that side, when several
 * do); a side with no wall (an opening to the next room) stays where it is.
 */
export function roomBox(plan: Pick<Plan, 'walls'>, room: Room): RoomBox {
  const [x0, y0, x1, y1] = room.rect;
  const inset = (side: Facing): number | null => {
    const vertical = side === 'e' || side === 'w';
    const at = side === 'w' ? x0 : side === 'e' ? x1 : side === 'n' ? y0 : y1;
    const lo = vertical ? y0 : x0, hi = vertical ? y1 : x1;
    let best: number | null = null, cover = 0.5;
    for (const w of plan.walls) {
      const a = vertical ? w.a[0] : w.a[1], b = vertical ? w.b[0] : w.b[1];
      if (Math.abs(a - at) > 0.05 || Math.abs(b - at) > 0.05) continue;
      const s0 = vertical ? Math.min(w.a[1], w.b[1]) : Math.min(w.a[0], w.b[0]);
      const s1 = vertical ? Math.max(w.a[1], w.b[1]) : Math.max(w.a[0], w.b[0]);
      const along = Math.min(s1, hi) - Math.max(s0, lo);
      if (along < cover) continue;
      cover = along;
      best = w.t / 2;
    }
    return best;
  };
  const n = inset('n'), s = inset('s'), e = inset('e'), w = inset('w');
  return {
    x0: x0 + (w ?? 0), x1: x1 - (e ?? 0), y0: y0 + (n ?? 0), y1: y1 - (s ?? 0),
    walled: { n: n != null, s: s != null, e: e != null, w: w != null }
  };
}

/** The pieces that belong to a room: those whose center is in it (each piece counts in one room only). */
export function roomEntries(plan: Plan, roomId: string, entries: Entry[]): Entry[] {
  return entries.filter((e) => roomAt(plan, e.x, e.y)?.id === roomId);
}

function piecesOf(chosen: Entry[], plan: Plan, catalog: Catalog, cx: number, cy: number, boxFor: (e: Entry) => RoomBox | null): PresetPiece[] {
  const tops = surfaces(chosen, catalog, planSurfaces(plan));
  const index = new Map(chosen.map((e, i) => [e.uid, i]));
  return chosen.map((e) => {
    const p: PresetPiece = { item: e.item, x: round(e.x - cx), y: round(e.y - cy), rot: e.rot };
    if (e.size != null) p.size = e.size;
    if (e.variant != null) p.variant = e.variant;
    if (e.colors) p.colors = { ...e.colors };
    if (e.elev != null) p.elev = e.elev;
    const where = placementOf(specFor(e, catalog));
    if (where === 'surface') {
      const host = supportOf(e, catalog, tops)?.host;
      if (host && index.has(host)) p.on = index.get(host);
    } else if (where !== 'ceiling') {
      const box = boxFor(e);
      if (box) {
        const b = footprint(e, catalog);
        const gaps: Record<Facing, number> = { w: b.x0 - box.x0, e: box.x1 - b.x1, n: b.y0 - box.y0, s: box.y1 - b.y1 };
        const walls: Partial<Record<Facing, number>> = {};
        for (const side of SIDES) if (box.walled[side] && gaps[side] <= NEAR && gaps[side] > -0.5) walls[side] = round(gaps[side]);
        if (Object.keys(walls).length) p.walls = walls;
      }
    }
    return p;
  });
}

function from(plan: Plan, room?: Room): RoomPreset['from'] {
  const f: NonNullable<RoomPreset['from']> = { planId: plan.id, plan: [plan.complex, plan.name].filter(Boolean).join(' ') };
  if (room) f.room = room.name;
  return f;
}

/** Everything in a room, measured from the middle of its clear floor. Null when the room is unknown or empty. */
export function presetFromRoom(plan: Plan, roomId: string, entries: Entry[], catalog: Catalog, name: string, id: string, now = Date.now()): RoomPreset | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const chosen = roomEntries(plan, roomId, entries);
  if (!chosen.length) return null;
  const box = roomBox(plan, room);
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  const preset: RoomPreset = {
    id, name, kind: 'room', w: round(box.x1 - box.x0), d: round(box.y1 - box.y0),
    pieces: piecesOf(chosen, plan, catalog, cx, cy, () => box), createdAt: now, from: from(plan, room)
  };
  if (room.type) preset.roomType = room.type;
  return preset;
}

/**
 * A picked group, measured from the middle of the box around its footprints. Each piece still
 * remembers the walls of its own room it stood against.
 */
export function presetFromEntries(plan: Plan, chosen: Entry[], catalog: Catalog, name: string, id: string, now = Date.now()): RoomPreset | null {
  if (!chosen.length) return null;
  const boxes = chosen.map((e) => footprint(e, catalog));
  const x0 = Math.min(...boxes.map((b) => b.x0)), x1 = Math.max(...boxes.map((b) => b.x1));
  const y0 = Math.min(...boxes.map((b) => b.y0)), y1 = Math.max(...boxes.map((b) => b.y1));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const roomOf = (e: Entry) => {
    const r = roomAt(plan, e.x, e.y);
    return r ? roomBox(plan, r) : null;
  };
  const room = roomAt(plan, cx, cy) || roomAt(plan, chosen[0].x, chosen[0].y) || undefined;
  const preset: RoomPreset = {
    id, name, kind: 'group', w: round(x1 - x0), d: round(y1 - y0),
    pieces: piecesOf(chosen, plan, catalog, cx, cy, roomOf), createdAt: now, from: from(plan, room)
  };
  if (room?.type) preset.roomType = room.type;
  return preset;
}

/* ---------- fitting a preset into a room ---------- */

export interface FitReport {
  /** how many things are wrong; 0 is a clean fit */
  problems: number;
  /** one short sentence per problem */
  notes: string[];
  /** uids of the pieces with a problem */
  bad: string[];
}

export interface PresetFit extends FitReport {
  /** degrees the preset was turned, 0, 90, 180 or 270 */
  turn: number;
  entries: Entry[];
  /** pairs of pieces that overlapped when saved (chairs tucked under a table), which are not problems */
  allowed: [string, string][];
  /** pieces left out because their catalog item is gone */
  missing: number;
  /** how far the turned frame's shape is from the room's (0 = the same proportions) */
  aspect: number;
}

export interface FitOptions {
  /** walls and built-ins, as the 3D builder makes them */
  walls?: Collider[];
  /** furniture already in the layout that stays */
  others?: Entry[];
  makeUid?: () => string;
}

function overlapPairs(entries: Entry[], catalog: Catalog): [number, number][] {
  const out: [number, number][] = [];
  const floor = entries.map((e) => standsOnFloor(specFor(e, catalog)));
  const obbs = entries.map((e) => entryObb(e, catalog));
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) if (floor[i] && floor[j] && overlaps(obbs[i], obbs[j])) out.push([i, j]);
  }
  return out;
}

const turnSide = (side: Facing, turn: number): Facing => {
  const [x, y] = rotateAbout(NORMAL[side][0], NORMAL[side][1], 0, 0, turn);
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'e' : 'w') : y > 0 ? 's' : 'n';
};

const boxGap = (a: Aabb, b: Aabb): number => Math.max(b.x0 - a.x1, a.x0 - b.x1, b.y0 - a.y1, a.y0 - b.y1);

/**
 * Lays the preset out in a room at one quarter turn. Pieces that stood against a wall keep
 * their gap to the matching wall of the new room (centered when they stood against both);
 * pieces close together move as one; a free piece facing one against a wall keeps its distance
 * to it; anything else keeps its proportional spot in a room preset, or its place in the
 * group, which is centered. Tabletop pieces ride with what they stand on.
 */
function layOut(preset: RoomPreset, keep: number[], turn: number, target: RoomBox, catalog: Catalog, ids: string[]): Entry[] {
  const local = keep.map((i) => preset.pieces[i]);
  const odd = turn % 180 !== 0;
  const frame = { x: (odd ? preset.d : preset.w) / 2, y: (odd ? preset.w : preset.d) / 2 };
  const half = { x: (target.x1 - target.x0) / 2, y: (target.y1 - target.y0) / 2 };
  const ents: Entry[] = local.map((p, k) => {
    const [x, y] = rotateAbout(p.x, p.y, 0, 0, turn);
    const e: Entry = { uid: ids[k], item: p.item, x, y, rot: wrapRot(p.rot + turn) };
    if (p.size != null) e.size = p.size;
    if (p.variant != null) e.variant = p.variant;
    if (p.colors) e.colors = { ...p.colors };
    if (p.elev != null) e.elev = p.elev;
    return e;
  });
  const walls = local.map((p) => {
    const out: Partial<Record<Facing, number>> = {};
    // a piece saved a little into a wall goes flush against the new one
    for (const [side, gap] of Object.entries(p.walls || {}) as [Facing, number][]) out[turnSide(side, turn)] = Math.max(0, gap);
    return out;
  });
  const boxes = ents.map((e) => footprint(e, catalog));
  // what each piece ultimately stands on: itself, or the piece at the bottom of its stack
  const hostOf = local.map((p) => (p.on != null ? keep.indexOf(p.on) : -1));
  const root = (k: number): number => {
    let r = k;
    for (let n = 0; n < local.length && hostOf[r] >= 0 && hostOf[r] !== k; n++) r = hostOf[r];
    return hostOf[r] >= 0 ? k : r;
  };
  const roots = ents.map((_, k) => root(k));

  // group the pieces that stand on their own into clusters that move as one; rugs move alone
  const parent = ents.map((_, k) => k);
  const find = (k: number): number => (parent[k] === k ? k : (parent[k] = find(parent[k])));
  const units = ents.map((_, k) => k).filter((k) => roots[k] === k);
  const isRug = (k: number) => placementOf(specFor(ents[k], catalog)) === 'rug';
  for (const a of units) {
    for (const b of units) {
      if (a < b && !isRug(a) && !isRug(b) && boxGap(boxes[a], boxes[b]) < LINK) parent[find(a)] = find(b);
    }
  }
  const clusters = new Map<number, number[]>();
  for (const k of units) {
    const c = find(k);
    clusters.set(c, [...(clusters.get(c) || []), k]);
  }
  const list = [...clusters.values()].map((members) => ({
    members,
    box: {
      x0: Math.min(...members.map((k) => boxes[k].x0)), x1: Math.max(...members.map((k) => boxes[k].x1)),
      y0: Math.min(...members.map((k) => boxes[k].y0)), y1: Math.max(...members.map((k) => boxes[k].y1))
    } as Aabb,
    shift: { x: 0, y: 0 }
  }));

  for (const axis of ['x', 'y'] as const) {
    const [loSide, hiSide]: Facing[] = axis === 'x' ? ['w', 'e'] : ['n', 's'];
    const lo = axis === 'x' ? 'x0' : 'y0', hi = axis === 'x' ? 'x1' : 'y1';
    const plo = axis === 'x' ? 'y0' : 'x0', phi = axis === 'x' ? 'y1' : 'x1';
    const H = half[axis], F = frame[axis];
    const shifts: (number | null)[] = list.map((c) => {
      // the member nearest each wall decides where the cluster goes
      let sLo: number | null = null, gLo = Infinity, sHi: number | null = null, gHi = Infinity;
      for (const k of c.members) {
        const a = walls[k][loSide], b = walls[k][hiSide];
        if (a != null && a < gLo) { gLo = a; sLo = -H + a - boxes[k][lo]; }
        if (b != null && b < gHi) { gHi = b; sHi = H - b - boxes[k][hi]; }
      }
      if (sLo != null && sHi != null) return (sLo + sHi) / 2;
      return sLo ?? sHi;
    });
    list.forEach((c, i) => {
      if (shifts[i] != null) return;
      // a free cluster facing a nearby anchored one keeps its distance to it
      let best = FOLLOW, follow: number | null = null;
      list.forEach((o, j) => {
        if (shifts[j] == null || j === i) return;
        const across = Math.min(c.box[phi], o.box[phi]) - Math.max(c.box[plo], o.box[plo]);
        if (across <= 0.01) return;
        const gap = Math.max(o.box[lo] - c.box[hi], c.box[lo] - o.box[hi], 0);
        if (gap <= best) { best = gap; follow = j; }
      });
      if (follow != null) { shifts[i] = shifts[follow]; return; }
      const width = c.box[hi] - c.box[lo];
      if (preset.kind === 'room') {
        const room = 2 * F - width;
        const t = room > 0.01 ? Math.max(0, Math.min(1, (c.box[lo] + F) / room)) : 0.5;
        shifts[i] = (2 * H < width ? -width / 2 : -H + t * (2 * H - width)) - c.box[lo];
      } else {
        // a group keeps its shape around the middle of the room, pulled in from the walls if it can be
        let s = 0;
        if (2 * H >= width) {
          if (c.box[lo] + s < -H) s = -H - c.box[lo];
          if (c.box[hi] + s > H) s = H - c.box[hi];
        } else s = -(c.box[lo] + c.box[hi]) / 2;
        shifts[i] = s;
      }
    });
    list.forEach((c, i) => (c.shift[axis] = shifts[i] ?? 0));
  }

  const shiftOf = new Map<number, { x: number; y: number }>();
  for (const c of list) for (const k of c.members) shiftOf.set(k, c.shift);
  const cx = (target.x0 + target.x1) / 2, cy = (target.y0 + target.y1) / 2;
  return ents.map((e, k) => {
    const s = shiftOf.get(roots[k]) || { x: 0, y: 0 };
    return { ...e, x: round(e.x + s.x + cx), y: round(e.y + s.y + cy) };
  });
}

/**
 * Tries the preset in a room at all four quarter turns. Returns one fit per turn, best first:
 * fewest problems, then the closest match of shape, then the least turned.
 */
export function fitPreset(preset: RoomPreset, plan: Plan, roomId: string, catalog: Catalog, opts: FitOptions = {}): PresetFit[] {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const keep = preset.pieces.map((_, i) => i).filter((i) => !!catalog[preset.pieces[i].item]);
  const missing = preset.pieces.length - keep.length;
  const saved = keep.map((i): Entry => ({ ...preset.pieces[i], uid: String(i) }));
  const allowedAt = overlapPairs(saved, catalog);
  const target = roomBox(plan, room);
  const make = opts.makeUid || uid;
  const roomAspect = Math.log((target.x1 - target.x0) / Math.max(0.01, target.y1 - target.y0));
  const fits = [0, 90, 180, 270].map((turn): PresetFit => {
    const ids = keep.map(() => make());
    let entries = layOut(preset, keep, turn, target, catalog, ids);
    if (opts.walls) {
      // wall pieces land on the actual wall face of the new room, still facing the same way
      entries = entries.map((e) => {
        const s = specFor(e, catalog);
        if (placementOf(s) !== 'wall') return e;
        const w = snapToWall(e.x, e.y, s.d / 12, s.w / 24, opts.walls!, 1);
        return w && Math.abs(wrapRot(w.rot - e.rot)) < 1 ? { ...e, x: round(w.x), y: round(w.y) } : e;
      });
    }
    const allowed = allowedAt.map(([a, b]): [string, string] => [ids[a], ids[b]]);
    const report = scoreFit(entries, { plan, room, catalog, walls: opts.walls, others: opts.others, allowed });
    const odd = turn % 180 !== 0;
    const frameAspect = Math.log((odd ? preset.d : preset.w) / Math.max(0.01, odd ? preset.w : preset.d));
    const aspect = preset.kind === 'room' ? Math.round(Math.abs(frameAspect - roomAspect) * 100) / 100 : 0;
    return { turn, entries, allowed, missing, aspect, ...report };
  });
  return fits.sort((a, b) => a.problems - b.problems || a.aspect - b.aspect || a.turn - b.turn);
}

export interface ScoreContext {
  plan: Pick<Plan, 'walls'>;
  room: Room;
  catalog: Catalog;
  walls?: Collider[];
  /** furniture already in the layout that stays */
  others?: Entry[];
  allowed?: [string, string][];
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function howFar(ft: number): string {
  const inch = Math.round(ft * 12);
  return inch < 12 ? `${inch} in` : fmt(ft);
}

/**
 * What is wrong with a set of pieces in a room: overlaps between them (other than those they
 * were saved with), with walls and built-ins, with furniture already there, and anything
 * sticking out of the room.
 */
export function scoreFit(entries: Entry[], ctx: ScoreContext): FitReport {
  const { catalog } = ctx;
  const notes: string[] = [];
  const bad = new Set<string>();
  const name = (e: Entry) => specFor(e, catalog).name;
  const flag = (note: string, ...ids: string[]) => {
    notes.push(note);
    ids.forEach((id) => bad.add(id));
  };
  const allowed = new Set((ctx.allowed || []).map(([a, b]) => pairKey(a, b)));
  const floor = entries.filter((e) => standsOnFloor(specFor(e, catalog)));
  const obb = new Map(entries.map((e) => [e.uid, entryObb(e, catalog)]));

  for (let i = 0; i < floor.length; i++) {
    for (let j = i + 1; j < floor.length; j++) {
      const a = floor[i], b = floor[j];
      if (!allowed.has(pairKey(a.uid, b.uid)) && overlaps(obb.get(a.uid)!, obb.get(b.uid)!)) flag(`The ${name(a)} overlaps the ${name(b)}.`, a.uid, b.uid);
    }
  }

  for (const e of entries) {
    if (placementOf(specFor(e, catalog)) === 'surface') continue;
    let wall = false, fixture = false;
    for (const r of obstacles(e, [], catalog, ctx.walls || [])) {
      if (overlaps(obb.get(e.uid)!, r.obb || boxToObb(r))) {
        if (r.wall) wall = true; else fixture = true;
      }
    }
    if (wall) flag(`The ${name(e)} runs into a wall.`, e.uid);
    if (fixture) flag(`The ${name(e)} overlaps a built-in.`, e.uid);
  }

  // a wall piece needs a wall right behind it (a room's open side has none)
  const segs = (ctx.walls || []).filter((c): c is Extract<Collider, { kind: 'seg' }> => c.kind === 'seg');
  if (segs.length) {
    for (const e of entries) {
      const s = specFor(e, catalog);
      if (placementOf(s) !== 'wall') continue;
      const [fx, fy] = frontOf(e.rot);
      const bx = e.x - fx * (s.d / 24), by = e.y - fy * (s.d / 24);
      const gap = Math.min(...segs.map((c) => closestOnSegment(bx, by, c.ax, c.ay, c.bx, c.by).dist - c.r));
      if (gap > 0.15) flag(`The ${name(e)} is not on a wall.`, e.uid);
    }
  }

  const others = (ctx.others || []).filter((o) => standsOnFloor(specFor(o, catalog)));
  for (const e of floor) {
    const hit = others.find((o) => overlaps(obb.get(e.uid)!, entryObb(o, catalog)));
    if (hit) flag(`The ${name(e)} overlaps the ${name(hit)} already there.`, e.uid);
  }

  const box = roomBox(ctx.plan, ctx.room);
  for (const e of entries) {
    if (placementOf(specFor(e, catalog)) === 'surface') continue;
    const pts = corners(obb.get(e.uid)!);
    let out = 0;
    for (const [x, y] of pts) out = Math.max(out, box.x0 - x, x - box.x1, box.y0 - y, y - box.y1);
    const poly = ctx.room.poly;
    if (poly && pts.some(([x, y]) => !insidePolygon(poly, x, y))) out = Math.max(out, 1 / 12);
    if (out > 1 / 12) flag(`The ${name(e)} sticks out of the room by ${howFar(out)}.`, e.uid);
  }
  return { problems: notes.length, notes, bad: [...bad] };
}

/** The pieces of a fit moved by an offset, as they would be placed. */
export const shiftedEntries = (entries: Entry[], dx: number, dy: number): Entry[] =>
  dx || dy ? entries.map((e) => ({ ...e, x: round(e.x + dx), y: round(e.y + dy) })) : entries;

/** A short description of a preset for lists: "Living room · 12'1" × 14'8" · 7 pieces". */
export function presetSummary(p: RoomPreset): string {
  const what = p.kind === 'room' ? (p.from?.room || 'Room') : 'Group';
  return `${what} · ${fmt(p.w).replace(' ', '')} × ${fmt(p.d).replace(' ', '')} · ${p.pieces.length} ${p.pieces.length === 1 ? 'piece' : 'pieces'}`;
}
