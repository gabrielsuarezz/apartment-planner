import { describe, expect, it } from 'vitest';
import type { Catalog } from '../../src/model/catalog';
import { alignTo, clearances, elevated, footprint, furnitureColliders, obstacles, rotated, seedEntries, snapFlush, snapToGrid, snapToWall } from '../../src/model/layout';
import type { Collider } from '../../src/model/layout';
import type { Entry } from '../../src/model/types';
import { fmt, fmtShort, inches } from '../../src/model/units';

const catalog: Catalog = {
  table: { id: 'table', name: 'Table', category: 'Table', w: 60, d: 24, h: 30 },
  stool: { id: 'stool', name: 'Stool', category: 'Stool', w: 12, d: 12, h: 18 },
  tv: { id: 'tv', name: 'TV', category: 'TV', mount: 'wall', w: 48, d: 2.4, h: 28, defaultElev: 42 },
  desk: { id: 'desk', name: 'Desk', category: 'Desk', w: 59, d: 27, h: 29, heightRange: [25.6, 49.2], defaultElev: 29 }
};
const at = (item: string, x: number, y: number, rot = 0, uid = item): Entry => ({ uid, item, x, y, rot });

describe('footprint', () => {
  it('converts inches to feet around the center', () => {
    const f = footprint(at('table', 10, 10), catalog);
    expect([f.w, f.d]).toEqual([5, 2]);
    expect([f.x0, f.x1, f.y0, f.y1]).toEqual([7.5, 12.5, 9, 11]);
  });
  it('swaps the box when turned a quarter', () => {
    const f = footprint(at('table', 10, 10, 90), catalog);
    expect(f.x1 - f.x0).toBeCloseTo(2);
    expect(f.y1 - f.y0).toBeCloseTo(5);
    expect(f.w).toBe(5);
  });
  it('grows the box when turned diagonally', () => {
    const f = footprint(at('table', 0, 0, 45), catalog);
    expect(f.x1 - f.x0).toBeCloseTo(7 * Math.SQRT1_2);
  });
});

describe('obstacles', () => {
  const walls: Collider[] = [
    { kind: 'seg', ax: 0, ay: 0, bx: 20, by: 0, r: 0.25 },
    { kind: 'seg', ax: 0, ay: 0, bx: 5, by: 5, r: 0.2 },
    { kind: 'box', x0: 15, y0: 5, x1: 18, y1: 8 }
  ];
  const entries = [at('table', 10, 10), at('stool', 3, 3), at('tv', 10, 0.4)];

  it('turns straight walls into boxes, keeps fixtures, and gives angled walls their true shape', () => {
    const list = obstacles(entries[0], [entries[0]], catalog, walls);
    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({ x0: -0.25, x1: 20.25, y0: -0.25, y1: 0.25, wall: true });
    expect(list[1]).toMatchObject({ angled: true, wall: true });
    expect(list[1].obb!.hd).toBeCloseTo(0.2);
    expect(list[2]).toMatchObject({ x0: 15, y0: 5 });
  });
  it('lets floor pieces bump into each other but not into wall-mounted ones', () => {
    const list = obstacles(entries[0], entries, catalog, []);
    expect(list).toHaveLength(1);
    expect(list[0].x0).toBeCloseTo(2.5);
    expect(list[0].obb).toMatchObject({ cx: 3, cy: 3, rot: 0 });
  });
  it('judges overlap by the true rotated shape, not the bounding box', () => {
    // a stool sits in an empty corner of a diagonal table's bounding box
    const table = at('table', 10, 10, 45);
    const stool = at('stool', 12, 12);
    const obs = obstacles(stool, [table, stool], catalog, []);
    expect(obs[0].x1).toBeGreaterThan(11.5);
    expect(obs[0].y1).toBeGreaterThan(11.5);
    expect(clearances(stool, catalog, obs).c.overlap).toBe(false);
    expect(clearances(at('stool', 10.8, 9.4), catalog, obs).c.overlap).toBe(true);
  });
  it('notices a piece pushed into an angled wall', () => {
    const angled: Collider[] = [{ kind: 'seg', ax: 0, ay: 0, bx: 6, by: 6, r: 0.2 }];
    expect(clearances(at('stool', 3, 3), catalog, obstacles(at('stool', 3, 3), [], catalog, angled)).c.overlap).toBe(true);
    expect(clearances(at('stool', 5, 1.5), catalog, obstacles(at('stool', 5, 1.5), [], catalog, angled)).c.overlap).toBe(false);
  });
  it('lets wall-mounted pieces ignore furniture', () => {
    expect(obstacles(entries[2], entries, catalog, [])).toHaveLength(0);
  });
});

