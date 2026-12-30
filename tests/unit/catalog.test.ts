import { describe, expect, it } from 'vitest';
import { BUILTIN_ITEMS, BUILTIN_PLANS, STARTING_LAYOUTS } from '../../src/data';
import { KIT } from '../../src/engine/kit/index.js';
import { applyOverride, buildKey, displayName, groupOf, isMounted, keepsBack, mergeCatalog, missingItem, ownItemId, placementOf, priceNumber, priceOf, searchText, sizeLabel, sizeTrust, specFor, standsOnFloor, swapOptions, topOf } from '../../src/model/catalog';
import type { Catalog } from '../../src/model/catalog';
import type { CatalogItem, Entry } from '../../src/model/types';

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
    const key = (e: Entry, c: Catalog = catalog) => buildKey(specFor(e, c));
    const a = entry('tv-4k-led', { size: 65, elev: 42 });
    expect(key(a)).toBe(key({ ...a, x: 9, y: 9, rot: 90 }));
    expect(key(a)).not.toBe(key({ ...a, size: 75 }));
    expect(key(a)).not.toBe(key({ ...a, elev: 44 }));
    const sofa = entry('basic-sofa-3');
    expect(key(sofa)).not.toBe(key({ ...sofa, variant: 'navy' }));
    const resized = mergeCatalog(BUILTIN_ITEMS, [], { 'basic-sofa-3': { w: 90, rev: 1 } });
    expect(key(sofa)).not.toBe(key(sofa, resized));
  });
});

describe('variants, placement and edits', () => {
  it('uses the first color variant unless another is chosen', () => {
    expect(specFor(entry('basic-sofa-3'), catalog).variant).toBe('oatmeal');
    const navy = specFor(entry('basic-sofa-3', { variant: 'navy' }), catalog);
    expect(navy.variant).toBe('navy');
    expect(navy.finish).toMatchObject({ body: 'fabric:#2c3e57:linen', legs: 'wood:walnut' });
    expect(specFor(entry('basic-sofa-3', { variant: 'nope' }), catalog).variant).toBe('oatmeal');
  });
  it('knows where each kind of piece lives', () => {
    expect(placementOf(catalog['basic-rug-5x8'])).toBe('rug');
    expect(placementOf(catalog['basic-art-large'])).toBe('wall');
    expect(placementOf(catalog['tv-4k-led'])).toBe('wall');
    expect(placementOf(catalog['basic-sofa-3'])).toBe('floor');
    expect(standsOnFloor(catalog['basic-rug-5x8'])).toBe(false);
  });
  it('tags how far a size can be trusted', () => {
    expect(sizeTrust(catalog['cb2-drommen-queen'])).toBe('published');
    expect(sizeTrust(catalog['offerup-curved-boucle-sofa'])).toBe('estimated');
    expect(sizeTrust(catalog['basic-sofa-3'])).toBe('typical');
    expect(sizeTrust(applyOverride(catalog['offerup-curved-boucle-sofa'], { w: 92 }))).toBe('edited');
  });
  it('applies a size edit and remembers the shipped size', () => {
    const edited = applyOverride(catalog['offerup-curved-boucle-sofa'], { w: 92, d: 38, h: 30, rev: 2 });
    expect([edited.w, edited.d, edited.h]).toEqual([92, 38, 30]);
    expect(edited.original).toEqual({ w: 96, d: 38, h: 30 });
    expect(edited.rev).toBe(2);
    expect(applyOverride(catalog['cb2-drommen-queen'], { w: 65.25 }).original).toBeUndefined();
    expect(applyOverride(catalog['tv-4k-led'], { w: 10 }).w).toBe(57.2);
  });
  it('merges shipped pieces, your own, and your edits', () => {
    const own = [{ id: 'own-shelf', name: 'Shelf', category: 'Storage', w: 30, d: 10, h: 60 }];
    const merged = mergeCatalog(BUILTIN_ITEMS, own, { 'own-shelf': { status: 'bought' } });
    expect(merged['own-shelf']).toMatchObject({ custom: true, status: 'bought' });
    expect(Object.keys(merged)).toHaveLength(BUILTIN_ITEMS.length + 1);
  });
  it('makes a readable id for a new piece and avoids collisions', () => {
    expect(ownItemId('West Elm Harmony Sofa (82")', () => false)).toBe('own-west-elm-harmony-sofa-82');
    const taken = new Set(['own-lamp', 'own-lamp-2']);
    expect(ownItemId('Lamp', (id) => taken.has(id))).toBe('own-lamp-3');
    expect(ownItemId('???', () => false)).toBe('own-piece');
  });
  it('reads a price as a number', () => {
    expect(priceNumber(catalog['ikea-stockholm-oval-walnut'])).toBe(449.99);
    expect(priceNumber(catalog['tv-4k-led'])).toBeNull();
  });
});

