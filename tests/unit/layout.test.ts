import { describe, expect, it } from 'vitest';
import type { Catalog } from '../../src/model/catalog';
import { clearances, elevated, footprint, furnitureColliders, obstacles, rotated, seedEntries, snapFlush, snapToGrid } from '../../src/model/layout';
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

  it('turns straight walls into boxes, keeps fixtures, and skips angled walls', () => {
    const list = obstacles(entries[0], [entries[0]], catalog, walls);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ x0: -0.25, x1: 20.25, y0: -0.25, y1: 0.25, wall: true });
    expect(list[1]).toMatchObject({ x0: 15, y0: 5 });
  });
  it('lets floor pieces bump into each other but not into wall-mounted ones', () => {
    const list = obstacles(entries[0], entries, catalog, []);
    expect(list).toHaveLength(1);
    expect(list[0].x0).toBeCloseTo(2.5);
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
