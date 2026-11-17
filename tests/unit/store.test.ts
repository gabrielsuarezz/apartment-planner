import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { actions, currentEntries, currentLayout, getState, initStore, planLayouts, selectedEntry, store } from '../../src/store';

const entries = () => currentEntries();
const byItem = (item: string) => entries().find((e) => e.item === item)!;

beforeAll(async () => {
  await initStore();
});

beforeEach(() => {
  if (getState().planId !== 'portofino-b1') actions.setPlan('portofino-b1');
  actions.resetLayout();
  store.setState({ past: [], future: [], selected: null, placing: null });
});

describe('start-up', () => {
  it('gives the first plan a layout made from its starting pieces', () => {
    expect(getState().ready).toBe(true);
    expect(currentLayout()?.name).toBe('Main');
    expect(entries()).toHaveLength(7);
    expect(new Set(entries().map((e) => e.uid)).size).toBe(7);
  });
});

describe('undo and redo', () => {
  it('treats a whole drag as one step', () => {
    const sofa = byItem('offerup-curved-boucle-sofa');
    actions.beginGesture();
    actions.moveEntry(sofa.uid, 18, 16);
    actions.moveEntry(sofa.uid, 19, 17);
    actions.moveEntry(sofa.uid, 20, 18);
    actions.endGesture();
    expect(getState().past).toHaveLength(1);
    actions.undo();
    expect(byItem('offerup-curved-boucle-sofa')).toMatchObject({ x: sofa.x, y: sofa.y });
    actions.redo();
    expect(byItem('offerup-curved-boucle-sofa')).toMatchObject({ x: 20, y: 18 });
  });
  it('records nothing for a click that moves nothing', () => {
    actions.beginGesture();
    actions.endGesture();
    expect(getState().past).toHaveLength(0);
  });
  it('folds quick nudges of one piece into one step', () => {
    const bed = byItem('cb2-drommen-queen');
    actions.select(bed.uid);
    actions.nudgeSelected(1 / 12, 0);
    actions.nudgeSelected(1 / 12, 0);
    actions.nudgeSelected(1 / 12, 0);
    expect(getState().past).toHaveLength(1);
    actions.undo();
    expect(byItem('cb2-drommen-queen').x).toBe(bed.x);
  });
  it('drops the redo list after a new edit', () => {
    const bed = byItem('cb2-drommen-queen');
    actions.select(bed.uid);
    actions.rotateSelected(90);
    actions.undo();
    expect(getState().future).toHaveLength(1);
    actions.rotateSelected(15);
    expect(getState().future).toHaveLength(0);
  });
  it('does nothing with an empty history', () => {
    const before = entries();
    actions.undo();
    actions.redo();
    expect(entries()).toBe(before);
  });
});

describe('editing pieces', () => {
  it('rotates, removes and restores', () => {
    const bed = byItem('cb2-drommen-queen');
    actions.select(bed.uid);
    actions.rotateSelected(90);
    expect(byItem('cb2-drommen-queen').rot).toBe(0);
    actions.removeSelected();
    expect(entries()).toHaveLength(6);
    expect(getState().selected).toBeNull();
    actions.undo();
    expect(entries()).toHaveLength(7);
  });
  it('duplicates beside the original as a new piece', () => {
    const tv = entries().find((e) => e.item === 'tv-4k-led' && e.size === 55)!;
    actions.select(tv.uid);
    actions.duplicateSelected();
    const copy = selectedEntry()!;
    expect(copy.uid).not.toBe(tv.uid);
    expect(copy).toMatchObject({ item: tv.item, size: 55, elev: 48, x: tv.x + 1, y: tv.y + 1 });
    expect(copy.id).toBeUndefined();
    expect(entries()).toHaveLength(8);
  });
  it('changes one size or every size of an item', () => {
    const tv = entries().find((e) => e.item === 'tv-4k-led')!;
    actions.setSize(tv.uid, 75);
    expect(entries().find((e) => e.uid === tv.uid)!.size).toBe(75);
    actions.setSizeAll('tv-4k-led', 55, '55"');
    expect(entries().filter((e) => e.item === 'tv-4k-led').every((e) => e.size === 55)).toBe(true);
  });
  it('raises a desk only as far as it goes', () => {
    const desk = byItem('secretlab-magnus-pro');
    actions.select(desk.uid);
    for (let i = 0; i < 20; i++) actions.setElev(2);
    expect(byItem('secretlab-magnus-pro').elev).toBe(49.2);
  });
});

describe('placing a new piece', () => {
  const ghost = { uid: 'ghost', item: 'ikea-stockholm-oval-walnut', x: 20, y: 20, rot: 0 };

  it('keeps the piece out of the layout until it is put down', () => {
    actions.setPlacing(ghost, true);
    expect(entries()).toHaveLength(7);
    expect(selectedEntry()).toMatchObject({ uid: 'ghost' });
    actions.rotateSelected(90);
    actions.movePlacing(21, 22);
    expect(getState().placing).toMatchObject({ x: 21, y: 22, rot: 90 });
    const placed = actions.commitPlacing();
    expect(placed).toMatchObject({ uid: 'ghost', x: 21, y: 22, rot: 90 });
    expect(entries()).toHaveLength(8);
    expect(getState().selected).toBe('ghost');
    expect(getState().past).toHaveLength(1);
  });
  it('leaves the layout alone when cancelled', () => {
    const before = entries();
    actions.setPlacing(ghost);
    actions.cancelPlacing();
    expect(entries()).toBe(before);
    expect(actions.commitPlacing()).toBeNull();
  });
});

