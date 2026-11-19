import { describe, expect, it } from 'vitest';
import type { Catalog } from '../../src/model/catalog';
import { footprint } from '../../src/model/layout';
import type { Collider } from '../../src/model/layout';
import { fitPreset, presetFromEntries, presetFromRoom, presetSummary, roomBox, roomEntries, scoreFit, shiftedEntries } from '../../src/model/rooms';
import type { Entry, Plan, Pt, Room, Wall } from '../../src/model/types';

const catalog: Catalog = {
  sofa: { id: 'sofa', name: 'Sofa', category: 'Sofa', group: 'seating', w: 84, d: 36, h: 32 },
  table: { id: 'table', name: 'Coffee table', category: 'Coffee table', group: 'tables', w: 48, d: 24, h: 16 },
  tv: { id: 'tv', name: 'TV', category: 'TV', mount: 'wall', w: 48, d: 2.4, h: 28, defaultElev: 42 },
  vase: { id: 'vase', name: 'Vase', category: 'Tabletop', placement: 'surface', w: 8, d: 8, h: 12 },
  rug: { id: 'rug', name: 'Rug', category: 'Rug', placement: 'rug', w: 96, d: 60, h: 0.5 },
  dining: { id: 'dining', name: 'Dining table', category: 'Dining table', group: 'tables', w: 60, d: 36, h: 30 },
  chair: { id: 'chair', name: 'Dining chair', category: 'Dining chair', group: 'seating', w: 18, d: 20, h: 34 },
  armchair: { id: 'armchair', name: 'Armchair', category: 'Accent chair', group: 'seating', w: 32, d: 32, h: 30 }
};

const box = (x0: number, y0: number, x1: number, y1: number, t: number): Wall[] => [
  { a: [x0, y0], b: [x1, y0], t }, { a: [x1, y0], b: [x1, y1], t },
  { a: [x1, y1], b: [x0, y1], t }, { a: [x0, y1], b: [x0, y0], t }
];
const planOf = (id: string, rooms: Room[], walls: Wall[]): Plan => ({
  id, name: id.toUpperCase(), ceiling: 9, outline: [[0, 0], [40, 0], [40, 30], [0, 30]] as Pt[],
  walls, floors: [], rooms, fixtures: [], spawn: { x: 1, y: 1, facing: 's' }
});
const collidersOf = (plan: Plan): Collider[] => plan.walls.map((w) => ({ kind: 'seg', ax: w.a[0], ay: w.a[1], bx: w.b[0], by: w.b[1], r: w.t / 2 }));

// A: one 12 x 10 ft living room with half-foot walls. Its clear floor is 0.25..11.75 by 0.25..9.75.
const A = planOf('a', [{ id: 'living', name: 'Living', type: 'living', rect: [0, 0, 12, 10] }], box(0, 0, 12, 10, 0.5));
// B: a wider room, a tall narrow one beside it, and a tiny one, all with thicker walls
const B = planOf('b', [
  { id: 'wide', name: 'Wide', type: 'living', rect: [0, 0, 16, 12] },
  { id: 'tall', name: 'Tall', type: 'bedroom', rect: [16, 0, 26, 20] },
  { id: 'tiny', name: 'Tiny', type: 'office', rect: [26, 0, 32, 6] }
], [...box(0, 0, 16, 12, 0.6), ...box(16, 0, 26, 20, 0.6), ...box(26, 0, 32, 6, 0.6)]);

const at = (uid: string, item: string, x: number, y: number, rot = 0, extra: Partial<Entry> = {}): Entry => ({ uid, item, x, y, rot, ...extra });
// sofa against the west wall facing east, coffee table 18 in in front of it with a vase on it, TV on the east wall
const living: Entry[] = [
  at('sofa', 'sofa', 1.75, 5, 90),
  at('table', 'table', 5.75, 5, 90),
  at('vase', 'vase', 5.75, 4.5),
  at('tv', 'tv', 11.64, 5, -90, { elev: 44 })
];
let n = 0;
const makeUid = () => `p${++n}`;
const byItem = (list: Entry[], item: string) => list.find((e) => e.item === item)!;

