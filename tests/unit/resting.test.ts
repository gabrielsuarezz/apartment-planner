import { describe, expect, it } from 'vitest';
import { portofinoB1 } from '../../src/data/plans/portofino-b1';
import type { Catalog } from '../../src/model/catalog';
import { carried, planSurfaces, restingHeight, ridersOf, supportOf, surfaces } from '../../src/model/layout';
import type { Surface } from '../../src/model/layout';
import type { Entry } from '../../src/model/types';

const catalog: Catalog = {
  table: { id: 'table', name: 'Dining table', category: 'Dining table', group: 'tables', w: 60, d: 24, h: 30 },
  low: { id: 'low', name: 'Coffee table', category: 'Coffee table', w: 48, d: 24, h: 18 },
  dresser: { id: 'dresser', name: 'Dresser', category: 'Dresser', group: 'storage', w: 60, d: 18, h: 36 },
  desk: { id: 'desk', name: 'Desk', category: 'Desk', w: 48, d: 24, h: 29, heightRange: [25, 49], defaultElev: 29 },
  sofa: { id: 'sofa', name: 'Sofa', category: 'Sofa', w: 84, d: 36, h: 33 },
  rug: { id: 'rug', name: 'Rug', category: 'Rug', group: 'rugs', placement: 'rug', w: 96, d: 120, h: 0.5 },
  lamp: { id: 'lamp', name: 'Floor lamp', category: 'Floor lamp', group: 'lighting', w: 15, d: 15, h: 62 },
  art: { id: 'art', name: 'Print', category: 'Wall art', group: 'decor', placement: 'wall', mount: 'wall', w: 36, d: 1.5, h: 48, defaultElev: 57 },
  vase: { id: 'vase', name: 'Vase', category: 'Tabletop', group: 'decor', placement: 'surface', w: 8, d: 8, h: 12 }
};
const at = (item: string, x: number, y: number, rot = 0, uid = item): Entry => ({ uid, item, x, y, rot });
const square = (cx: number, cy: number, half: number, top: number, host?: string): Surface => ({ obb: { cx, cy, hw: half, hd: half, rot: 0 }, top, host });

describe('a plan\'s own tops', () => {
  it('turns counters into tops in feet that belong to no piece', () => {
    const tops = planSurfaces({ fixtures: [{ type: 'counter', x: 2, y: 4, w: 3, d: 2 }, { type: 'fridge', x: 6, y: 4, w: 3, d: 2.5 }] });
    expect(tops).toHaveLength(1);
    expect(tops[0].obb).toEqual({ cx: 3.5, cy: 5, hw: 1.5, hd: 1, rot: 0 });
    expect(tops[0].top).toBe(3);
    expect(tops[0].host).toBeUndefined();
  });
  it('works the tops out once per plan', () => {
    const b1 = planSurfaces(portofinoB1);
    expect(b1).toHaveLength(11);
    expect(planSurfaces(portofinoB1)).toBe(b1);
    const copy = { ...portofinoB1 };
    expect(planSurfaces(copy)).not.toBe(b1);
    expect(planSurfaces(copy)).toEqual(b1);
    expect(planSurfaces({ ...portofinoB1, fixtures: [] })).toEqual([]);
  });
});

describe('surfaces', () => {
  it('adds a top for each table and dresser, at its height in feet', () => {
    const room = [at('table', 5, 5, 90), at('sofa', 10, 10), at('vase', 5, 5), at('rug', 8, 8), at('lamp', 2, 2), at('art', 1, 0.2), at('dresser', 12, 3)];
    const list = surfaces(room, catalog);
    expect(list.map((s) => [s.host, s.top])).toEqual([['table', 2.5], ['dresser', 3]]);
    expect(list[0].obb).toEqual({ cx: 5, cy: 5, hw: 2.5, hd: 1, rot: 90 });
  });
  it('lists the plan\'s tops first and leaves the plan\'s list as it was', () => {
    const fixed = planSurfaces(portofinoB1);
    const list = surfaces([at('table', 20, 12)], catalog, fixed);
    expect(list).toHaveLength(fixed.length + 1);
    expect(list.slice(0, fixed.length)).toEqual(fixed);
    expect(list[fixed.length].host).toBe('table');
    expect(planSurfaces(portofinoB1)).toHaveLength(11);
  });
  it('raises a desk top with its height setting', () => {
    expect(surfaces([at('desk', 0, 0)], catalog)[0].top).toBeCloseTo(29 / 12);
    expect(surfaces([{ ...at('desk', 0, 0), elev: 40 }], catalog)[0].top).toBeCloseTo(40 / 12);
  });
  it('gives a piece whose item is missing no top', () => {
    expect(surfaces([at('gone', 0, 0)], catalog)).toEqual([]);
  });
});

