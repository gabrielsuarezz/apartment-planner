import { describe, expect, it } from 'vitest';
import { BUILTIN_PLANS } from '../../src/data';
import { portofinoB1 } from '../../src/data/plans/portofino-b1';
import { sample1Bed } from '../../src/data/plans/sample-1bed';
import { entrySide, fixtureTops, nightLightRooms, openingSpan, photoName, planBounds, planFacts, resolveSite, roomAt, roomInterior } from '../../src/model/plan';
import type { Fixture, Wall } from '../../src/model/types';

describe('openingSpan', () => {
  const horizontal: Wall = { a: [2, 5], b: [12, 5], t: 0.5 };
  const vertical: Wall = { a: [4, 10], b: [4, 20], t: 0.5 };
  const reversed: Wall = { a: [12, 5], b: [2, 5], t: 0.5 };

  it('measures a range from the wall start on a wall along x', () => {
    expect(openingSpan(horizontal, { type: 'door', range: [5, 8] })).toEqual([3, 6]);
  });
  it('measures a range from the wall start on a wall along y', () => {
    expect(openingSpan(vertical, { type: 'door', range: [13, 15.5] })).toEqual([3, 5.5]);
  });
  it('orders the result when the wall runs toward smaller coordinates', () => {
    expect(openingSpan(reversed, { type: 'window', range: [5, 8] })).toEqual([4, 7]);
  });
  it('passes a span through untouched', () => {
    expect(openingSpan(horizontal, { type: 'door', span: [0.2, 2.35] })).toEqual([0.2, 2.35]);
  });
  it('rejects an opening with neither', () => {
    expect(() => openingSpan(horizontal, { type: 'door' })).toThrow();
  });
});

describe('plan geometry', () => {
  it('includes rooms outside the outline in the bounds (the B1 balcony)', () => {
    expect(planBounds(portofinoB1)).toEqual({ x0: 0.33, x1: 38.57, y0: 0, y1: 33.87 });
  });
  it('reports the clear interior of a room, less for outdoor rooms', () => {
    const living = portofinoB1.rooms.find((r) => r.id === 'living')!;
    const balcony = portofinoB1.rooms.find((r) => r.id === 'balcony')!;
    expect(roomInterior(living).w).toBeCloseTo(12.1 - 0.45);
    expect(roomInterior(balcony).d).toBeCloseTo(8 - 0.3);
  });
  it('finds the smallest room containing a point', () => {
    expect(roomAt(portofinoB1, 20, 15)?.id).toBe('living');
    expect(roomAt(portofinoB1, 2, 15)?.id).toBe('closet1');
    expect(roomAt(portofinoB1, 100, 100)).toBeNull();
  });
  it('summarizes beds, baths and area', () => {
    expect(planFacts(portofinoB1)).toBe('2 bed · 2 bath · 1,109 sq ft');
  });
});

describe('night lights', () => {
  it('uses the rooms a plan names', () => {
    expect(nightLightRooms(portofinoB1, 3).map((r) => r.id)).toEqual(['living', 'kitchen', 'primary']);
  });
  it('otherwise picks the living room, the kitchen, then the largest bedroom', () => {
    expect(nightLightRooms(sample1Bed, 3).map((r) => r.id)).toEqual(['living', 'kitchen', 'bedroom']);
  });
  it('never returns small or outdoor rooms by default', () => {
    const picked = nightLightRooms({ ...portofinoB1, nightLights: undefined }, 12);
    expect(picked.some((r) => r.small || r.outdoor)).toBe(false);
  });
});