describe('tops and backs', () => {
  const item = (extra: Partial<CatalogItem>): CatalogItem => ({ id: 'x', name: 'Thing', category: 'Thing', w: 30, d: 20, h: 25, ...extra });

  it('gives tables, desks, storage and ottomans a top at their full height', () => {
    expect(topOf(catalog['basic-dining-4'])).toBe(30);
    expect(topOf(catalog['basic-coffee-rect'])).toBe(17);
    // grouped as a table by its category alone
    expect(topOf(catalog['ikea-stockholm-oval-walnut'])).toBe(15.75);
    expect(topOf(catalog['secretlab-magnus-pro'])).toBe(29);
    expect(topOf(catalog['basic-nightstand'])).toBe(24);
    expect(topOf(catalog['basic-bookcase'])).toBe(72);
    expect(topOf(catalog['basic-ottoman'])).toBe(17);
    expect(topOf(catalog['basic-pouf'])).toBe(16);
  });
  it('gives no top to seats, beds, lamps, plants, rugs, wall pieces or tabletop things', () => {
    const none = ['basic-sofa-3', 'offerup-curved-boucle-sofa', 'basic-dining-chair', 'basic-bench', 'secretlab-titan-evo', 'cb2-drommen-queen',
      'basic-floor-lamp', 'basic-plant-fiddle', 'basic-mirror-floor', 'basic-rug-5x8', 'tv-4k-led', 'basic-art-large', 'basic-vase-flowers', 'basic-table-lamp'];
    for (const id of none) expect(topOf(catalog[id]), id).toBeNull();
  });
  it('only gives a top to pieces standing on the floor', () => {
    expect(topOf(item({ group: 'tables' }))).toBe(25);
    expect(topOf(item({ group: 'tables', placement: 'surface' }))).toBeNull();
    expect(topOf(item({ group: 'storage', placement: 'wall', mount: 'wall' }))).toBeNull();
    expect(topOf(item({ group: 'storage', mount: 'wall' }))).toBeNull();
    expect(topOf(item({ kind: 'ottoman', placement: 'rug' }))).toBeNull();
    expect(topOf(item({ group: 'tables', placement: 'ceiling' }))).toBeNull();
  });
  it('raises an adjustable desk top with its height setting', () => {
    expect(topOf(specFor(entry('secretlab-magnus-pro', { elev: 40 }), catalog))).toBe(40);
  });
  it('keeps the back of sofas, beds, storage, desks, consoles and wall pieces to the wall', () => {
    const backed = ['offerup-curved-boucle-sofa', 'basic-sectional-left', 'basic-armchair', 'offerup-stacked-swivel-chair', 'cb2-drommen-queen',
      'basic-bed-twin', 'basic-dresser-6', 'basic-nightstand', 'basic-bookcase', 'basic-media-console', 'secretlab-magnus-pro', 'basic-desk-48',
      'basic-console', 'tv-4k-led', 'basic-art-large', 'basic-mirror-round', 'basic-curtains'];
    for (const id of backed) expect(keepsBack(catalog[id]), id).toBe(true);
    // a TV on a stand is grouped by its category
    expect(keepsBack(item({ category: 'TV' }))).toBe(true);
  });
  it('lets tables, chairs, stools, lamps, plants, rugs and tabletop things keep their center', () => {
    const centered = ['ikea-stockholm-oval-walnut', 'basic-coffee-round', 'basic-dining-4', 'basic-side-table', 'basic-dining-chair', 'basic-counter-stool',
      'basic-desk-chair', 'secretlab-titan-evo', 'basic-ottoman', 'basic-bench', 'basic-floor-lamp', 'basic-plant-fiddle', 'basic-mirror-floor',
      'basic-person', 'basic-rug-8x10', 'basic-vase-flowers', 'basic-table-lamp'];
    for (const id of centered) expect(keepsBack(catalog[id]), id).toBe(false);
  });
  it('only keeps the back of a piece that stands on the floor or hangs on a wall', () => {
    expect(keepsBack(item({ group: 'storage', placement: 'surface' }))).toBe(false);
    expect(keepsBack(item({ category: 'Sofa', placement: 'rug' }))).toBe(false);
    expect(keepsBack(item({ group: 'beds', placement: 'ceiling' }))).toBe(false);
    // `mount: 'wall'` alone makes a wall piece
    expect(keepsBack(item({ group: 'lighting', mount: 'wall' }))).toBe(true);
  });
});

