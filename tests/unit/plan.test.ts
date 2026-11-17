import { describe, expect, it } from 'vitest';
import { BUILTIN_PLANS } from '../../src/data';
import { portofinoB1 } from '../../src/data/plans/portofino-b1';
import { sample1Bed } from '../../src/data/plans/sample-1bed';
import { entrySide, nightLightRooms, openingSpan, planBounds, planFacts, resolveSite, roomAt, roomInterior } from '../../src/model/plan';
import type { Wall } from '../../src/model/types';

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