describe('built-in tops', () => {
  const tops = fixtureTops(portofinoB1);
  // heights of the tops whose box contains a point
  const topsAt = (x: number, y: number) => tops.filter((t) => x >= t.x0 && x <= t.x1 && y >= t.y0 && y <= t.y1).map((t) => t.top);
  const rounded = (list: ReturnType<typeof fixtureTops>) => list.map((t) => [t.x0, t.y0, t.x1, t.y1, t.top].map((v) => Math.round(v * 1000) / 1000));

  it('gives B1 a top for each counter, the island, the dishwasher, both vanities and the washer and dryer', () => {
    expect(tops).toHaveLength(11);
    expect(tops.map((t) => t.top).sort()).toEqual([2.85, 2.85, 3, 3, 3, 3, 3, 3, 3, 3.1, 3.1]);
  });
  it('puts the kitchen tops at counter height, 36 in', () => {
    expect(topsAt(20, 24)).toEqual([3]); // island
    expect(topsAt(25, 24)).toEqual([3]); // corner counter
    expect(topsAt(25.8, 26.2)).toEqual([3]); // counter between the corner and the range
    expect(topsAt(23.8, 32.5)).toEqual([3]); // dishwasher
    expect(topsAt(21.9, 32.5)).toEqual([3]); // counter by the fridge
    expect(topsAt(13.5, 15)).toEqual([3]); // desk nook off the living room
  });
  it('puts the vanities at 34.2 in and the washer and dryer at 37.2 in', () => {
    expect(topsAt(11.3, 15.4)).toEqual([2.85]);
    expect(topsAt(28.1, 24.9)).toEqual([2.85]);
    expect(topsAt(4.75, 32.35)).toEqual([3.1]);
    expect(topsAt(7.25, 32.35)).toEqual([3.1]);
  });
  it('has no top for the upper cabinets, the microwave or the range under it', () => {
    // under the uppers along the east wall: only the counter below them
    expect(topsAt(26.2, 30)).toEqual([3]);
    // the range, with the microwave above it
    expect(topsAt(26.2, 28)).toEqual([]);
    expect(Math.max(...tops.map((t) => t.top))).toBeLessThan(4.6);
  });
  it('has no top for the fridge, the tubs, the toilets or the closets', () => {
    expect(topsAt(19.4, 32.2)).toEqual([]); // fridge
    expect(topsAt(2.7, 20.8)).toEqual([]); // hall tub
    expect(topsAt(30, 31.7)).toEqual([]); // primary tub
    expect(topsAt(36, 30.7)).toEqual([]); // closet 2
  });
  it('reads each kind of fixture the way the 3D builder draws it', () => {
    const fixtures: Fixture[] = [
      { type: 'counter', x: 0, y: 0, w: 2, d: 3 },
      { type: 'counter', x: 0, y: 5, w: 2, d: 2, h: 2.5 },
      { type: 'island', x: 5, y: 0, w: 4, d: 3, overhang: 'n' },
      { type: 'dishwasher', x: 10, y: 0, w: 2, d: 2, facing: 'n' },
      { type: 'vanity', x: 13, y: 0, w: 1.8, d: 3, wall: 'e' },
      { type: 'washer', x: 16, y: 0, facing: 's' },
      { type: 'dryer', x: 19, y: 0, facing: 's' },
      { type: 'range', x: 0, y: 10, w: 2, d: 2.5, facing: 'n' },
      { type: 'microwave', x: 0, y: 10, w: 2, d: 1.4, facing: 'n' },
      { type: 'uppers', x: 0, y: 12, w: 6, d: 1.2 },
      { type: 'fridge', x: 3, y: 10, w: 3, d: 2.6, facing: 'n' },
      { type: 'tub', x: 7, y: 10, w: 2.5, d: 5 },
      { type: 'toilet', x: 10, y: 10, facing: 'w' },
      { type: 'shelves', x: 12, y: 10, w: 2, d: 4 },
      { type: 'closet', x: 15, y: 10, w: 4, d: 4, rods: ['n'] },
      { type: 'waterheater', x: 20, y: 10 }
    ];
    expect(rounded(fixtureTops({ ...portofinoB1, fixtures }))).toEqual([
      [0, 0, 2, 3, 3],
      [0, 5, 2, 7, 2.5],
      [5, 0, 9, 3, 3],
      [10, 0, 12, 2, 3],
      [13, 0, 14.8, 3, 2.85],
      [16, 0, 18.3, 2.3, 3.1],
      [19, 0, 21.3, 2.3, 3.1]
    ]);
    expect(fixtureTops({ ...portofinoB1, fixtures: [] })).toEqual([]);
  });
});

describe('site', () => {
  it('finds the side the front door is on', () => {
    expect(entrySide(portofinoB1)).toBe('s');
    expect(entrySide(sample1Bed)).toBe('s');
    expect(entrySide({ ...sample1Bed, walls: sample1Bed.walls.map((w) => ({ ...w, openings: undefined })) })).toBe('s');
  });
  it('keeps hand-placed surroundings exactly', () => {
    const site = resolveSite(portofinoB1);
    expect(site.palms).toBe(portofinoB1.site!.palms);
    expect(site.ground).toEqual([20, 17]);
  });
  it('generates the same surroundings every time for a plan without them', () => {
    const a = resolveSite(sample1Bed), b = resolveSite(sample1Bed);
    expect(a).toEqual(b);
    expect(a.palms).toHaveLength(10);
    expect(a.walkway).toBe('s');
  });
  it('keeps generated palms and buildings clear of the home', () => {
    const site = resolveSite(sample1Bed);
    const outside = (x: number, y: number, margin: number) => x < -margin || x > 30 + margin || y < -margin || y > 24 + margin;
    site.palms.forEach(([x, y]) => expect(outside(x, y, 10)).toBe(true));
    site.buildings.forEach(([x, y]) => expect(outside(x, y, 20)).toBe(true));
  });
});

describe('every built-in plan', () => {
  it.each(BUILTIN_PLANS.map((p) => [p.id, p] as const))('%s is well formed', (_id, plan) => {
    expect(plan.ceiling).toBeGreaterThan(6);
    expect(plan.outline.length).toBeGreaterThanOrEqual(3);
    for (const wall of plan.walls) {
      const len = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
      expect(len).toBeGreaterThan(0.5);
      for (const o of wall.openings || []) {
        const [s0, s1] = openingSpan(wall, o);
        expect(s0).toBeGreaterThanOrEqual(0);
        expect(s1).toBeLessThanOrEqual(len + 1e-6);
        expect(s1 - s0).toBeGreaterThan(1);
      }
    }
    const ids = plan.rooms.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const room of plan.rooms) {
      expect(room.rect[2]).toBeGreaterThan(room.rect[0]);
      expect(room.rect[3]).toBeGreaterThan(room.rect[1]);
    }
    expect(roomAt(plan, plan.spawn.x, plan.spawn.y)).not.toBeNull();
  });
});

describe('photoName', () => {
  it('names a photo after the plan, the layout and the day', () => {
    expect(photoName(portofinoB1, 'Main', new Date(2026, 10, 18, 23, 30))).toBe('portofino-place-b1-main-2026-11-18.png');
    expect(photoName({ name: 'One-bed' }, 'Rug & lamps!', new Date(2026, 0, 5))).toBe('one-bed-rug-lamps-2026-01-05.png');
  });
});