describe('roomBox', () => {
  it('brings each side in to the face of the wall standing on it', () => {
    const b = roomBox(B, B.rooms[0]);
    expect([b.x0, b.y0, b.x1, b.y1].map((v) => +v.toFixed(3))).toEqual([0.3, 0.3, 15.7, 11.7]);
    expect(b.walled).toEqual({ n: true, s: true, e: true, w: true });
  });
  it('uses the wall covering most of a side when a short stub of thicker wall meets it', () => {
    const mixed = planOf('m', [{ id: 'r', name: 'R', rect: [0, 0, 10, 12] }], [
      ...box(0, 0, 10, 12, 0.5).filter((w) => w.a[0] !== 10 || w.b[0] !== 10),
      { a: [10, 0], b: [10, 1.2], t: 0.67 }, { a: [10, 1.2], b: [10, 12], t: 0.375 }
    ]);
    expect(roomBox(mixed, mixed.rooms[0]).x1).toBeCloseTo(10 - 0.1875, 6);
  });
  it('leaves a side with no wall at the rect line', () => {
    const open = planOf('o', [{ id: 'r', name: 'R', rect: [0, 0, 10, 10] }], box(0, 0, 10, 10, 0.5).slice(0, 3));
    const b = roomBox(open, open.rooms[0]);
    expect(b.x0).toBe(0);
    expect(b.walled.w).toBe(false);
    expect(b.x1).toBe(9.75);
  });
});

describe('saving a preset', () => {
  it('takes the pieces centered in the room, measured from the middle of its clear floor', () => {
    const outside = at('out', 'armchair', 14, 5);
    const p = presetFromRoom(A, 'living', [...living, outside], catalog, 'Lounge', 'p1', 5)!;
    expect(p).toMatchObject({ id: 'p1', name: 'Lounge', kind: 'room', roomType: 'living', w: 11.5, d: 9.5, createdAt: 5, from: { planId: 'a', room: 'Living' } });
    expect(p.pieces.map((x) => x.item)).toEqual(['sofa', 'table', 'vase', 'tv']);
    expect(p.pieces[0]).toMatchObject({ x: -4.25, y: 0, rot: 90 });
    expect(p.pieces[3].elev).toBe(44);
  });
  it('records the walls a piece stands against and what a tabletop piece rests on', () => {
    const p = presetFromRoom(A, 'living', living, catalog, 'Lounge', 'p1')!;
    const [sofa, table, vase, tv] = p.pieces;
    // the 7 ft sofa is flush with the west wall and within 1.5 ft of the north and south walls
    expect(sofa.walls).toEqual({ w: 0, n: 1.25, s: 1.25 });
    expect(table.walls).toBeUndefined();
    expect(vase.on).toBe(1);
    expect(tv.walls?.e).toBeCloseTo(0.01, 3);
  });
  it('gives nothing for an empty or unknown room', () => {
    expect(presetFromRoom(A, 'living', [], catalog, 'x', 'x')).toBeNull();
    expect(presetFromRoom(A, 'nope', living, catalog, 'x', 'x')).toBeNull();
  });
  it('frames a picked group by the box around its footprints, still knowing its walls', () => {
    const p = presetFromEntries(A, living.slice(0, 3), catalog, 'Sofa set', 'g1')!;
    expect(p.kind).toBe('group');
    expect(p.w).toBeCloseTo(6.75 - 0.25, 6);
    expect(p.d).toBe(7);
    expect(p.pieces[0].walls?.w).toBe(0);
    expect(p.roomType).toBe('living');
    expect(presetSummary(p)).toBe("Group · 6'6\" × 7'0\" · 3 pieces");
  });
  it('counts each piece in one room only', () => {
    expect(roomEntries(A, 'living', living)).toHaveLength(4);
  });
});