describe('what a piece rests on', () => {
  const room = [at('table', 10, 10), at('low', 20, 10), at('vase', 10.5, 10.2), at('lamp', 20, 10)];
  const tops = surfaces(room, catalog);

  it('finds the table under a tabletop piece and how high it is', () => {
    expect(supportOf(room[2], catalog, tops)?.host).toBe('table');
    expect(restingHeight(room[2], catalog, tops)).toBe(2.5);
  });
  it('puts a tabletop piece with nothing under it on the floor', () => {
    expect(supportOf(at('vase', 15, 10), catalog, tops)).toBeNull();
    expect(restingHeight(at('vase', 15, 10), catalog, tops)).toBe(0);
    expect(restingHeight(at('vase', 10, 10), catalog, [])).toBe(0);
  });
  it('only lifts tabletop pieces, never a floor, rug or wall piece over a table', () => {
    for (const e of [room[3], at('rug', 10, 10), at('art', 10, 10), at('sofa', 10, 10)]) {
      expect(supportOf(e, catalog, tops), e.item).toBeNull();
      expect(restingHeight(e, catalog, tops), e.item).toBe(0);
    }
  });
  it('goes by the center of the piece, edges included', () => {
    // the table spans x 7.5 to 12.5 and y 9 to 11
    expect(supportOf(at('vase', 12.5, 10), catalog, tops)?.host).toBe('table');
    expect(supportOf(at('vase', 12.52, 10), catalog, tops)).toBeNull();
    expect(supportOf(at('vase', 10, 11.02), catalog, tops)).toBeNull();
  });
  it('follows a turned table', () => {
    const turned = surfaces([at('table', 10, 10, 90)], catalog);
    expect(supportOf(at('vase', 10, 12), catalog, turned)?.host).toBe('table');
    expect(supportOf(at('vase', 12, 10), catalog, turned)).toBeNull();
    const diagonal = surfaces([at('table', 10, 10, 45)], catalog);
    expect(supportOf(at('vase', 11.5, 8.5), catalog, diagonal)?.host).toBe('table');
    // inside the diagonal table's bounding box, but off the table
    expect(supportOf(at('vase', 11.5, 11.5), catalog, diagonal)).toBeNull();
  });
  it('picks the highest of several tops under it', () => {
    const stack = surfaces([at('low', 10, 10), at('dresser', 10, 10.5)], catalog, [square(10, 10, 0.5, 2.5)]);
    expect(supportOf(at('vase', 10, 10.3), catalog, stack)?.host).toBe('dresser');
    expect(restingHeight(at('vase', 10, 10.3), catalog, stack)).toBe(3);
    // order does not matter
    expect(supportOf(at('vase', 10, 10.3), catalog, stack.slice().reverse())?.host).toBe('dresser');
  });
  it('rests on a counter rather than a lower table pushed under it', () => {
    // the B1 island spans x 17.6 to 23 and y 22.75 to 25.65, 3 ft high
    const kitchen = surfaces([at('low', 20, 23.5)], catalog, planSurfaces(portofinoB1));
    const s = supportOf(at('vase', 20, 23.5), catalog, kitchen)!;
    expect(s.host).toBeUndefined();
    expect(s.top).toBe(3);
  });
  it('never rests on itself', () => {
    expect(supportOf(at('vase', 0, 0), catalog, [square(0, 0, 1, 1, 'vase')])).toBeNull();
    expect(supportOf(at('vase', 0, 0), catalog, [square(0, 0, 1, 1, 'vase'), square(0, 0, 1, 0.5, 'table')])?.host).toBe('table');
  });
});