describe('swap options', () => {
  const ids = (s: CatalogItem, c: Catalog = catalog) => swapOptions(s, c).map((x) => x.id);
  const sofas = ['offerup-curved-boucle-sofa', 'listing-green-boucle-sectional', 'listing-allmodern-mayme-blue', 'listing-brown-sleeper-sectional', 'listing-kevin-charles-grey',
    'listing-rtg-east-side-orange', 'listing-rtg-east-side-chaise-teal', 'listing-rtg-east-side-chaise-blue', 'listing-mercury-row-orlowski-blue',
    'listing-article-ceni-sofa', 'listing-west-elm-crosby-grey', 'listing-grey-l-shape',
    'listing-ikea-sage-sofa', 'listing-mcm-gray-sofa', 'listing-mcm-burnt-orange-sofa', 'listing-blue-chaise-sectional',
    'basic-sofa-3', 'basic-sofa-apartment', 'basic-loveseat', 'basic-sectional-right', 'basic-sectional-left',
    'mcm-sofa-tufted', 'mcm-sofa-danish', 'mcm-loveseat', 'mcm-daybed'];

  it('offers the same kind of piece, itself included, real pieces first', () => {
    expect(ids(catalog['basic-loveseat'])).toEqual(sofas);
    expect(ids(catalog['offerup-curved-boucle-sofa'])).toEqual(sofas);
    expect(ids(catalog['basic-coffee-round'])).toEqual(['ikea-stockholm-oval-walnut', 'listing-ikea-stockholm-used', 'listing-west-elm-reeve-oval', 'listing-fluted-round-table',
      'basic-coffee-rect', 'basic-coffee-round', 'mcm-coffee-surfboard', 'mcm-coffee-glass', 'mcm-coffee-tulip']);
  });
  it('keeps to the category once it has two pieces', () => {
    expect(ids(catalog['secretlab-titan-evo'])).toEqual(['secretlab-titan-evo', 'basic-desk-chair']);
    expect(ids(catalog['basic-dining-round'])).toEqual(['basic-dining-4', 'basic-dining-6', 'basic-dining-round', 'mcm-dining-tulip-round', 'mcm-dining-tulip-oval', 'mcm-dining-teak']);
  });
  it('falls back to the whole group when the category has only this piece', () => {
    const bench = ids(catalog['basic-bench']);
    const seats = BUILTIN_ITEMS.filter((i) => groupOf(i) === 'seating' && placementOf(i) === 'floor');
    expect(bench).toHaveLength(seats.length);
    expect(bench).toEqual(expect.arrayContaining(['basic-bench', 'basic-dining-chair', 'basic-sofa-3', 'basic-ottoman']));
    expect(bench.slice(0, 3)).toEqual(['offerup-curved-boucle-sofa', 'offerup-stacked-swivel-chair', 'secretlab-titan-evo']);
  });
  it('offers a single option when the group has nothing else', () => {
    expect(ids(catalog['tv-4k-led'])).toEqual(['tv-4k-led']);
  });
  it('only offers pieces that live in the same place', () => {
    // the mirrors that hang on a wall, then the two that stand on the floor
    expect(ids(catalog['basic-mirror-arch'])).toEqual(['basic-mirror-round', 'basic-mirror-arch', 'mcm-sunburst']);
    expect(ids(catalog['basic-mirror-floor'])).toEqual(['listing-gold-arch-mirror', 'basic-mirror-floor']);
    const where = (id: string) => placementOf(catalog[id]);
    expect(ids(catalog['basic-vase-flowers'])).toEqual(expect.arrayContaining(['basic-vase-flowers', 'basic-books', 'basic-plant-small']));
    expect(ids(catalog['basic-vase-flowers']).every((id) => where(id) === 'surface')).toBe(true);
    expect(ids(catalog['basic-table-lamp'])).toContain('basic-table-lamp');
    expect(ids(catalog['basic-table-lamp']).every((id) => where(id) === 'surface')).toBe(true);
    expect(ids(catalog['basic-curtains']).every((id) => where(id) === 'wall')).toBe(true);
  });
  it('puts real pieces before stand-ins and keeps catalog order within each', () => {
    const sofa = (id: string, generic?: boolean): CatalogItem => ({ id, name: id, category: 'Sofa', w: 80, d: 36, h: 30, generic });
    const c: Catalog = { a: sofa('a', true), b: sofa('b'), c: sofa('c', true), d: sofa('d') };
    expect(ids(c.c, c)).toEqual(['b', 'd', 'a', 'c']);
  });
  it('counts your own pieces as real ones', () => {
    const own = [{ id: 'own-sofa', name: 'My sofa', category: 'Sofa', group: 'seating' as const, w: 80, d: 35, h: 30 }];
    const merged = mergeCatalog(BUILTIN_ITEMS, own, {});
    const order = ids(merged['basic-sofa-3'], merged);
    expect(order[0]).toBe('offerup-curved-boucle-sofa');
    expect(order.slice(order.indexOf('own-sofa'), order.indexOf('own-sofa') + 2)).toEqual(['own-sofa', 'basic-sofa-3']);
  });
  it('offers nothing for a piece that is not in the catalog', () => {
    expect(swapOptions(missingItem('gone'), catalog)).toEqual([]);
    // a sofa whose item was removed, even though other sofas remain
    expect(swapOptions({ ...catalog['basic-sofa-3'], id: 'old-sofa' }, catalog)).toEqual([]);
  });
});

