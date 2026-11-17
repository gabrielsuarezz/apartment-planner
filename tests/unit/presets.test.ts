import { describe, expect, it } from 'vitest';
import { draftFor, draftFromItem, draftProblem, itemFromDraft, PIECE_TYPES, pieceType } from '../../src/model/presets';
import type { CatalogItem } from '../../src/model/types';

const KINDS = new Set(['sofa', 'ottoman', 'chair', 'bed', 'table', 'casegood', 'shelf', 'rug', 'lamp', 'plant', 'art', 'mirror', 'curtains', 'person']);

describe('kinds of piece you can add', () => {
  it('each has a builder (or is the plain block), a size and distinct finish parts', () => {
    expect(new Set(PIECE_TYPES.map((t) => t.id)).size).toBe(PIECE_TYPES.length);
    for (const t of PIECE_TYPES) {
      if (t.kind) expect(KINDS.has(t.kind), t.id).toBe(true);
      expect(Math.min(t.w, t.d, t.h)).toBeGreaterThan(0);
      expect(new Set(t.slots.map((s) => s.part)).size).toBe(t.slots.length);
      if (t.placement === 'wall') expect(t.defaultElev).toBeGreaterThan(0);
    }
  });
  it('falls back to the plain block for an unknown kind', () => {
    expect(pieceType('nope').id).toBe('other');
    expect(pieceType(undefined).id).toBe('other');
  });
});

describe('drafts', () => {
  const sofa = () => ({ ...draftFor(pieceType('sofa')), name: '  Harmony sofa ' });

  it('start from the typical size and finishes of the kind', () => {
    const d = draftFor(pieceType('sofa'));
    expect([d.w, d.d, d.h]).toEqual([84, 36, 33]);
    expect(d.finish).toEqual({ body: 'fabric:#d8d0c0:linen', legs: 'wood:walnut' });
    expect(d.confirmed).toBe(true);
  });
  it('explain what is wrong before saving', () => {
    expect(draftProblem(draftFor(pieceType('sofa')))).toMatch(/name/i);
    expect(draftProblem({ ...sofa(), w: NaN })).toMatch(/Width/);
    expect(draftProblem({ ...sofa(), d: 0 })).toMatch(/Depth/);
    expect(draftProblem({ ...sofa(), h: 900 })).toMatch(/inches/);
    expect(draftProblem({ ...sofa(), link: 'offerup.com/item' })).toMatch(/http/);
    expect(draftProblem({ ...sofa(), link: 'https://offerup.com/item' })).toBeNull();
    expect(draftProblem(sofa())).toBeNull();
  });
  it('become catalog items that the generic builders understand', () => {
    const item = itemFromDraft({ ...sofa(), brand: 'West Elm', price: '$900', notes: 'Floor model' });
    expect(item).toMatchObject({ name: 'Harmony sofa', brand: 'West Elm', category: 'Sofa', group: 'seating', kind: 'sofa', preset: 'sofa', w: 84, price: '$900', notes: 'Floor model' });
    expect(item.estimate).toBeUndefined();
    expect(item.id).toBeUndefined();
  });
  it('mark an unconfirmed size as an estimate', () => {
    expect(itemFromDraft({ ...sofa(), confirmed: false }).estimate).toMatch(/not confirmed/);
  });
  it('carry wall mounting for wall pieces', () => {
    const art = itemFromDraft({ ...draftFor(pieceType('art')), name: 'Print' });
    expect(art).toMatchObject({ placement: 'wall', mount: 'wall', defaultElev: 57, kind: 'art' });
  });
  it('turn a plain block into a colored block', () => {
    const d = { ...draftFor(pieceType('other')), name: 'Piano', finish: { body: 'paint:#222222' } };
    const item = itemFromDraft(d);
    expect(item.kind).toBeUndefined();
    expect(item.color).toBe('#222222');
  });
  it('reopen a saved piece with what was entered', () => {
    const saved = { ...itemFromDraft({ ...sofa(), w: 90, confirmed: false, link: 'https://example.com/x' }), id: 'own-harmony-sofa' } as CatalogItem;
    const d = draftFromItem(saved);
    expect(d).toMatchObject({ id: 'own-harmony-sofa', type: 'sofa', name: 'Harmony sofa', w: 90, confirmed: false, link: 'https://example.com/x' });
    // an edited size reopens at the size that was entered, not the override
    expect(draftFromItem({ ...saved, w: 95, original: { w: 90, d: 36, h: 33 } }).w).toBe(90);
  });
});
