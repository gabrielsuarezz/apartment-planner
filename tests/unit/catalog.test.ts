import { describe, expect, it } from 'vitest';
import { BUILTIN_ITEMS, BUILTIN_PLANS, STARTING_LAYOUTS } from '../../src/data';
import { buildKey, displayName, groupOf, isMounted, priceOf, sizeLabel, specFor } from '../../src/model/catalog';
import type { Catalog } from '../../src/model/catalog';
import type { Entry } from '../../src/model/types';

const catalog: Catalog = Object.fromEntries(BUILTIN_ITEMS.map((i) => [i.id, i]));
const entry = (item: string, extra: Partial<Entry> = {}): Entry => ({ uid: 'u', item, x: 0, y: 0, rot: 0, ...extra });

describe('specFor', () => {
  it('returns a plain item unchanged', () => {
    expect(specFor(entry('cb2-drommen-queen'), catalog)).toBe(catalog['cb2-drommen-queen']);
  });
  it('applies the chosen size option', () => {
    const s = specFor(entry('tv-4k-led', { size: 75 }), catalog);
    expect([s.w, s.h, s.d, s.size]).toEqual([66.0, 37.9, 2.4, 75]);
  });
  it('falls back to the default size for an unknown one', () => {
    expect(specFor(entry('tv-4k-led', { size: 99 }), catalog).size).toBe(65);
    expect(specFor(entry('secretlab-titan-evo'), catalog).size).toBe('Regular');
  });
  it('carries extra numbers from the size option to the model', () => {
    const s = specFor(entry('secretlab-titan-evo', { size: 'XL' }), catalog) as unknown as Record<string, number>;
    expect(s.seatH).toBe(19.8);
  });
  it('uses the mounting height, defaulting to the item value', () => {
    expect(specFor(entry('tv-4k-led'), catalog).elev).toBe(42);
    expect(specFor(entry('tv-4k-led', { elev: 50 }), catalog).elev).toBe(50);
  });
  it('makes an adjustable desk as tall as its height setting', () => {
    const s = specFor(entry('secretlab-magnus-pro', { elev: 44 }), catalog);
    expect(s.h).toBe(44);
    expect(specFor(entry('tv-4k-led', { elev: 50 }), catalog).h).toBe(32.8);
  });
  it('gives a placeholder for an item that is not in the catalog', () => {
    const s = specFor(entry('gone'), catalog);
    expect(s.name).toBe('Missing piece');
    expect(s.w).toBeGreaterThan(0);
  });
});

describe('labels', () => {
  it('names sized pieces', () => {
    expect(displayName(specFor(entry('tv-4k-led', { size: 55 }), catalog))).toBe('55-inch TV');
    expect(displayName(specFor(entry('secretlab-titan-evo', { size: 'Small' }), catalog))).toBe('TITAN Evo · Small');
    expect(displayName(specFor(entry('cb2-drommen-queen'), catalog))).toBe('Drommen Queen Bed');
  });
  it('labels a size by its label or its inches', () => {
    expect(sizeLabel(catalog['tv-4k-led'], 65)).toBe('65"');
    expect(sizeLabel(catalog['secretlab-titan-evo'], 'XL')).toBe('XL');
  });
  it('groups items for the tray tabs', () => {
    expect(groupOf(catalog['cb2-drommen-queen'])).toBe('beds');
    expect(groupOf(catalog['secretlab-titan-evo'])).toBe('seating');
    expect(groupOf({ ...catalog['tv-4k-led'], category: 'Mystery' })).toBe('other');
  });
  it('pulls the first dollar figure out of the price text', () => {
    expect(priceOf(catalog['cb2-drommen-queen'])).toBe('$899');
    expect(priceOf(catalog['ikea-stockholm-oval-walnut'])).toBe('$449.99');
    expect(priceOf(catalog['tv-4k-led'])).toBe('');
  });
  it('knows which pieces hang on a wall', () => {
    expect(isMounted(catalog['tv-4k-led'])).toBe(true);
    expect(isMounted(catalog['cb2-drommen-queen'])).toBe(false);
  });
  it('changes the build key only when the model would change', () => {
    const a = entry('tv-4k-led', { size: 65, elev: 42 });
    expect(buildKey(a)).toBe(buildKey({ ...a, x: 9, y: 9, rot: 90 }));
    expect(buildKey(a)).not.toBe(buildKey({ ...a, size: 75 }));
    expect(buildKey(a)).not.toBe(buildKey({ ...a, elev: 44 }));
  });
});

describe('built-in data', () => {
  it('has unique item ids and positive sizes', () => {
    expect(new Set(BUILTIN_ITEMS.map((i) => i.id)).size).toBe(BUILTIN_ITEMS.length);
    for (const i of BUILTIN_ITEMS) {
      expect(i.w).toBeGreaterThan(0);
      expect(i.d).toBeGreaterThan(0);
      expect(i.h).toBeGreaterThan(0);
      if (i.sizes) expect(i.sizes[String(i.defaultSize)]).toBeDefined();
    }
  });
  it('only places known items, inside their plan, in starting layouts', () => {
    for (const [planId, seeds] of Object.entries(STARTING_LAYOUTS)) {
      const plan = BUILTIN_PLANS.find((p) => p.id === planId)!;
      expect(plan).toBeDefined();
      expect(new Set(seeds.map((s) => s.id)).size).toBe(seeds.length);
      const xs = plan.outline.map((p) => p[0]), ys = plan.outline.map((p) => p[1]);
      for (const s of seeds) {
        expect(catalog[s.item]).toBeDefined();
        expect(s.x).toBeGreaterThan(Math.min(...xs));
        expect(s.x).toBeLessThan(Math.max(...xs));
        expect(s.y).toBeGreaterThan(Math.min(...ys));
        expect(s.y).toBeLessThan(Math.max(...ys));
      }
    }
  });
});
