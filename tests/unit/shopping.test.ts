import { describe, expect, it } from 'vitest';
import type { Catalog } from '../../src/model/catalog';
import { listText, money, shoppingRows, shoppingTotals } from '../../src/model/shopping';
import type { Entry } from '../../src/model/types';

const catalog: Catalog = {
  bed: { id: 'bed', name: 'Queen bed', brand: 'CB2', category: 'Bed', w: 64, d: 86, h: 40, price: 'Retailed $1,299 (discontinued)', link: 'https://example.com/bed' },
  tv: {
    id: 'tv', name: 'TV', category: 'TV', mount: 'wall', w: 57, d: 2.4, h: 33, defaultElev: 42, price: '$499.99',
    sizes: { 55: { w: 48, d: 2.4, h: 28 }, 65: { w: 57, d: 2.4, h: 33 } }, defaultSize: 65
  },
  chair: {
    id: 'chair', name: 'Swivel chair', category: 'Accent chair', group: 'seating', w: 30, d: 30, h: 30, price: '$250', status: 'shortlist',
    variants: [{ id: 'sage', name: 'Sage', swatch: '#9a9', finish: {} }, { id: 'rust', name: 'Rust', swatch: '#a53', finish: {} }]
  },
  sofa: { id: 'sofa', name: 'Curved sofa', category: 'Sofa', w: 90, d: 40, h: 30, custom: true, price: '$450 on Marketplace', status: 'bought' },
  desk: { id: 'desk', name: 'Desk', category: 'Desk', w: 59, d: 27, h: 29 },
  lamp: { id: 'lamp', name: 'Floor lamp', category: 'Floor lamp', group: 'lighting', placement: 'floor', w: 12, d: 12, h: 60, generic: true, price: '$80' }
};
let n = 0;
const at = (item: string, extra: Partial<Entry> = {}): Entry => ({ uid: `u${n++}`, item, x: 0, y: 0, rot: 0, ...extra });

const layout: Entry[] = [
  at('lamp'), at('lamp'),
  at('bed'),
  at('tv', { size: 65 }), at('tv', { size: 55 }), at('tv', { size: 65 }),
  at('chair', { variant: 'sage' }), at('chair', { variant: 'sage' }), at('chair', { variant: 'rust' }),
  at('sofa'), at('desk'), at('gone')
];

describe('shoppingRows', () => {
  const rows = shoppingRows(layout, catalog);
  const row = (key: string) => rows.find((r) => r.key === key)!;

  it('gives one row per item and size option, with how many are placed', () => {
    expect(row('tv|65')).toMatchObject({ name: '65-inch TV', qty: 2, unitPrice: 499.99, subtotal: 999.98 });
    expect(row('tv|55')).toMatchObject({ name: '55-inch TV', qty: 1 });
    expect(row('bed|')).toMatchObject({ qty: 1, unitPrice: 1299, brand: 'CB2', link: 'https://example.com/bed', priceText: 'Retailed $1,299 (discontinued)' });
  });
  it('keeps the shopping status, defaulting to idea, and counts colors', () => {
    expect(row('chair|')).toMatchObject({ status: 'shortlist', qty: 3, subtotal: 750, colors: ['Sage × 2', 'Rust'] });
    expect(row('bed|').status).toBe('idea');
    expect(row('sofa|')).toMatchObject({ status: 'bought', custom: true, unitPrice: 450 });
    expect(row('desk|')).toMatchObject({ unitPrice: null, subtotal: null });
  });
  it('gives stand-ins and missing items no price, after the real pieces', () => {
    expect(row('lamp|')).toMatchObject({ generic: true, qty: 2, unitPrice: null, subtotal: null });
    expect(row('lamp|').link).toBeUndefined();
    expect(row('gone|')).toMatchObject({ missing: true, name: 'Missing piece (gone)', unitPrice: null });
    const firstFake = rows.findIndex((r) => r.generic || r.missing);
    expect(rows.slice(firstFake).every((r) => r.generic || r.missing)).toBe(true);
    expect(firstFake).toBe(6);
  });
  it('orders real pieces by catalog group, then name', () => {
    expect(rows.slice(0, 6).map((r) => r.key)).toEqual(['sofa|', 'chair|', 'bed|', 'desk|', 'tv|55', 'tv|65']);
  });
  it('is empty for an empty layout', () => {
    expect(shoppingRows([], catalog)).toEqual([]);
  });
});

describe('shoppingTotals', () => {
  it('adds up real pieces only: everything, bought, still to buy, and rows without a price', () => {
    const t = shoppingTotals(shoppingRows(layout, catalog));
    expect(t).toEqual({ pieces: 9, all: 3998.97, bought: 450, toBuy: 3548.97, unpriced: 1 });
  });
});

describe('listText', () => {
  it('lists what is left, what is bought, the stand-ins and the totals as plain text', () => {
    const rows = shoppingRows(layout, catalog);
    const text = listText(rows, shoppingTotals(rows), 'B1 · Main');
    expect(text.split('\n')).toEqual([
      'Shopping list: B1 · Main',
      '',
      'Still to buy',
      '- Swivel chair × 3 (Sage × 2, Rust): $250 each, $750 · shortlisted',
      '- Queen bed: $1,299 · https://example.com/bed',
      '- Desk: no price yet',
      '- 55-inch TV: $499.99',
      '- 65-inch TV × 2: $499.99 each, $999.98',
      '',
      'Bought',
      '- Curved sofa: $450',
      '',
      'Stand-ins still to choose (typical sizes, not real products)',
      '- Floor lamp × 2',
      '- Missing piece (gone)',
      '',
      'Total $3,998.97 · bought $450 · still to buy $3,548.97 · 1 without a price'
    ]);
  });
  it('says so when nothing real is placed', () => {
    const rows = shoppingRows([at('lamp')], catalog);
    expect(listText(rows, shoppingTotals(rows), 'X')).toContain('No real pieces yet.');
  });
  it('formats money with cents only when there are some', () => {
    expect([money(1299), money(449.99), money(0)]).toEqual(['$1,299', '$449.99', '$0']);
  });
});
