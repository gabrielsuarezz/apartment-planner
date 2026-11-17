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

export interface Apartment {
  root: T.Group;
  ceiling: T.Group;
  doors: Door[];
  clickables: T.Object3D[];
  colliders: Collider[];
  /** ceiling light positions as [x, y] in plan feet */
  lights: [number, number][];
  /** wall height this was built at; set by the engine */
  wallH?: number;
}

export function buildApartment(plan: Plan, M: Materials, opts: { wallHeight: number }): Apartment;
export function buildSurroundings(plan: Plan, M: Materials): T.Group;
