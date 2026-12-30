import { describe, expect, it } from 'vitest';
import type { Catalog } from '../../src/model/catalog';
import { frontOf } from '../../src/model/geometry';
import { alignTo, clearances, elevated, footprint, furnitureColliders, obstacles, rehung, rotated, seedEntries, snapFlush, snapToGrid, snapToWall, swapped, wrapRot } from '../../src/model/layout';
import type { Collider } from '../../src/model/layout';
import type { Entry, Variant } from '../../src/model/types';
import { fmt, fmtShort, inches } from '../../src/model/units';

const catalog: Catalog = {
  table: { id: 'table', name: 'Table', category: 'Table', w: 60, d: 24, h: 30 },
  stool: { id: 'stool', name: 'Stool', category: 'Stool', w: 12, d: 12, h: 18 },
  tv: { id: 'tv', name: 'TV', category: 'TV', mount: 'wall', w: 48, d: 2.4, h: 28, defaultElev: 42 },
  desk: { id: 'desk', name: 'Desk', category: 'Desk', w: 59, d: 27, h: 29, heightRange: [25.6, 49.2], defaultElev: 29 },
  rug: { id: 'rug', name: 'Rug', category: 'Rug', placement: 'rug', w: 96, d: 120, h: 0.5 },
  vase: { id: 'vase', name: 'Vase', category: 'Tabletop', placement: 'surface', w: 8, d: 8, h: 12 },
  pendant: { id: 'pendant', name: 'Pendant', category: 'Pendant', placement: 'ceiling', w: 16, d: 16, h: 14, defaultElev: 72 },
  flush: { id: 'flush', name: 'Flush light', category: 'Ceiling light', placement: 'ceiling', w: 14, d: 14, h: 5 }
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

describe('obstacles by where a piece lives', () => {
  const walls: Collider[] = [
    { kind: 'seg', ax: 0, ay: 0, bx: 20, by: 0, r: 0.25 },
    { kind: 'seg', ax: 0, ay: 0, bx: 5, by: 5, r: 0.2 },
    { kind: 'box', x0: 15, y0: 5, x1: 18, y1: 8 }
  ];
  const room = [at('table', 10, 10), at('stool', 3, 3), at('tv', 10, 0.4), at('rug', 10, 10), at('vase', 10, 10), at('pendant', 10, 10), at('table', 14, 12, 0, 'table2')];
  const seen = (self: Entry) => obstacles(self, room, catalog, walls).map((b) => (b.wall ? 'wall' : b.obb ? `piece@${b.obb.cx},${b.obb.cy}` : 'fixture'));

  it('stops a floor piece at walls, fixtures and the other floor pieces', () => {
    expect(seen(room[0])).toEqual(['wall', 'wall', 'fixture', 'piece@3,3', 'piece@14,12']);
    expect(seen(room[6])).toEqual(['wall', 'wall', 'fixture', 'piece@10,10', 'piece@3,3']);
  });
  it('stops a rug at walls and fixtures but lets it lie under furniture', () => {
    expect(seen(room[3])).toEqual(['wall', 'wall', 'fixture']);
  });
  it('stops wall, tabletop and hanging pieces at walls only', () => {
    expect(seen(room[2])).toEqual(['wall', 'wall']);
    expect(seen(room[4])).toEqual(['wall', 'wall']);
    expect(seen(room[5])).toEqual(['wall', 'wall']);
  });
  it('keeps the true shape of an angled wall for every kind of piece', () => {
    for (const self of [room[0], room[3], room[4], room[5]]) {
      const angled = obstacles(self, room, catalog, walls).filter((b) => b.angled);
      expect(angled).toHaveLength(1);
      expect(angled[0].obb!.hd).toBeCloseTo(0.2);
    }
  });
  it('treats a piece whose item is missing as a floor piece', () => {
    expect(seen(at('gone', 1, 1))).toEqual(['wall', 'wall', 'fixture', 'piece@10,10', 'piece@3,3', 'piece@14,12']);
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
    expect(elevated(at('vase', 0, 0), catalog, { ceiling: 9 }, 2)).toBeNull();
  });
  it('hangs a ceiling piece at least 2 ft off the floor and 4 in below the ceiling', () => {
    const plan = { ceiling: 9 };
    expect(elevated(at('pendant', 0, 0), catalog, plan, 2)).toBe(74);
    expect(elevated({ ...at('pendant', 0, 0), elev: 200 }, catalog, plan, 2)).toBe(9 * 12 - 14 - 4);
    expect(elevated({ ...at('pendant', 0, 0), elev: 25 }, catalog, plan, -2)).toBe(24);
    expect(elevated({ ...at('pendant', 0, 0), elev: 90 }, catalog, plan, 0)).toBe(90);
    expect(elevated({ ...at('pendant', 0, 0), elev: 90 }, catalog, { ceiling: 8 }, 0)).toBe(8 * 12 - 14 - 4);
  });
  it('has no height setting for a ceiling piece that does not offer one', () => {
    expect(elevated(at('flush', 0, 0), catalog, { ceiling: 9 }, 2)).toBeNull();
  });
  it('brings any angle into -180..180 without snapping', () => {
    expect(wrapRot(0)).toBe(0);
    expect(wrapRot(37.5)).toBe(37.5);
    expect(wrapRot(-90)).toBe(-90);
    expect(wrapRot(179.5)).toBe(179.5);
    expect(wrapRot(190)).toBe(-170);
    expect(wrapRot(-190)).toBe(170);
    expect(wrapRot(360)).toBe(0);
    expect(wrapRot(397.5)).toBe(37.5);
    expect(wrapRot(725)).toBe(5);
    expect(wrapRot(-725)).toBe(-5);
    expect(wrapRot(10.1)).toBeCloseTo(10.1);
  });
  it('lands half a turn on -180, the same as a rotation step', () => {
    expect(wrapRot(180)).toBe(-180);
    expect(wrapRot(-180)).toBe(-180);
    expect(wrapRot(540)).toBe(-180);
    expect(wrapRot(180)).toBe(rotated(165, 15));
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

describe('swapping one piece for another', () => {
  const color = (id: string): Variant => ({ id, name: id, swatch: '#888888', finish: { body: 'paint:#888888' } });
  const items: Catalog = {
    sofa: { id: 'sofa', name: 'Sofa', category: 'Sofa', w: 84, d: 36, h: 33, variants: [color('oat'), color('navy')] },
    loveseat: { id: 'loveseat', name: 'Loveseat', category: 'Sofa', w: 60, d: 30, h: 33, variants: [color('navy'), color('rust')] },
    sectional: { id: 'sectional', name: 'Sectional', category: 'Sofa', w: 104, d: 64, h: 33 },
    coffee: { id: 'coffee', name: 'Coffee table', category: 'Coffee table', w: 48, d: 24, h: 17 },
    round: { id: 'round', name: 'Round coffee table', category: 'Coffee table', w: 36, d: 36, h: 16 },
    chair: { id: 'chair', name: 'Desk chair', category: 'Desk chair', w: 26, d: 26, h: 40, sizes: { S: { w: 24, d: 24, h: 38 }, L: { w: 28, d: 28, h: 42 } }, defaultSize: 'L' },
    chair2: { id: 'chair2', name: 'Other desk chair', category: 'Desk chair', w: 25, d: 25, h: 40, sizes: { S: { w: 23, d: 23, h: 38 }, M: { w: 25, d: 25, h: 40 } }, defaultSize: 'M' },
    stool: { id: 'stool', name: 'Desk stool', category: 'Desk chair', w: 16, d: 16, h: 24 },
    desk: { id: 'desk', name: 'Desk', category: 'Desk', w: 59, d: 27, h: 29, heightRange: [25, 49], defaultElev: 29 },
    desk2: { id: 'desk2', name: 'Other desk', category: 'Desk', w: 48, d: 24, h: 28, heightRange: [24, 50], defaultElev: 28 },
    tv: { id: 'tv', name: 'TV', category: 'TV', mount: 'wall', w: 57.2, d: 2.4, h: 32.8, defaultElev: 42 },
    art: { id: 'art', name: 'Print', category: 'Wall art', placement: 'wall', mount: 'wall', w: 36, d: 1.5, h: 48, defaultElev: 57 },
    shelf: { id: 'shelf', name: 'Wall shelf', category: 'Shelf', group: 'storage', placement: 'wall', mount: 'wall', w: 36, d: 8, h: 1.5 },
    drum: { id: 'drum', name: 'Drum pendant', category: 'Pendant light', placement: 'ceiling', w: 20, d: 20, h: 11, defaultElev: 84 },
    globe: { id: 'globe', name: 'Globe pendant', category: 'Pendant light', placement: 'ceiling', w: 12, d: 12, h: 15, defaultElev: 84 }
  };
  // the middle of a placed piece's back edge
  const back = (e: Entry) => {
    const [fx, fy] = frontOf(e.rot);
    const d = items[e.item].d / 12;
    return [e.x - (fx * d) / 2, e.y - (fy * d) / 2];
  };

  it('keeps the uid, starting-layout id, spot and facing of a piece that floats', () => {
    const e: Entry = { uid: 'u1', id: 'seed-1', item: 'coffee', x: 10, y: 12, rot: 30 };
    expect(swapped(e, 'round', items)).toEqual({ uid: 'u1', id: 'seed-1', item: 'round', x: 10, y: 12, rot: 30 });
  });
  it('gives no id to a piece that did not come from the starting layout', () => {
    expect(swapped(at('coffee', 10, 12), 'round', items)).not.toHaveProperty('id');
  });
  it('keeps the back edge of a piece that backs onto a wall, whatever its rotation', () => {
    for (const rot of [0, 90, -90, 180, 45, -135]) {
      const e = at('sofa', 10, 10, rot);
      for (const to of ['loveseat', 'sectional']) {
        const n = swapped(e, to, items);
        expect(n.rot).toBe(rot);
        const [bx, by] = back(n), [ax, ay] = back(e);
        expect(bx, `${to} at ${rot}`).toBeCloseTo(ax);
        expect(by, `${to} at ${rot}`).toBeCloseTo(ay);
      }
    }
  });
  it('moves the center by half the change in depth', () => {
    // backed onto the north wall: a shallower loveseat pulls back 3 in, a deep sectional comes forward 14 in
    expect(swapped(at('sofa', 10, 10), 'loveseat', items)).toMatchObject({ x: 10, y: 9.75 });
    expect(swapped(at('sofa', 10, 10), 'sectional', items).y).toBeCloseTo(10 + 14 / 12);
    // a TV on an east wall, facing west, swapped for a thinner print stays against the wall
    expect(swapped(at('tv', 26.7, 15, -90), 'art', items).x).toBeCloseTo(26.7 + 0.45 / 12);
  });
  it('keeps the center when only one of the two backs onto a wall', () => {
    expect(swapped(at('sofa', 10, 10, 90), 'coffee', items)).toMatchObject({ x: 10, y: 10, rot: 90 });
    expect(swapped(at('coffee', 10, 10, 90), 'sofa', items)).toMatchObject({ x: 10, y: 10, rot: 90 });
  });
  it('carries the color only when the new item offers the same one', () => {
    expect(swapped({ ...at('sofa', 0, 0), variant: 'navy' }, 'loveseat', items).variant).toBe('navy');
    expect(swapped({ ...at('sofa', 0, 0), variant: 'oat' }, 'loveseat', items)).not.toHaveProperty('variant');
    expect(swapped({ ...at('sofa', 0, 0), variant: 'navy' }, 'sectional', items)).not.toHaveProperty('variant');
  });
  it('starts the new item at its own default size', () => {
    expect(swapped({ ...at('chair', 0, 0), size: 'S' }, 'chair2', items).size).toBe('M');
    expect(swapped({ ...at('chair', 0, 0), size: 'S' }, 'stool', items)).not.toHaveProperty('size');
    expect(swapped(at('stool', 0, 0), 'chair', items).size).toBe('L');
  });
  it('carries a hanging height from one wall piece to another', () => {
    expect(swapped({ ...at('tv', 0, 0), elev: 50 }, 'art', items).elev).toBe(50);
    expect(swapped({ ...at('art', 0, 0), elev: 64 }, 'tv', items).elev).toBe(64);
    // a piece left at its default height takes the new piece's default
    expect(swapped(at('tv', 0, 0), 'art', items)).not.toHaveProperty('elev');
  });
  it('carries the height between two hanging lights and between two adjustable desks', () => {
    expect(swapped({ ...at('drum', 0, 0), elev: 66 }, 'globe', items).elev).toBe(66);
    expect(swapped({ ...at('desk', 0, 0), elev: 40 }, 'desk2', items).elev).toBe(40);
  });
  it('drops the height setting unless both pieces are set the same way and the new one has one', () => {
    expect(swapped({ ...at('tv', 0, 0), elev: 50 }, 'shelf', items)).not.toHaveProperty('elev');
    expect(swapped({ ...at('tv', 0, 0), elev: 50 }, 'drum', items)).not.toHaveProperty('elev');
    expect(swapped({ ...at('drum', 0, 0), elev: 66 }, 'tv', items)).not.toHaveProperty('elev');
  });
  it('returns the same entry for the same item or one that is not in the catalog', () => {
    const e = at('sofa', 10, 10);
    expect(swapped(e, 'sofa', items)).toBe(e);
    expect(swapped(e, 'nope', items)).toBe(e);
  });
});

describe('rehung', () => {
  const plan = { walls: [{ a: [10, 0], b: [10, 20], t: 0.8 }, { a: [0, 0], b: [10, 0], t: 0.6 }] } as Parameters<typeof rehung>[2];
  it('brings a piece out of a wall that turned out thicker, on the side it faces', () => {
    expect(rehung([at('tv', 10.3, 8, 90)], catalog, plan)[0].x).toBeCloseTo(10.5);
    expect(rehung([at('tv', 9.7, 8, -90)], catalog, plan)[0].x).toBeCloseTo(9.5);
    expect(rehung([at('tv', 9.95, 8, 90)], catalog, plan)[0].x).toBeCloseTo(10.5);
  });
  it('closes a gap of a few inches, and leaves pieces that are flush or hang elsewhere alone', () => {
    expect(rehung([at('tv', 9.35, 8, -90)], catalog, plan)[0].x).toBeCloseTo(9.5);
    const same = [at('tv', 10.5, 8, 90), at('tv', 4, 8, 90), at('tv', 10.5, 25, 90), at('table', 10, 8), at('gone', 10, 8)];
    expect(rehung(same, catalog, plan)).toBe(same);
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