describe('what rides on a piece', () => {
  const room = [
    at('table', 10, 10),
    at('vase', 9, 10, 0, 'v1'),
    at('vase', 12, 10.8, 0, 'v2'),
    at('vase', 14, 10, 0, 'v3'),
    at('lamp', 10, 10),
    at('sofa', 30, 10),
    at('vase', 30, 10, 0, 'v4')
  ];

  it('lists the tabletop pieces resting on a table, and nothing else', () => {
    expect(ridersOf(room[0], room, catalog)).toEqual(['v1', 'v2']);
  });
  it('has no riders for a piece without a top', () => {
    expect(ridersOf(room[5], room, catalog)).toEqual([]);
    expect(ridersOf(room[1], room, catalog)).toEqual([]);
  });
  it('leaves out what rests on a higher top above the table', () => {
    expect(ridersOf(room[0], room, catalog, [square(9, 10, 0.5, 3)])).toEqual(['v2']);
    // a lower top under the table does not take anything away
    expect(ridersOf(room[0], room, catalog, [square(9, 10, 0.5, 1)])).toEqual(['v1', 'v2']);
  });
  it('gives a vase over two tables of one height to the one listed first', () => {
    const pair = [at('table', 10, 10, 0, 't1'), at('table', 10, 10, 0, 't2'), at('vase', 10, 10)];
    expect(ridersOf(pair[0], pair, catalog)).toEqual(['vase']);
    expect(ridersOf(pair[1], pair, catalog)).toEqual([]);
  });
  it('has no riders for a piece that is not in the room yet', () => {
    expect(ridersOf(at('table', 10, 10, 0, 'ghost'), room, catalog)).toEqual([]);
  });
});

describe('carrying riders', () => {
  const room = [at('table', 10, 10), { ...at('vase', 11, 10, 0, 'v1'), rot: 30 }, at('vase', 14, 10, 0, 'v2')];

  it('moves the riders with the piece and leaves the rest alone', () => {
    const out = carried(room, 'table', { x: 12, y: 13 }, ['v1']);
    expect(out[0]).toMatchObject({ x: 12, y: 13, rot: 0 });
    expect(out[1]).toMatchObject({ x: 13, y: 13, rot: 30 });
    expect(out[2]).toBe(room[2]);
    // the entries passed in are not changed
    expect(room[0]).toMatchObject({ x: 10, y: 10 });
    expect(room[1]).toMatchObject({ x: 11, y: 10 });
  });
  it('turns riders about the center of the piece', () => {
    // a quarter turn swings the table's east end, and the vase on it, to the north
    const out = carried(room, 'table', { x: 10, y: 10, rot: 90 }, ['v1']);
    expect(out[0].rot).toBe(90);
    expect(out[1].x).toBeCloseTo(10);
    expect(out[1].y).toBeCloseTo(9);
    expect(out[1].rot).toBe(120);
  });
  it('moves and turns at once', () => {
    const out = carried(room, 'table', { x: 20, y: 5, rot: -90 }, ['v1']);
    expect(out[0]).toMatchObject({ x: 20, y: 5, rot: -90 });
    expect(out[1].x).toBeCloseTo(20);
    expect(out[1].y).toBeCloseTo(6);
    expect(out[1].rot).toBe(-60);
  });
  it('turns the short way round past half a turn and keeps rotations in range', () => {
    const turned = [{ ...room[0], rot: 170 }, { ...room[1], rot: 170 }];
    const out = carried(turned, 'table', { x: 10, y: 10, rot: -170 }, ['v1']);
    const a = (20 * Math.PI) / 180;
    expect(out[1].x).toBeCloseTo(10 + Math.cos(a));
    expect(out[1].y).toBeCloseTo(10 - Math.sin(a));
    expect(out[1].rot).toBeCloseTo(-170);
  });
  it('moves only the piece when it carries nothing', () => {
    const out = carried(room, 'table', { x: 12, y: 13 });
    expect(out[0]).toMatchObject({ x: 12, y: 13 });
    expect(out[1]).toBe(room[1]);
  });
  it('keeps the piece\'s rotation when none is given', () => {
    const out = carried([{ ...room[0], rot: 45 }, room[1]], 'table', { x: 11, y: 10 }, ['v1']);
    expect(out[0].rot).toBe(45);
    expect(out[1]).toMatchObject({ x: 12, y: 10, rot: 30 });
  });
  it('returns the list unchanged for a piece that is not in it', () => {
    expect(carried(room, 'nope', { x: 0, y: 0 }, ['v1'])).toBe(room);
  });
});
