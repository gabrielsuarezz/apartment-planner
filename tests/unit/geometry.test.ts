import { describe, expect, it } from 'vitest';
import { axes, boundsOf, closestOnSegment, containsPoint, corners, frontOf, insidePolygon, overlaps, rotateAbout, rotFacing, segmentObb } from '../../src/model/geometry';
import type { Obb } from '../../src/model/geometry';

const box = (cx: number, cy: number, hw: number, hd: number, rot = 0): Obb => ({ cx, cy, hw, hd, rot });
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

describe('directions', () => {
  it('follows the layout convention: 0 backs onto north, -90 backs onto east', () => {
    close(frontOf(0), [0, 1]);     // front faces south
    close(frontOf(-90), [-1, 0]);  // front faces west, back to the east wall
    close(frontOf(90), [1, 0]);
    close(frontOf(180), [0, -1]);
    close(axes(0).u, [1, 0]);
  });
  it('finds the rotation that faces a direction', () => {
    expect(rotFacing(0, 1)).toBeCloseTo(0);
    expect(rotFacing(-1, 0)).toBeCloseTo(-90);
    expect(rotFacing(1, 0)).toBeCloseTo(90);
    expect(Math.abs(rotFacing(0, -1))).toBeCloseTo(180);
    for (const r of [-135, -30, 15, 60, 120]) expect(rotFacing(...frontOf(r))).toBeCloseTo(r);
  });
});

describe('rotated boxes', () => {
  it('has the expected corners and bounds', () => {
    const b = boundsOf(box(10, 10, 2.5, 1, 90));
    close([b.x0, b.x1, b.y0, b.y1], [9, 11, 7.5, 12.5]);
    expect(corners(box(0, 0, 1, 1, 45)).map((p) => Math.hypot(p[0], p[1]))).toEqual(expect.arrayContaining([expect.closeTo(Math.SQRT2, 6)]));
  });
  it('detects overlap, and treats touching as clear', () => {
    expect(overlaps(box(0, 0, 1, 1), box(1.5, 0, 1, 1))).toBe(true);
    expect(overlaps(box(0, 0, 1, 1), box(2, 0, 1, 1))).toBe(false);
    expect(overlaps(box(0, 0, 1, 1), box(2.01, 0, 1, 1))).toBe(false);
    expect(overlaps(box(0, 0, 1, 1), box(1.97, 0, 1, 1))).toBe(true);
  });
  it('separates boxes whose bounding boxes overlap but shapes do not', () => {
    const diamond = box(0, 0, 2, 2, 45);
    expect(overlaps(diamond, box(2.4, 2.4, 0.5, 0.5))).toBe(false);
    expect(overlaps(diamond, box(1.2, 1.2, 0.5, 0.5))).toBe(true);
  });
  it('knows which points it contains', () => {
    const b = box(5, 5, 2, 0.5, 90);
    expect(containsPoint(b, 5, 6.8)).toBe(true);
    expect(containsPoint(b, 6.8, 5)).toBe(false);
  });
  it('wraps a wall segment in a thin box along it', () => {
    const w = segmentObb(0, 0, 6, 6, 0.2);
    expect(w.hw).toBeCloseTo(Math.hypot(6, 6) / 2 + 0.2);
    expect(containsPoint(w, 3, 3)).toBe(true);
    expect(containsPoint(w, 3.1, 2.9)).toBe(true);
    expect(containsPoint(w, 4, 2)).toBe(false);
    const h = segmentObb(2, 5, 12, 5, 0.25);
    close([boundsOf(h).x0, boundsOf(h).x1, boundsOf(h).y0, boundsOf(h).y1], [1.75, 12.25, 4.75, 5.25]);
  });
});

describe('helpers', () => {
  it('finds the closest point on a segment', () => {
    expect(closestOnSegment(5, 3, 0, 0, 10, 0)).toMatchObject({ x: 5, y: 0, t: 0.5, dist: 3 });
    expect(closestOnSegment(-4, 3, 0, 0, 10, 0)).toMatchObject({ x: 0, y: 0, t: 0, dist: 5 });
  });
  it('tests points against a polygon', () => {
    const l = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]] as [number, number][];
    expect(insidePolygon(l, 2, 8)).toBe(true);
    expect(insidePolygon(l, 8, 8)).toBe(false);
  });
  it('turns a point about a center the way a piece turns', () => {
    // a piece's front point (south of center at rot 0) swings west when the piece turns to -90
    close(rotateAbout(5, 6, 5, 5, -90), [4, 5]);
    close(rotateAbout(5, 6, 5, 5, 90), [6, 5]);
    close(rotateAbout(5, 6, 5, 5, 180), [5, 4]);
  });
});