describe('clearances and snapping', () => {
  const wall = [{ x0: 12.6, x1: 13, y0: 0, y1: 20, wall: true }];

  it('measures the gap on each side', () => {
    const { c } = clearances(at('table', 10, 10), catalog, wall);
    expect(c.e).toBeCloseTo(0.1);
    expect(c.w).toBe(Infinity);
    expect(c.overlap).toBe(false);
  });
  it('flags an overlap', () => {
    expect(clearances(at('table', 11, 10), catalog, wall).c.overlap).toBe(true);
  });
  it('pulls a piece flush when it is within three inches', () => {
    expect(snapFlush(at('table', 10, 10), catalog, wall).x).toBeCloseTo(10.1);
    expect(snapFlush(at('table', 9.5, 10), catalog, wall).x).toBe(9.5);
  });
  it('leaves an overlapping piece where it is', () => {
    expect(snapFlush(at('table', 11, 10), catalog, wall)).toEqual({ x: 11, y: 10 });
  });
  it('snaps to whole inches', () => {
    expect(snapToGrid(1.04)).toBeCloseTo(1 + 1 / 12 - 1 / 12 + 0.0, 5);
    expect(snapToGrid(1.05) * 12).toBeCloseTo(13);
  });
});

describe('hanging on walls', () => {
  const room: Collider[] = [
    { kind: 'seg', ax: 0, ay: 0, bx: 20, by: 0, r: 0.25 },
    { kind: 'seg', ax: 20, ay: 0, bx: 20, by: 10, r: 0.2 },
    { kind: 'box', x0: 5, y0: 5, x1: 6, y1: 6 }
  ];
  it('puts a piece on the nearest wall face, turned to face the room', () => {
    const hit = snapToWall(8, 1.5, 0.2, 1.5, room)!;
    expect(hit.x).toBeCloseTo(8);
    expect(hit.y).toBeCloseTo(0.25 + 0.1 + 0.01);
    expect(hit.rot).toBeCloseTo(0);
  });
  it('faces west on an east wall', () => {
    const hit = snapToWall(18.5, 6, 0.2, 1.5, room)!;
    expect(hit.x).toBeCloseTo(20 - 0.2 - 0.1 - 0.01);
    expect(hit.y).toBeCloseTo(6);
    expect(hit.rot).toBeCloseTo(-90);
  });
  it('uses the outside face when the pointer is outside', () => {
    const hit = snapToWall(8, -1, 0.2, 1.5, room)!;
    expect(hit.y).toBeCloseTo(-0.36);
    expect(Math.abs(hit.rot)).toBeCloseTo(180);
  });
  it('keeps the whole piece on the wall near its end', () => {
    expect(snapToWall(0.4, 1, 0.2, 1.5, room)!.x).toBeCloseTo(1.5);
    expect(snapToWall(19.9, 1, 0.2, 1.5, room.slice(0, 1))!.x).toBeCloseTo(18.5);
  });
  it('centers a piece wider than the wall on the pointer', () => {
    const short: Collider[] = [{ kind: 'seg', ax: 0, ay: 0, bx: 4, by: 0, r: 0.2 }];
    expect(snapToWall(1, 1, 0.3, 4, short)!.x).toBeCloseTo(1);
  });
  it('gives up when no wall is within reach', () => {
    expect(snapToWall(10, 9, 0.2, 1.5, room)).toBeNull();
    expect(snapToWall(10, 3, 0.2, 1.5, room, 2)).toBeNull();
  });
});

