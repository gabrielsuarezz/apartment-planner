/* Lamps at night: where the light of each floor lamp, table lamp and pendant comes from, and
   which of them get one of the few real lights the renderer can afford. The proportions follow
   the builders in engine/kit (decor.js for lamps, ceiling.js for pendants). */
import type { Catalog } from './catalog';
import { specFor } from './catalog';
import { axes } from './geometry';
import type { Entry, Spec } from './types';

export interface LampLight {
  uid: string;
  /** plan feet */
  x: number;
  y: number;
  /** feet off the floor */
  z: number;
  kind: 'lamp' | 'pendant';
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Where a lamp's light comes from, in inches: along its width from the footprint center (an arc
 * lamp's shade hangs at one end) and up from what it stands on. Null for anything not a lamp.
 */
export function lampGlow(spec: Spec): { along: number; up: number } | null {
  const H = spec.h;
  if (spec.kind === 'pendant') {
    // the bulb sits a little above the bottom of the shade
    const bottom = spec.elev ?? 84;
    return { along: 0, up: bottom + H * 0.3 };
  }
  if (spec.kind !== 'lamp') return null;
  const p = (spec.params || {}) as { style?: string };
  const style = p.style || (H > 40 ? 'floor' : 'table');
  if (style === 'arc') {
    const sr = Math.min(8, spec.d / 2);
    return { along: spec.w / 2 - sr, up: H * 0.87 - 7 * 0.55 };
  }
  // the two real lamps in engine/kit/finds: a wide saucer at the left end, and a tall glass shade
  if (style === 'lobster') return { along: -spec.w / 2 + (13.6 * spec.d) / 28, up: H * 0.77 };
  if (style === 'kvartett') return { along: 0, up: H * 0.75 };
  const shade = style === 'table' || style === 'mushroom' ? clamp(H * 0.38, 5, 14) : style === 'tripod' ? clamp(H * 0.2, 8, 14) : clamp(H * 0.17, 8, 13);
  return { along: 0, up: H - shade * 0.55 };
}

/** The light of every lamp and pendant placed, given how high each piece rests (feet). */
export function lampLights(entries: Entry[], catalog: Catalog, restsAt: (e: Entry) => number = () => 0): LampLight[] {
  const out: LampLight[] = [];
  for (const e of entries) {
    const spec = specFor(e, catalog);
    const glow = lampGlow(spec);
    if (!glow) continue;
    const { u } = axes(e.rot);
    const pendant = spec.kind === 'pendant';
    out.push({
      uid: e.uid,
      x: e.x + (u[0] * glow.along) / 12,
      y: e.y + (u[1] * glow.along) / 12,
      // a pendant's height is measured from the floor, a lamp's from what it stands on
      z: (pendant ? 0 : restsAt(e)) + glow.up / 12,
      kind: pendant ? 'pendant' : 'lamp'
    });
  }
  return out;
}

/** The `n` lamps closest to a point (the middle of the view, or the walker). */
export function nearestLamps(lights: LampLight[], x: number, y: number, n: number): LampLight[] {
  return lights
    .map((l) => ({ l, d: (l.x - x) ** 2 + (l.y - y) ** 2 }))
    .sort((a, b) => a.d - b.d || (a.l.uid < b.l.uid ? -1 : 1))
    .slice(0, n)
    .map((x) => x.l);
}