describe('your own pieces and edits', () => {
  const lamp = { name: 'Test lamp', category: 'Floor lamp', kind: 'lamp', w: 14, d: 14, h: 60 };

  it('adds a piece, gives it an id from its name, and can replace it', () => {
    const id = actions.saveOwnItem(lamp);
    expect(id).toBe('own-test-lamp');
    expect(getState().items[id]).toMatchObject({ custom: true, name: 'Test lamp', rev: 1 });
    expect(actions.saveOwnItem(lamp)).toBe('own-test-lamp-2');
    actions.saveOwnItem({ ...lamp, id, h: 64 });
    expect(getState().items[id]).toMatchObject({ h: 64, rev: 2 });
    expect(getState().ownItems).toHaveLength(2);
    actions.deleteOwnItem('own-test-lamp-2');
    actions.deleteOwnItem(id);
    expect(getState().ownItems).toHaveLength(0);
  });
  it('removes every placed copy when a piece is deleted', () => {
    const id = actions.saveOwnItem(lamp);
    actions.addEntry({ uid: 'l1', item: id, x: 5, y: 5, rot: 0 }, false);
    actions.createLayout('Other', 'copy');
    expect(entries().some((e) => e.item === id)).toBe(true);
    actions.deleteOwnItem(id);
    expect(Object.values(getState().layouts).some((l) => l.entries.some((e) => e.item === id))).toBe(false);
    expect(getState().items[id]).toBeUndefined();
    expect(getState().past).toHaveLength(0);
    actions.deleteLayout();
  });
  it('corrects a size for every copy and can restore it', () => {
    const id = 'offerup-curved-boucle-sofa';
    actions.setItemSize(id, { w: 92, d: 37.5, h: 30 });
    expect(getState().items[id]).toMatchObject({ w: 92, d: 37.5, original: { w: 96, d: 38, h: 30 } });
    actions.setItemSize(id, { w: -4, d: NaN, h: 31 });
    expect(getState().items[id]).toMatchObject({ w: 92, d: 37.5, h: 31 });
    actions.resetItemSize(id);
    expect(getState().items[id]).toMatchObject({ w: 96, d: 38, h: 30 });
    expect(getState().items[id].original).toBeUndefined();
  });
  it('leaves pieces with fixed size options alone', () => {
    actions.setItemSize('tv-4k-led', { w: 10, d: 10, h: 10 });
    expect(getState().items['tv-4k-led'].w).toBe(57.2);
  });
  it('remembers a shopping status and a color choice', () => {
    actions.setItemStatus('cb2-drommen-queen', 'bought');
    expect(getState().items['cb2-drommen-queen'].status).toBe('bought');
    actions.setItemStatus('cb2-drommen-queen', 'idea');
    actions.addEntry({ uid: 's1', item: 'basic-sofa-3', x: 20, y: 28, rot: 0 }, false);
    actions.setVariant('s1', 'navy');
    expect(entries().find((e) => e.uid === 's1')!.variant).toBe('navy');
    actions.undo();
    expect(entries().find((e) => e.uid === 's1')!.variant).toBeUndefined();
  });
});

describe('layouts and plans', () => {
  it('copies, renames, switches and deletes layouts', () => {
    const main = currentLayout()!;
    actions.createLayout('Idea B', 'copy');
    const b = currentLayout()!;
    expect(b.id).not.toBe(main.id);
    expect(b.entries).toHaveLength(7);
    expect(b.entries[0].uid).not.toBe(main.entries[0].uid);
    expect(getState().past).toHaveLength(0);

    actions.select(b.entries[0].uid);
    actions.removeSelected();
    actions.switchLayout(main.id);
    expect(entries()).toHaveLength(7);

    actions.switchLayout(b.id);
    actions.renameLayout('  Idea C ');
    expect(currentLayout()!.name).toBe('Idea C');
    expect(entries()).toHaveLength(6);

    actions.deleteLayout();
    expect(planLayouts().map((l) => l.id)).toEqual([main.id]);
    actions.deleteLayout();
    expect(planLayouts()).toHaveLength(1);
  });
  it('starts a layout empty or from the starting pieces', () => {
    actions.createLayout('Blank', 'empty');
    expect(entries()).toHaveLength(0);
    actions.deleteLayout();
    actions.createLayout('Again', 'starting');
    expect(entries()).toHaveLength(7);
    actions.deleteLayout();
  });
  it('gives each plan its own layouts and returns to them', () => {
    const b1Layout = currentLayout()!.id;
    actions.setPlan('sample-1bed');
    expect(getState().planId).toBe('sample-1bed');
    expect(entries()).toHaveLength(4);
    expect(currentLayout()!.planId).toBe('sample-1bed');
    actions.setPlan('nope');
    expect(getState().planId).toBe('sample-1bed');
    actions.setPlan('portofino-b1');
    expect(currentLayout()!.id).toBe(b1Layout);
  });
  it('clears editing state when entering walk mode', () => {
    actions.select(entries()[0].uid);
    actions.setMeasure(true);
    actions.setMode('walk');
    expect(getState()).toMatchObject({ selected: null, measureOn: false, placing: null });
    actions.setMode('overview');
  });
});