describe('fitting a preset', () => {
  const preset = presetFromRoom(A, 'living', living, catalog, 'Lounge', 'p1')!;

  it('puts every piece back where it was in the room it came from', () => {
    const [best] = fitPreset(preset, A, 'living', catalog, { walls: collidersOf(A), makeUid });
    expect(best.turn).toBe(0);
    expect(best.problems).toBe(0);
    for (const e of living) {
      const got = byItem(best.entries, e.item);
      expect(got.x).toBeCloseTo(e.x, 3);
      expect(got.y).toBeCloseTo(e.y, 3);
      expect(got.rot).toBe(e.rot);
    }
    expect(byItem(best.entries, 'tv').elev).toBe(44);
  });

  it('keeps wall pieces on the walls, the table in front of the sofa and the vase on the table in a bigger room', () => {
    const fits = fitPreset(preset, B, 'wide', catalog, { walls: collidersOf(B), makeUid });
    expect(fits).toHaveLength(4);
    const best = fits[0];
    expect(best.turn).toBe(0);
    expect(best.problems).toBe(0);
    const sofa = byItem(best.entries, 'sofa'), table = byItem(best.entries, 'table'), vase = byItem(best.entries, 'vase'), tv = byItem(best.entries, 'tv');
    const fs = footprint(sofa, catalog), ft = footprint(table, catalog);
    expect(fs.x0).toBeCloseTo(0.3, 3);           // still flush with the west wall
    expect(sofa.y).toBeCloseTo(6, 3);            // it stood near both the north and south walls, so it is centered
    expect(ft.x0 - fs.x1).toBeCloseTo(1.5, 3);   // the same 18 in in front of the sofa
    expect(table.y).toBeCloseTo(6, 3);
    expect(vase.x - table.x).toBeCloseTo(0, 3);  // still on the table, at the same spot on it
    expect(vase.y - table.y).toBeCloseTo(-0.5, 3);
    expect(tv.x).toBeCloseTo(16 - 0.3 - 0.1 - 0.01, 3); // on the face of the east wall
    expect(tv.rot).toBe(-90);
  });

  it('turns to match a room of a different shape, the sofa then backing onto another wall', () => {
    const fits = fitPreset(preset, B, 'tall', catalog, { walls: collidersOf(B), makeUid });
    const best = fits[0];
    expect(best.problems).toBe(0);
    expect(best.turn).toBe(90);
    expect(fits.map((f) => f.turn).sort()).toEqual([0, 180, 270, 90]);
    const sofa = byItem(best.entries, 'sofa');
    // a quarter turn takes the west wall to the south: the sofa backs onto it and faces north
    expect(Math.abs(sofa.rot)).toBe(180);
    expect(footprint(sofa, catalog).y1).toBeCloseTo(20 - 0.3, 3);
  });

  it('reports what does not fit in a room that is too small', () => {
    const fits = fitPreset(preset, B, 'tiny', catalog, { walls: collidersOf(B), makeUid });
    expect(fits[0].problems).toBeGreaterThan(0);
    expect(fits[0].notes.some((x) => /sticks out of the room by/.test(x))).toBe(true);
    expect(fits[0].bad.length).toBeGreaterThan(0);
  });

  it('moves a dining set as one, and the chairs tucked under the table are not a problem', () => {
    const set: Entry[] = [
      at('t', 'dining', 6, 5),
      at('c1', 'chair', 5, 3.7, 180), at('c2', 'chair', 7, 3.7, 180),
      at('c3', 'chair', 5, 6.3), at('c4', 'chair', 7, 6.3)
    ];
    const p = presetFromRoom(A, 'living', set, catalog, 'Dining', 'd1')!;
    const [best] = fitPreset(p, B, 'wide', catalog, { walls: collidersOf(B), makeUid });
    expect(best.problems).toBe(0);
    expect(best.allowed.length).toBe(4);
    const t = byItem(best.entries, 'dining');
    expect(t.x).toBeCloseTo(8, 3);
    expect(t.y).toBeCloseTo(6, 3);
    const chairs = best.entries.filter((e) => e.item === 'chair');
    expect(chairs.map((c) => [+(c.x - t.x).toFixed(3), +(c.y - t.y).toFixed(3)])).toEqual([[-1, -1.3], [1, -1.3], [-1, 1.3], [1, 1.3]]);
  });

  it('centers a floating picked group in the new room', () => {
    const set: Entry[] = [at('t', 'dining', 6, 5.2), at('c1', 'chair', 6, 3.9, 180)];
    const p = presetFromEntries(A, set, catalog, 'Pair', 'g1')!;
    const [best] = fitPreset(p, B, 'wide', catalog, { walls: collidersOf(B), makeUid });
    const fp = best.entries.map((e) => footprint(e, catalog));
    const x0 = Math.min(...fp.map((b) => b.x0)), x1 = Math.max(...fp.map((b) => b.x1));
    const y0 = Math.min(...fp.map((b) => b.y0)), y1 = Math.max(...fp.map((b) => b.y1));
    expect((x0 + x1) / 2).toBeCloseTo(8, 3);
    expect((y0 + y1) / 2).toBeCloseTo(6, 3);
    expect(best.turn).toBe(0);
  });

  it('lets a rug follow the sofa it lies under', () => {
    const withRug = [...living, at('rug', 'rug', 4.5, 5, 90)];
    const p = presetFromRoom(A, 'living', withRug, catalog, 'Lounge', 'p2')!;
    const [best] = fitPreset(p, B, 'wide', catalog, { walls: collidersOf(B), makeUid });
    const sofa = byItem(best.entries, 'sofa'), rug = byItem(best.entries, 'rug');
    expect(rug.x - sofa.x).toBeCloseTo(4.5 - 1.75, 3);
  });

  it('counts overlaps with furniture that stays in the room', () => {
    const others = [at('keep', 'armchair', 5.8, 6)];
    const fits = fitPreset(preset, B, 'wide', catalog, { walls: collidersOf(B), others, makeUid });
    const straight = fits.find((f) => f.turn === 0)!;
    expect(straight.notes).toContain('The Coffee table overlaps the Armchair already there.');
    expect(fits[0].turn).not.toBe(0);
  });

  it('sets a piece saved a little into a wall flush against the new one', () => {
    const p = presetFromRoom(A, 'living', [at('sofa', 'sofa', 1.6, 5, 90)], catalog, 'Into the wall', 'w1')!;
    expect(p.pieces[0].walls?.w).toBeCloseTo(-0.15, 6);
    const [best] = fitPreset(p, B, 'wide', catalog, { walls: collidersOf(B), makeUid });
    expect(footprint(best.entries[0], catalog).x0).toBeCloseTo(0.3, 6);
    expect(best.problems).toBe(0);
  });

  it('leaves out pieces whose catalog item is gone', () => {
    const less = { ...catalog };
    delete less.vase;
    const [best] = fitPreset(preset, B, 'wide', less, { makeUid });
    expect(best.missing).toBe(1);
    expect(best.entries).toHaveLength(3);
  });

  it('gives each fit fresh uids', () => {
    const fits = fitPreset(preset, B, 'wide', catalog, { makeUid });
    const all = fits.flatMap((f) => f.entries.map((e) => e.uid));
    expect(new Set(all).size).toBe(all.length);
    expect(fitPreset(preset, B, 'nowhere', catalog)).toEqual([]);
  });
});

