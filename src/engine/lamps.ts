/* Lamps at night: a fixed pool of point lights handed to the lamps and pendants nearest the
   view. The pool's size only changes when night starts or ends (or quality changes), because
   three.js recompiles every lit material whenever the number of visible lights changes; a
   light with nothing to light stays on at zero strength instead. No shadows, to stay cheap. */
import * as T from 'three';
import type { LampLight } from '../model/lighting';

/** Warm white, about 2700 K. */
const WARM = 0xffc58a;

export const LAMP_TUNE = {
  /** strength of a table or floor lamp, and of a pendant */
  lamp: 9,
  pendant: 12,
  /** feet beyond which a lamp lights nothing */
  reach: 15
};

/* three.js treats a light as a single point, so a wall close to one blows out to a pinkish-white
   patch. Here lights act as if they had some size: about a foot for lamps (falloff 2), two feet
   for the ceiling fixtures (falloff 1). Across the room nothing much changes; up close it is a
   soft glow. This edits the shared shader text, so it has to run before anything is drawn. */
const FALLOFF = 'max( pow( lightDistance, decayExponent ), 0.01 )';
const SOFT = 'pow( lightDistance * lightDistance + ( decayExponent > 1.5 ? 1.0 : 4.0 ), decayExponent * 0.5 )';
T.ShaderChunk.lights_pars_begin = T.ShaderChunk.lights_pars_begin.replace(FALLOFF, SOFT);

export function createLampPool(scene: T.Scene, max = 6) {
  const lights = Array.from({ length: max }, () => {
    // inverse-square falloff: a lamp lights its corner, not the whole room
    const l = new T.PointLight(WARM, 0, LAMP_TUNE.reach, 2);
    l.visible = false;
    l.castShadow = false;
    scene.add(l);
    return l;
  });
  let live = 0;
  let given: LampLight[] = [];

  function apply(): void {
    lights.forEach((l, i) => {
      const s = i < live ? given[i] : undefined;
      if (s) {
        l.position.set(s.x, s.z, s.y);
        l.intensity = s.kind === 'pendant' ? LAMP_TUNE.pendant : LAMP_TUNE.lamp;
        l.distance = LAMP_TUNE.reach;
      } else l.intensity = 0;
    });
  }

  return {
    lights,
    /** How many lights are switched on: 0 by day, the pool size at night. */
    setLive(n: number): boolean {
      const next = Math.max(0, Math.min(max, n));
      if (next === live) return false;
      live = next;
      lights.forEach((l, i) => (l.visible = i < live));
      apply();
      return true;
    },
    get live(): number {
      return live;
    },
    /** Hands the lights to these lamps, nearest first; the rest of the pool goes dark. */
    assign(list: LampLight[]): void {
      given = list.slice(0, max);
      apply();
    },
    /** The lamps that have a light right now. */
    lit: (): LampLight[] => given.slice(0, live),
    dispose(): void {
      lights.forEach((l) => scene.remove(l));
    }
  };
}