describe('built-in data', () => {
  it('gives every stand-in a builder, a typical-size tag and distinct variant ids', () => {
    const kinds = new Set(Object.keys(KIT));
    const generic = BUILTIN_ITEMS.filter((i) => i.generic);
    expect(generic.length).toBeGreaterThanOrEqual(50);
    for (const i of generic) {
      expect(kinds.has(i.kind!), i.id).toBe(true);
      expect(/^(basic|mcm)-/.test(i.id), i.id).toBe(true);
      expect(i.notes).toContain('stand-in');
      if (i.variants) expect(new Set(i.variants.map((v) => v.id)).size).toBe(i.variants.length);
      if (placementOf(i) === 'wall') expect(i.defaultElev).toBeGreaterThan(0);
    }
  });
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

describe('mid-century collection', () => {
  const mcm = BUILTIN_ITEMS.filter((i) => i.style === 'midcentury');
  it('is a full set of stand-ins across the kinds of piece', () => {
    expect(mcm.length).toBeGreaterThanOrEqual(40);
    expect(new Set(mcm.map(groupOf))).toEqual(new Set(['seating', 'beds', 'tables', 'storage', 'lighting', 'decor', 'rugs']));
    for (const i of mcm) {
      expect(i.generic, i.id).toBe(true);
      expect(i.notes, i.id).toMatch(/Look for: .+\./);
    }
  });
  it('is found by searching for the style', () => {
    for (const word of ['mid-century', 'midcentury', 'mcm', 'danish']) expect(mcm.every((i) => searchText(i).includes(word)), word).toBe(true);
    expect(searchText(BUILTIN_ITEMS.find((i) => i.id === 'basic-sofa-3')!)).not.toContain('mid-century');
  });
});