describe('scoreFit', () => {
  const room = B.rooms[0];
  it('notes a piece running into a wall or a built-in', () => {
    const walls: Collider[] = [...collidersOf(B), { kind: 'box', x0: 6, y0: 0.3, x1: 9, y1: 2.3 }];
    const r = scoreFit([at('s', 'sofa', 1, 6, 90), at('t', 'table', 7, 2, 0)], { plan: B, room, catalog, walls });
    expect(r.notes).toContain('The Sofa runs into a wall.');
    expect(r.notes).toContain('The Coffee table overlaps a built-in.');
    expect(r.bad.sort()).toEqual(['s', 't']);
  });
  it('notes a wall piece with no wall behind it, as on an open side of a room', () => {
    const open = planOf('o', [{ id: 'r', name: 'R', rect: [0, 0, 10, 10] }], box(0, 0, 10, 10, 0.5).slice(0, 3));
    const walls = collidersOf(open);
    const tvs = [at('hung', 'tv', 9.64, 5, -90), at('open', 'tv', 0.11, 5, 90)];
    const r = scoreFit(tvs, { plan: open, room: open.rooms[0], catalog, walls });
    expect(r.notes).toEqual(['The TV is not on a wall.']);
    expect(r.bad).toEqual(['open']);
  });
  it('says how far a piece sticks out, in inches or feet', () => {
    const r = scoreFit([at('s', 'sofa', 13.2, 6, 0)], { plan: B, room, catalog });
    expect(r.notes).toEqual(["The Sofa sticks out of the room by 1' 0\"."]);
  });
  it('moves a fit by an offset', () => {
    expect(shiftedEntries([at('s', 'sofa', 1, 2)], 0.5, -1)[0]).toMatchObject({ x: 1.5, y: 1 });
  });
});
