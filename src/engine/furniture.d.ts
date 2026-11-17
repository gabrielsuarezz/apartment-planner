/* Types for furniture.js */
import type * as T from 'three';
import type { Spec } from '../model/types';

export const FURNITURE: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: Record<string, (spec: any) => T.Group>;
  /** Builds a piece at true size: the model works in inches and the result is scaled to plan feet. */
  build(spec: Spec): T.Group;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const helpers: Record<string, any>;