describe('lining up with neighbors', () => {
  const b = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });
  it('snaps an edge to a neighbor edge and says where the guide goes', () => {
    const r = alignTo(b(10.1, 5, 12.1, 6), [b(10, 8, 13, 9)]);
    expect(r.dx).toBeCloseTo(-0.1);
    expect(r.dy).toBe(0);
    expect(r.guides).toEqual([{ axis: 'x', at: 10, from: 5, to: 9 }]);
  });
  it('snaps centers together', () => {
    const r = alignTo(b(10.95, 5, 12.95, 6), [b(10, 8, 14, 9)]);
    expect(r.dx).toBeCloseTo(0.05);
  });
  it('can line up on both axes at once', () => {
    const r = alignTo(b(10.1, 5.05, 12.1, 6.05), [b(10, 8, 13, 9), b(20, 5, 22, 7)]);
    expect(r.dx).toBeCloseTo(-0.1);
    expect(r.dy).toBeCloseTo(-0.05);
    expect(r.guides.map((g) => g.axis).sort()).toEqual(['x', 'y']);
  });
  it('ignores neighbors outside the tolerance or far away', () => {
    expect(alignTo(b(10.3, 5, 12, 6), [b(10, 8, 13, 9)]).guides).toHaveLength(0);
    expect(alignTo(b(10.1, 5, 12.1, 6), [b(10, 40, 13, 41)]).dx).toBe(0);
  });
});

describe('edits', () => {
  it('rotates in 15 degree steps and wraps past half a turn', () => {
    expect(rotated(0, 90)).toBe(90);
    expect(rotated(170, 15)).toBe(-180);
    expect(rotated(7, 15)).toBe(15);
    expect(rotated(-90, -90)).toBe(-180);
  });
  it('keeps a wall-mounted piece between the floor and the ceiling', () => {
    const plan = { ceiling: 9 };
    expect(elevated(at('tv', 0, 0), catalog, plan, 2)).toBe(44);
    expect(elevated({ ...at('tv', 0, 0), elev: 200 }, catalog, plan, 2)).toBe(9 * 12 - 14 - 6);
    expect(elevated({ ...at('tv', 0, 0), elev: 5 }, catalog, plan, -2)).toBe(14 + 6);
  });
  it('keeps an adjustable desk within its range', () => {
    expect(elevated({ ...at('desk', 0, 0), elev: 49 }, catalog, { ceiling: 9 }, 2)).toBe(49.2);
    expect(elevated({ ...at('desk', 0, 0), elev: 26 }, catalog, { ceiling: 9 }, -2)).toBe(25.6);
  });
  it('has no height setting for ordinary pieces', () => {
    expect(elevated(at('table', 0, 0), catalog, { ceiling: 9 }, 2)).toBeNull();
  });
  it('gives every seeded piece its own id', () => {
    const seeded = seedEntries([{ id: 'a', item: 'table', x: 1, y: 2, rot: 0 }, { id: 'b', item: 'stool', x: 3, y: 4, rot: 90 }]);
    expect(seeded[0].uid).not.toBe(seeded[1].uid);
    expect(seeded.map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('insets furniture slightly for walking', () => {
    const [c] = furnitureColliders([at('table', 10, 10)], catalog);
    expect(c).toMatchObject({ kind: 'box', x0: 7.55, x1: 12.45, furniture: true });
  });
});

describe('length formatting', () => {
  it('writes feet and inches', () => {
    expect(fmt(12.5)).toBe(`12' 6"`);
    expect(fmt(0.999)).toBe(`1' 0"`);
    expect(fmtShort(11.67)).toBe(`11'8"`);
    expect(inches(65.25)).toBe('65.25"');
    expect(inches(48)).toBe('48"');
  });
});
