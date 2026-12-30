/* Types for builder.js */
import type * as T from 'three';
import type { Collider } from '../model/layout';
import type { Plan } from '../model/types';
import type { Materials } from './materials';

export interface Door {
  key: string;
  kind: 'door' | 'slider';
  label: string;
  open: boolean;
  /** 0 = closed, 1 = fully open; eased each frame toward `open` */
  t: number;
  collider: Extract<Collider, { kind: 'seg' }>;
  apply(v: number): void;
}

/** One wall, built at full height and cut low. Only one of the two groups is visible. */
export interface WallPart {
  full: T.Group;
  cut: T.Group;
  /** fixtures hung high on this wall (upper cabinets, a mirror); shown only while it stands at full height */
  hung: T.Group;
  /** ends and midpoint in plan feet */
  a: [number, number];
  b: [number, number];
  mid: [number, number];
  /** unit normal in plan coordinates */
  n: [number, number];
  ext: boolean;
  /** +1 when `n` points outdoors, -1 when it points indoors, 0 when the wall has no outward side */
  out: 1 | -1 | 0;
  /** shown at full height */
  up: boolean;
}

export interface Apartment {
  root: T.Group;
  ceiling: T.Group;
  /** built-in counters, appliances and bath fixtures */
  fixtures: T.Group;
  doors: Door[];
  clickables: T.Object3D[];
  colliders: Collider[];
  /** ceiling light positions as [x, y, height] in plan feet */
  lights: [number, number, number][];
  walls: WallPart[];
  /**
   * Shows each wall at full height or cut low, as `up(wall)` decides, with what hangs on it
   * following its wall unless `hung` is false. True if anything changed. With `glide` the walls
   * rise and sink over the next stepWalls calls instead of at once.
   */
  setWalls(up: (w: WallPart) => boolean, hung?: boolean, glide?: boolean): boolean;
  /** Moves rising and sinking walls along by dt seconds; true while any is still moving. */
  stepWalls(dt: number): boolean;
}

export function buildApartment(plan: Plan, M: Materials, opts?: { cutHeight?: number }): Apartment;
export function buildSurroundings(plan: Plan, M: Materials): T.Group;
