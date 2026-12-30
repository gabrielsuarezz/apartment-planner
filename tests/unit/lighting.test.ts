import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import '../../src/engine/lamps';
import type { Catalog } from '../../src/model/catalog';
import { lampGlow, lampLights, nearestLamps } from '../../src/model/lighting';
import type { Entry, Spec } from '../../src/model/types';

const catalog: Catalog = {
  floor: { id: 'floor', name: 'Floor lamp', category: 'Floor lamp', kind: 'lamp', w: 15, d: 15, h: 62, params: { style: 'floor' } },
  arc: { id: 'arc', name: 'Arc lamp', category: 'Floor lamp', kind: 'lamp', w: 60, d: 14, h: 78, params: { style: 'arc' } },
  table: { id: 'table', name: 'Table lamp', category: 'Table lamp', kind: 'lamp', placement: 'surface', w: 13, d: 13, h: 24, params: { style: 'table' } },
  pendant: { id: 'pendant', name: 'Pendant', category: 'Pendant light', kind: 'pendant', placement: 'ceiling', w: 16, d: 16, h: 12, defaultElev: 66 },
  sofa: { id: 'sofa', name: 'Sofa', category: 'Sofa', kind: 'sofa', w: 84, d: 36, h: 32 }
};
const at = (uid: string, item: string, x: number, y: number, rot = 0): Entry => ({ uid, item, x, y, rot });

describe('lampGlow', () => {
  it('puts the light inside the shade near the top of a lamp', () => {
    // floor lamp shade: 62 * 0.17 = 10.5 in tall, light a little below its middle
    expect(lampGlow(catalog.floor as Spec)!.up).toBeCloseTo(62 - 10.54 * 0.55, 1);
    expect(lampGlow(catalog.table as Spec)!.up).toBeCloseTo(24 - 9.12 * 0.55, 1);
    expect(lampGlow(catalog.floor as Spec)!.along).toBe(0);
  });
  it('hangs an arc lamp light over the far end, and a pendant just above the bottom of its shade', () => {
    expect(lampGlow(catalog.arc as Spec)).toEqual({ along: 30 - 7, up: 78 * 0.87 - 3.85 });
    expect(lampGlow({ ...catalog.pendant, elev: 66 } as Spec)!.up).toBeCloseTo(66 + 3.6, 6);
  });
  it('ignores anything that is not a lamp', () => {
    expect(lampGlow(catalog.sofa as Spec)).toBeNull();
  });
});

describe('lampLights', () => {
  it('places each light in the plan, turned with the lamp and raised by what it stands on', () => {
    const lights = lampLights(
      [at('s', 'sofa', 5, 5), at('a', 'arc', 10, 10, 90), at('t', 'table', 3, 3), at('p', 'pendant', 6, 6)],
      catalog,
      (e) => (e.uid === 't' ? 2.5 : 0)
    );
    expect(lights.map((l) => l.uid)).toEqual(['a', 't', 'p']);
    // turned a quarter, the arc's width runs south to north: its shade end is to the north
    const arc = lights[0];
    expect(arc.x).toBeCloseTo(10, 6);
    expect(arc.y).toBeCloseTo(10 - 23 / 12, 6);
    expect(lights[1].z).toBeCloseTo(2.5 + (24 - 9.12 * 0.55) / 12, 2);
    expect(lights[2]).toMatchObject({ kind: 'pendant' });
    expect(lights[2].z).toBeCloseTo((66 + 3.6) / 12, 6);
  });
});

describe('nearestLamps', () => {
  it('keeps the closest few to a point', () => {
    const lights = [1, 9, 4, 6].map((x) => ({ uid: `l${x}`, x, y: 0, z: 5, kind: 'lamp' as const }));
    expect(nearestLamps(lights, 5, 0, 2).map((l) => l.uid).sort()).toEqual(['l4', 'l6']);
    expect(nearestLamps(lights, 0, 0, 9)).toHaveLength(4);
  });
});

describe('soft lights', () => {
  it('still finds the three.js falloff it replaces, so an upgrade cannot quietly undo it', () => {
    expect(ShaderChunk.lights_pars_begin).toContain('lightDistance * lightDistance');
    expect(ShaderChunk.lights_pars_begin).not.toContain('max( pow( lightDistance, decayExponent ), 0.01 )');
  });
});
