/* Types for visuals.js */
import type * as T from 'three';
import type { Bounds, Light, Mode, Plan } from '../model/types';
import type { Apartment } from './builder';
import type { Materials } from './materials';

export interface VisualsOptions {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  plan: Plan;
  B: Bounds;
  sun: T.DirectionalLight;
  hemi: T.HemisphereLight;
  fill: T.DirectionalLight;
  pointLights: T.PointLight[];
  M: Materials;
  light: Light;
  hq: boolean;
  invalidate(): void;
  cameras: { persp: T.PerspectiveCamera; walkCam: T.PerspectiveCamera; ortho: T.OrthographicCamera };
  getApt(): Apartment | null;
  getMode(): Mode;
}

export interface Visuals {
  init(w: number, h: number, ratio: number): void;
  setSize(w: number, h: number, ratio: number): void;
  onMode(m: Mode): void;
  onRebuild(): void;
  render(cam: T.Camera, dt: number, now: number): void;
  setPlan(plan: Plan, B: Bounds): void;
  applyPreset(name: Light): void;
  setQuality(v: boolean): void;
  readonly preset: Light;
  /** Conversion factors and caps, exposed for tuning. */
  tune: Record<string, number>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  presets: Record<Light, Record<string, any>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly passes: Record<string, any>;
}

export function initVisuals(o: VisualsOptions): Visuals;
