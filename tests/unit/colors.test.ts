import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildKey, specFor } from '../../src/model/catalog';
import { cleanColors, colorName, colorParts } from '../../src/model/colors';
import { swapped } from '../../src/model/layout';
import { shoppingRows } from '../../src/model/shopping';
import { actions, currentEntries, getState, initStore, store } from '../../src/store';

const byUid = (uid: string) => currentEntries().find((e) => e.uid === uid)!;

beforeAll(async () => {
  await initStore();
});

beforeEach(() => {
  if (getState().planId !== 'portofino-b1') actions.setPlan('portofino-b1');
  actions.resetLayout();
  store.setState({ past: [], future: [], selected: null, selection: [], placing: null });
});

describe('custom colors', () => {
  it('lists the recolorable parts of a kit piece, including ones the builder fills in', () => {
    const items = getState().items;
    const sofa = colorParts(specFor({ item: 'mcm-sofa-tufted' }, items), undefined);
    expect(sofa.map((p) => [p.part, p.label, p.kind])).toEqual([
      ['legs', 'Legs', 'wood'],
      ['body', 'Upholstery', 'fabric']
    ]);
    const bed = colorParts(specFor({ item: 'mcm-bed-queen' }, items), undefined).map((p) => p.part);
    expect(bed).toEqual(expect.arrayContaining(['frame', 'bedding', 'pillows']));
    // a real product with its own hand-built model keeps its finishes
    expect(colorParts(specFor({ item: 'cb2-drommen-queen' }, items), undefined)).toEqual([]);
  });

  it('applies picked colors over the variant and rebuilds the model', () => {
    const items = getState().items;
    const plain = specFor({ item: 'mcm-sofa-tufted', variant: 'teal' }, items);
    const picked = specFor({ item: 'mcm-sofa-tufted', variant: 'teal', colors: { body: 'fabric:#c9952e:velvet', legs: 'wood:rosewood' } }, items);
    expect(picked.finish!.body).toBe('fabric:#c9952e:velvet');
    expect(picked.finish!.legs).toBe('wood:rosewood');
    expect(buildKey(picked)).not.toBe(buildKey(plain));
    const parts = colorParts(picked, picked.colors);
    expect(parts.find((p) => p.part === 'body')!.custom).toBe(true);
    expect(colorName('fabric:#c9952e:velvet')).toBe('Mustard velvet');
  });

  it('ignores damaged color data', () => {
    expect(cleanColors({ body: 'fabric:#c9952e:velvet', legs: 42, top: 'glass', 'bad key': 'wood:oak', x: 'wood:<script>' })).toEqual({ body: 'fabric:#c9952e:velvet' });
    expect(cleanColors('nope')).toBeUndefined();
  });

  it('keeps the colors a swap can use', () => {
    const items = getState().items;
    const e = { uid: 'z', item: 'mcm-sofa-tufted', x: 20, y: 28, rot: 0, colors: { body: 'fabric:#c9952e:velvet', legs: 'wood:teak' } };
    expect(swapped(e, 'mcm-sofa-danish', items).colors).toEqual(e.colors);
    // a coffee table has legs but no upholstery
    expect(swapped(e, 'mcm-coffee-surfboard', items).colors).toEqual({ legs: 'wood:teak' });
  });

  it('recolors a placed piece in one undo step and can put it back', () => {
    actions.addEntry({ uid: 's1', item: 'mcm-sofa-tufted', x: 20, y: 28, rot: 0 }, false);
    store.setState({ past: [] });
    actions.setColor('s1', 'body', 'fabric:#111111:linen');
    actions.setColor('s1', 'body', 'fabric:#222222:linen');
    expect(byUid('s1').colors).toEqual({ body: 'fabric:#222222:linen' });
    expect(getState().past).toHaveLength(1);
    actions.setColor('s1', 'legs', 'wood:oak');
    actions.setColor('s1', 'body', null);
    expect(byUid('s1').colors).toEqual({ legs: 'wood:oak' });
    actions.clearColors('s1');
    expect(byUid('s1').colors).toBeUndefined();
    actions.undo();
    expect(byUid('s1').colors).toEqual({ legs: 'wood:oak' });
  });

  it('lets a preset color replace a hand-picked one for the same part', () => {
    actions.addEntry({ uid: 's1', item: 'mcm-sofa-tufted', x: 20, y: 28, rot: 0, colors: { body: 'fabric:#111111:linen', legs: 'wood:oak' } }, false);
    actions.setVariant('s1', 'teal');
    expect(byUid('s1').colors).toEqual({ legs: 'wood:oak' });
  });

  it('names picked colors on the shopping list', () => {
    actions.addEntry({ uid: 's1', item: 'mcm-sofa-tufted', x: 20, y: 28, rot: 0, colors: { body: 'leather:#8a5a3a' } }, false);
    const row = shoppingRows(currentEntries(), getState().items).find((r) => r.item === 'mcm-sofa-tufted')!;
    expect(row.colors[0]).toContain('upholstery cognac leather');
  });
});
