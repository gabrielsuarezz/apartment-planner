import { describe, expect, it } from 'vitest';
import { portofinoB1, portofinoB1Tour } from '../../src/data/plans/portofino-b1';
import { floorPoints, hiddenShare } from '../../src/model/cutaway';
import type { Pt } from '../../src/model/types';

describe('hiddenShare', () => {
  const floor: Pt[] = [[5, 2], [5, 4], [5, 6], [5, 8]];
  const wall: [Pt, Pt] = [[0, 10], [10, 10]];
  it('counts the floor a wall covers from a low camera, and less from a high one', () => {
    expect(hiddenShare(...wall, 9, { x: 5, y: 20, z: 8 }, floor)).toBe(1);
    expect(hiddenShare(...wall, 9, { x: 5, y: 20, z: 30 }, floor)).toBe(0.5);
    expect(hiddenShare(...wall, 9, { x: 5, y: 12, z: 60 }, floor)).toBe(0);
  });
  it('is nothing for a wall behind the floor, or off to one side', () => {
    expect(hiddenShare([0, 0], [10, 0], 9, { x: 5, y: 20, z: 8 }, floor)).toBe(0);
    expect(hiddenShare([20, 10], [30, 10], 9, { x: 5, y: 20, z: 8 }, floor)).toBe(0);
    expect(hiddenShare(...wall, 9, { x: 5, y: 20, z: 8 }, [])).toBe(0);
  });
});

describe('floorPoints', () => {
  it('covers every room of B1 and leaves out smaller rooms inside its box', () => {
    portofinoB1Tour.rooms.forEach((r) => expect(floorPoints(portofinoB1Tour, r).length).toBeGreaterThan(5));
    const bath = portofinoB1.rooms.find((r) => r.id === 'bath1')!;
    expect(floorPoints(portofinoB1, bath).some(([x, y]) => x < 5.6 && y < 17)).toBe(false);
  });
});
