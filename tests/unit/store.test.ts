import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { planSurfaces, restingHeight, surfaces } from '../../src/model/layout';
import { actions, currentEntries, currentLayout, currentPlan, getState, groupEntries, initStore, planLayouts, selectedEntry, store } from '../../src/store';
import { cleanPreset } from '../../src/store/library';

const entries = () => currentEntries();
const byItem = (item: string) => entries().find((e) => e.item === item)!;
const byUid = (uid: string) => entries().find((e) => e.uid === uid)!;

beforeAll(async () => {
  await initStore();
});

beforeEach(() => {
  if (getState().planId !== 'portofino-b1') actions.setPlan('portofino-b1');
  actions.resetLayout();
  store.setState({ past: [], future: [], selected: null, selection: [], placing: null });
});

describe('start-up', () => {
  it('gives the first plan a layout made from its starting pieces', () => {
    expect(getState().ready).toBe(true);
    expect(currentLayout()?.name).toBe('Main');
    expect(entries()).toHaveLength(7);
    expect(new Set(entries().map((e) => e.uid)).size).toBe(7);
  });
});

describe('several pieces at once', () => {
  const pick = (...uids: string[]) => uids.forEach((u) => actions.toggleSelect(u));
  const at = (uid: string) => {
    const e = byUid(uid);
    return { x: e.x, y: e.y, rot: e.rot };
  };
  beforeEach(() => {
    actions.addEntry({ uid: 't1', item: 'basic-coffee-rect', x: 20, y: 10, rot: 0 }, false);
    actions.addEntry({ uid: 'v1', item: 'basic-vase-flowers', x: 20.5, y: 10, rot: 0 }, false);
    actions.addEntry({ uid: 'c1', item: 'basic-armchair', x: 17, y: 10, rot: 90 }, false);
    actions.addEntry({ uid: 'c2', item: 'basic-armchair', x: 23, y: 10, rot: -90 }, false);
    actions.select(null);
    store.setState({ past: [] });
  });

  it('adds and takes out pieces with toggling, the last added showing its card', () => {
    pick('c1', 'c2');
    expect(getState()).toMatchObject({ selection: ['c1', 'c2'], selected: 'c2' });
    actions.toggleSelect('c2');
    expect(getState()).toMatchObject({ selection: ['c1'], selected: 'c1' });
    actions.toggleSelect('c1');
    expect(getState()).toMatchObject({ selection: [], selected: null });
  });
  it('picks a list at once, adding to what is picked and skipping unknown or repeated pieces', () => {
    actions.selectMany(['c1', 'nope', 'c1']);
    expect(getState().selection).toEqual(['c1']);
    actions.selectMany(['t1', 'c1'], true);
    expect(getState().selection).toEqual(['c1', 't1']);
    actions.selectAll();
    expect(getState().selection).toHaveLength(entries().length);
    actions.select('c2');
    expect(getState().selection).toEqual(['c2']);
  });
  it('moves several pieces by the same amount, in one step for a whole drag', () => {
    actions.beginGesture('t1');
    actions.moveBy(['t1', 'v1', 'c1'], 1, 0);
    actions.moveBy(['t1', 'v1', 'c1'], 0.5, 2);
    actions.endGesture();
    expect(at('t1')).toMatchObject({ x: 21.5, y: 12 });
    expect(at('v1')).toMatchObject({ x: 22, y: 12 });
    expect(at('c1')).toMatchObject({ x: 18.5, y: 12 });
    expect(at('c2')).toMatchObject({ x: 23, y: 10 });
    expect(getState().past).toHaveLength(1);
  });
  it('turns several pieces together about the middle of their footprints, with what rests on them', () => {
    pick('c1', 't1', 'c2');
    actions.rotateSelected(90);
    // the arrangement runs east to west around (20, 10); a quarter turn stands it north to south
    expect(at('t1').x).toBeCloseTo(20, 6);
    expect(at('t1').y).toBeCloseTo(10, 6);
    expect(at('t1').rot).toBe(90);
    expect(at('c1').x).toBeCloseTo(20, 6);
    expect(at('c2').x).toBeCloseTo(20, 6);
    expect(Math.abs(at('c1').y - 10)).toBeCloseTo(3, 6);
    expect(at('c1').y).toBeCloseTo(20 - at('c2').y, 6);
    expect(Math.abs(at('c1').rot)).toBe(180);
    expect(at('c2').rot).toBe(0);
    // the vase stays on the table, half a foot from its middle
    expect(Math.hypot(at('v1').x - 20, at('v1').y - 10)).toBeCloseTo(0.5, 6);
    actions.undo();
    expect(at('c1')).toMatchObject({ x: 17, y: 10, rot: 90 });
  });
  it('nudges every picked piece and what rests on them', () => {
    pick('t1', 'c1');
    actions.nudgeSelected(0, 1);
    expect(at('t1').y).toBe(11);
    expect(at('v1').y).toBe(11);
    expect(at('c1').y).toBe(11);
    expect(at('c2').y).toBe(10);
  });
  it('removes every picked piece in one step and lets go', () => {
    pick('c1', 'c2');
    actions.removeSelected();
    expect(entries().some((e) => e.uid === 'c1' || e.uid === 'c2')).toBe(false);
    expect(getState()).toMatchObject({ selection: [], selected: null });
    actions.undo();
    expect(entries().filter((e) => e.uid === 'c1' || e.uid === 'c2')).toHaveLength(2);
  });
  it('copies every picked piece, picks the copies, and returns the copy of the last one', () => {
    pick('c1', 't1');
    const n = entries().length;
    const last = actions.duplicateSelected()!;
    expect(entries()).toHaveLength(n + 2);
    const copies = getState().selection.map(byUid);
    expect(copies.map((e) => e.item)).toEqual(['basic-armchair', 'basic-coffee-rect']);
    expect(copies[0]).toMatchObject({ x: 18, y: 11, rot: 90 });
    expect(last.uid).toBe(getState().selected);
    expect(last).toMatchObject({ item: 'basic-coffee-rect', x: 21, y: 11 });
  });
  it('lets undo keep only the picked pieces that still exist', () => {
    pick('c1');
    actions.duplicateSelected();
    pick('c2');
    expect(getState().selection).toHaveLength(2);
    actions.undo();
    expect(getState().selection).toEqual(['c2']);
    expect(getState().selected).toBe('c2');
  });
  it('swaps and places another only when a single piece is picked', () => {
    pick('c1', 'c2');
    expect(actions.cycleSwap(1)).toBe(false);
    actions.placeAnother();
    expect(getState().placing).toBeNull();
    expect(at('c1')).toMatchObject({ x: 17, y: 10 });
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

describe('swapping a piece', () => {
  const sofas = ['offerup-curved-boucle-sofa', 'listing-green-boucle-sectional', 'listing-allmodern-mayme-blue', 'listing-brown-sleeper-sectional', 'listing-kevin-charles-grey',
    'listing-rtg-east-side-orange', 'listing-rtg-east-side-chaise-teal', 'listing-rtg-east-side-chaise-blue', 'listing-mercury-row-orlowski-blue',
    'listing-article-ceni-sofa', 'listing-west-elm-crosby-grey', 'listing-grey-l-shape',
    'listing-ikea-sage-sofa', 'listing-mcm-gray-sofa', 'listing-mcm-burnt-orange-sofa', 'listing-blue-chaise-sectional',
    'basic-sofa-3', 'basic-sofa-apartment', 'basic-loveseat', 'basic-sectional-right', 'basic-sectional-left', 'mcm-sofa-tufted', 'mcm-sofa-danish', 'mcm-loveseat', 'mcm-daybed'];

  it('swaps the selected piece in place, keeping its back to the wall', () => {
    const sofa = byItem('offerup-curved-boucle-sofa');
    actions.select(sofa.uid);
    actions.swapSelected('basic-loveseat');
    const now = byUid(sofa.uid);
    expect(now).toMatchObject({ item: 'basic-loveseat', id: 'b1-sofa', rot: 90 });
    // the sofa backs onto the west wall and faces east: 38 in deep, the loveseat 35 in
    expect(now.x).toBeCloseTo(sofa.x - 3 / 24);
    expect(now.y).toBeCloseTo(sofa.y);
    expect(getState().selected).toBe(sofa.uid);
    expect(getState().past).toHaveLength(1);
  });
  it('steps through pieces of the same kind and wraps around both ways', () => {
    const sofa = byItem('offerup-curved-boucle-sofa');
    actions.select(sofa.uid);
    actions.cycleSwap(-1);
    expect(byUid(sofa.uid).item).toBe(sofas[sofas.length - 1]);
    expect(getState().toast?.msg).toBe(`Daybed, armless · ${sofas.length} of ${sofas.length}`);
    actions.cycleSwap(1);
    expect(byUid(sofa.uid).item).toBe(sofas[0]);
    actions.cycleSwap(1);
    expect(byUid(sofa.uid).item).toBe(sofas[1]);
    expect(getState().toast?.msg).toBe(`Green Bouclé Sectional · 2 of ${sofas.length}`);
  });
  it('undoes several quick swaps of one piece in one step', () => {
    const sofa = byItem('offerup-curved-boucle-sofa');
    actions.select(sofa.uid);
    for (let i = 0; i < 4; i++) actions.cycleSwap(1);
    expect(byUid(sofa.uid).item).toBe(sofas[4]);
    expect(getState().past).toHaveLength(1);
    actions.undo();
    expect(byUid(sofa.uid)).toEqual(sofa);
    actions.redo();
    expect(byUid(sofa.uid).item).toBe(sofas[4]);
  });
  it('keeps swaps of different pieces as separate steps', () => {
    const sofa = byItem('offerup-curved-boucle-sofa');
    const table = byItem('ikea-stockholm-oval-walnut');
    actions.select(sofa.uid);
    actions.cycleSwap(1);
    actions.select(table.uid);
    actions.cycleSwap(1);
    expect(byUid(table.uid).item).toBe('listing-ikea-stockholm-used');
    expect(getState().past).toHaveLength(2);
    actions.undo();
    expect(byUid(table.uid).item).toBe('ikea-stockholm-oval-walnut');
    expect(byUid(sofa.uid).item).toBe(sofas[1]);
  });
  it('swaps the piece being placed without touching the layout or the history', () => {
    const before = entries();
    actions.setPlacing({ uid: 'ghost', item: 'basic-sofa-3', variant: 'navy', x: 20, y: 20, rot: 90 }, true);
    actions.swapSelected('basic-loveseat');
    expect(getState().placing).toMatchObject({ uid: 'ghost', item: 'basic-loveseat', variant: 'navy', rot: 90 });
    actions.cycleSwap(1);
    expect(getState().placing).toMatchObject({ uid: 'ghost', item: 'basic-sectional-right', variant: 'navy' });
    actions.cycleSwap(-1);
    actions.cycleSwap(-1);
    expect(getState().placing!.item).toBe('basic-sofa-apartment');
    expect(entries()).toBe(before);
    expect(getState().past).toHaveLength(0);
    expect(getState().selected).toBeNull();
  });
  it('leaves a piece alone when there is nothing to swap it for', () => {
    const tv = byItem('tv-4k-led');
    actions.select(tv.uid);
    const before = entries();
    const toast = getState().toast;
    actions.cycleSwap(1);
    actions.swapSelected('no-such-item');
    actions.swapSelected('tv-4k-led');
    expect(entries()).toBe(before);
    expect(getState().past).toHaveLength(0);
    expect(getState().toast).toBe(toast);
  });
  it('does nothing with nothing selected', () => {
    const before = entries();
    actions.cycleSwap(1);
    actions.swapSelected('basic-loveseat');
    expect(entries()).toBe(before);
  });
  it('keeps the hanging height when one print is swapped for another', () => {
    actions.addEntry({ uid: 'art', item: 'basic-art-small', x: 20, y: 8.4, rot: 0, elev: 60 }, false);
    actions.swapSelected('basic-art-large');
    expect(byUid('art')).toMatchObject({ item: 'basic-art-large', elev: 60 });
  });
  // A small print lowered as far as it goes (center 18 in) swapped for the 48 in print must not
  // hang through the floor, and one raised as far as it goes must not poke through the ceiling.
  it('keeps a swapped wall piece between the floor and the ceiling', () => {
    actions.addEntry({ uid: 'art', item: 'basic-art-small', x: 20, y: 8.4, rot: 0 }, false);
    actions.setElev(-100);
    actions.swapSelected('basic-art-large');
    let art = byUid('art');
    expect(art.item).toBe('basic-art-large');
    expect(art.elev! - 48 / 2).toBeGreaterThanOrEqual(6);
    actions.swapSelected('basic-art-small');
    actions.setElev(200);
    actions.swapSelected('basic-art-large');
    art = byUid('art');
    expect(art.elev! + 48 / 2).toBeLessThanOrEqual(currentPlan().ceiling * 12 - 6);
  });
  it('keeps a swapped hanging light below the ceiling and its height when it fits', () => {
    actions.addEntry({ uid: 'lamp', item: 'basic-pendant-dome', x: 13, y: 29, rot: 0 }, false);
    actions.setElev(4);
    const set = byUid('lamp').elev!;
    actions.swapSelected('basic-pendant-cone');
    expect(byUid('lamp')).toMatchObject({ item: 'basic-pendant-cone', elev: set });
  });
  it('moves what stands on a desk when a swap shifts the desk to keep its back to the wall', () => {
    actions.addEntry({ uid: 'desk', item: 'basic-desk-60', x: 20, y: 10, rot: 0 }, false);
    actions.addEntry({ uid: 'lamp', item: 'basic-table-lamp', x: 20.5, y: 10.2, rot: 0 }, false);
    actions.select('desk');
    actions.swapSelected('basic-desk-48');
    const desk = byUid('desk'), lamp = byUid('lamp');
    // 30 in deep to 24 in deep with the back held: the center moves 3 in toward the back (north)
    expect(desk.y).toBeCloseTo(10 - 3 / 12, 6);
    expect(lamp.y).toBeCloseTo(10.2 - 3 / 12, 6);
    expect(lamp.x).toBeCloseTo(20.5, 6);
  });
});

describe('copies', () => {
  it('drops an in-place copy exactly on top, selects it and returns it', () => {
    const table = byItem('ikea-stockholm-oval-walnut');
    actions.select(table.uid);
    const toast = getState().toast;
    const copy = actions.duplicateSelected(true)!;
    expect(copy).toMatchObject({ item: table.item, x: table.x, y: table.y, rot: table.rot });
    expect(copy.uid).not.toBe(table.uid);
    expect(copy).not.toHaveProperty('id');
    expect(byUid(copy.uid)).toEqual(copy);
    expect(entries()).toHaveLength(8);
    expect(getState().selected).toBe(copy.uid);
    expect(getState().past).toHaveLength(1);
    // an in-place copy is about to be dragged off, so it is not announced
    expect(getState().toast).toBe(toast);
  });
  it('makes no copy with nothing selected', () => {
    expect(actions.duplicateSelected(true)).toBeNull();
    expect(entries()).toHaveLength(7);
  });
  it('picks up another of the selected piece, same item, size and height, to put down', () => {
    const tv = entries().find((e) => e.item === 'tv-4k-led' && e.size === 55)!;
    actions.select(tv.uid);
    actions.placeAnother();
    const p = getState().placing!;
    expect(p).toMatchObject({ item: 'tv-4k-led', size: 55, elev: 48 });
    expect(p.uid).not.toBe(tv.uid);
    expect(p).not.toHaveProperty('id');
    expect(getState()).toMatchObject({ placingSticky: true, selected: null });
    expect(entries()).toHaveLength(7);
    expect(getState().past).toHaveLength(0);
  });
  it('picks up another in the same color', () => {
    actions.addEntry({ uid: 's1', item: 'basic-sofa-3', variant: 'navy', x: 20, y: 20, rot: 0 }, false);
    actions.placeAnother();
    expect(getState().placing).toMatchObject({ item: 'basic-sofa-3', variant: 'navy' });
    expect(getState().placing!.uid).not.toBe('s1');
    expect(actions.commitPlacing()).toMatchObject({ item: 'basic-sofa-3', variant: 'navy' });
    expect(entries().filter((e) => e.item === 'basic-sofa-3')).toHaveLength(2);
  });
  it('picks up nothing with nothing selected', () => {
    actions.placeAnother();
    expect(getState().placing).toBeNull();
  });
});

describe('things resting on a table', () => {
  // a 4 x 2 ft coffee table in the B1 living room, a vase on it and another on the floor beside it
  beforeEach(() => {
    actions.addEntry({ uid: 't1', item: 'basic-coffee-rect', x: 20, y: 10, rot: 0 }, false);
    actions.addEntry({ uid: 'v1', item: 'basic-vase-flowers', x: 20.5, y: 10, rot: 0 }, false);
    actions.addEntry({ uid: 'v2', item: 'basic-vase-flowers', x: 24, y: 10, rot: 0 }, false);
    store.setState({ past: [], selected: null, selection: [] });
  });
  const height = (uid: string) => {
    const s = getState();
    return restingHeight(byUid(uid), s.items, surfaces(entries(), s.items, planSurfaces(currentPlan())));
  };

  it('stands the vase on the table and the other on the floor', () => {
    expect(height('v1')).toBeCloseTo(17 / 12);
    expect(height('v2')).toBe(0);
  });
  it('carries the vase when the table is moved', () => {
    const floor = byUid('v2');
    actions.moveEntry('t1', 21, 11);
    expect(byUid('t1')).toMatchObject({ x: 21, y: 11 });
    expect(byUid('v1')).toMatchObject({ x: 21.5, y: 11, rot: 0 });
    expect(byUid('v2')).toBe(floor);
  });
  it('carries the vase when the table is nudged, in one undo step', () => {
    actions.select('t1');
    for (let i = 0; i < 3; i++) actions.nudgeSelected(0.5, 0);
    expect(byUid('t1').x).toBe(21.5);
    expect(byUid('v1').x).toBe(22);
    expect(getState().past).toHaveLength(1);
    actions.undo();
    expect(byUid('v1').x).toBe(20.5);
  });
  it('turns the vase with the table', () => {
    actions.select('t1');
    actions.rotateSelected(90);
    expect(byUid('t1').rot).toBe(90);
    expect(byUid('v1').x).toBeCloseTo(20);
    expect(byUid('v1').y).toBeCloseTo(9.5);
    expect(byUid('v1').rot).toBe(90);
    expect(height('v1')).toBeCloseTo(17 / 12);
    expect(byUid('v2')).toMatchObject({ x: 24, y: 10, rot: 0 });
  });
  it('moves a vase on its own without its table', () => {
    actions.moveEntry('v1', 21, 10.5);
    expect(byUid('v1')).toMatchObject({ x: 21, y: 10.5 });
    expect(byUid('t1')).toMatchObject({ x: 20, y: 10 });
  });
  it('does not pick up a vase the table is dragged across', () => {
    actions.beginGesture('t1');
    for (const x of [21, 22, 23, 24, 25, 26]) actions.moveEntry('t1', x, 10);
    actions.endGesture();
    expect(byUid('t1')).toMatchObject({ x: 26, y: 10 });
    expect(byUid('v1')).toMatchObject({ x: 26.5, y: 10 });
    expect(byUid('v2')).toMatchObject({ x: 24, y: 10 });
    expect(getState().past).toHaveLength(1);
    actions.undo();
    expect(byUid('t1')).toMatchObject({ x: 20, y: 10 });
    expect(byUid('v1')).toMatchObject({ x: 20.5, y: 10 });
  });
  it('leaves the vase on the original when an in-place copy is dragged off', () => {
    actions.select('t1');
    actions.beginGesture('t1');
    const copy = actions.duplicateSelected(true)!;
    for (const y of [11, 12, 13]) actions.moveEntry(copy.uid, 20, y, undefined, []);
    actions.endGesture();
    expect(byUid(copy.uid)).toMatchObject({ x: 20, y: 13 });
    expect(byUid('v1')).toMatchObject({ x: 20.5, y: 10 });
    expect(height('v1')).toBeCloseTo(17 / 12);
    expect(getState().past).toHaveLength(1);
    actions.undo();
    expect(entries().some((e) => e.uid === copy.uid)).toBe(false);
  });
  // The riders fixed for the piece named in beginGesture belong to that piece only: moving a
  // copy dragged off it in the same gesture must not take the original's vase along.
  it('does not hand the original\'s vase to a copy dragged in the same gesture', () => {
    actions.select('t1');
    actions.beginGesture('t1');
    const copy = actions.duplicateSelected(true)!;
    for (const y of [11, 12, 13]) actions.moveEntry(copy.uid, 20, y);
    actions.endGesture();
    expect(byUid('v1')).toMatchObject({ x: 20.5, y: 10 });
  });
  it('fixes what rides on a piece when it first moves in a gesture begun without naming it', () => {
    actions.beginGesture();
    // the table carries its own vase across the other one without scooping it up
    for (const x of [21, 22, 23, 24]) actions.moveEntry('t1', x, 10);
    actions.endGesture();
    expect(byUid('v1')).toMatchObject({ x: 24.5, y: 10 });
    expect(byUid('v2')).toMatchObject({ x: 24, y: 10 });
  });
  it('lifts a lamp standing on a desk when the desk is raised', () => {
    const desk = byItem('secretlab-magnus-pro');
    actions.addEntry({ uid: 'lamp', item: 'basic-table-lamp', x: desk.x + 1, y: desk.y, rot: 0 }, false);
    expect(height('lamp')).toBeCloseTo(29 / 12);
    actions.select(desk.uid);
    actions.setElev(10);
    expect(height('lamp')).toBeCloseTo(39 / 12);
    expect(byUid('lamp')).toMatchObject({ x: desk.x + 1, y: desk.y });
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

describe('room presets', () => {
  beforeEach(() => {
    store.setState({ presets: [], group: null, presetSave: null });
  });
  const living = () => entries().filter((e) => ['offerup-curved-boucle-sofa', 'ikea-stockholm-oval-walnut', 'tv-4k-led'].includes(e.item) && e.x < 27);

  it('saves what is in a room, and says so when the room is empty', () => {
    const p = actions.savePreset('  Lounge  ', 'living')!;
    expect(p.name).toBe('Lounge');
    expect(p.kind).toBe('room');
    expect(p.pieces.map((x) => x.item).sort()).toEqual(['ikea-stockholm-oval-walnut', 'offerup-curved-boucle-sofa', 'tv-4k-led']);
    expect(getState().presets).toHaveLength(1);
    expect(actions.savePreset('Nothing', 'laundry')).toBeNull();
    expect(getState().presets).toHaveLength(1);
  });

  it('saves the picked pieces with what rests on them', () => {
    const table = byItem('ikea-stockholm-oval-walnut');
    actions.addEntry({ uid: 'vase1', item: 'basic-vase', x: table.x, y: table.y, rot: 0 }, false);
    actions.selectMany([byItem('offerup-curved-boucle-sofa').uid, table.uid]);
    const p = actions.savePreset('Sofa and table', null)!;
    expect(p.kind).toBe('group');
    expect(p.pieces).toHaveLength(3);
    expect(p.pieces.find((x) => x.item === 'basic-vase')!.on).toBeGreaterThanOrEqual(0);
  });

  it('tries a preset in another plan as see-through pieces, then places it in one undo step', () => {
    const p = actions.savePreset('Lounge', 'living')!;
    actions.setPlan('sample-1bed');
    const before = entries().length;
    expect(actions.applyPreset(p.id, 'living')).toBe(true);
    const g = getState().group!;
    expect(g.fits).toHaveLength(4);
    expect(groupEntries()).toHaveLength(3);
    expect(entries()).toHaveLength(before);
    expect(actions.commitGroup()).toBe(3);
    expect(getState().group).toBeNull();
    expect(entries()).toHaveLength(before + 3);
    expect(getState().selection).toHaveLength(3);
    actions.undo();
    expect(entries()).toHaveLength(before);
  });

  it('drags and turns the group, judging it again each time', () => {
    const p = actions.savePreset('Lounge', 'living')!;
    actions.applyPreset(p.id, 'living');
    const start = groupEntries().map((e) => [e.x, e.y]);
    actions.moveGroup(1, -0.5);
    expect(groupEntries().map((e) => [e.x, e.y])).toEqual(start.map(([x, y]) => [x + 1, y - 0.5]));
    // dragged far off, everything sticks out of the room
    actions.moveGroup(40, 0);
    expect(getState().group!.report.problems).toBeGreaterThanOrEqual(3);
    actions.cycleGroupFit(1);
    const g = getState().group!;
    expect([g.index, g.dx, g.dy]).toEqual([1, 0, 0]);
    expect(g.report.problems).toBe(g.fits[1].problems);
  });

  it('can take away what is in the room when it is placed', () => {
    const p = actions.savePreset('Lounge', 'living')!;
    const old = living().map((e) => e.uid);
    actions.applyPreset(p.id, 'living', true);
    expect(getState().group!.replace.sort()).toEqual(old.sort());
    // with the old pieces out of the way, the room's own layout fits as it was
    expect(getState().group!.report.problems).toBe(0);
    actions.commitGroup();
    expect(entries()).toHaveLength(7);
    expect(entries().some((e) => old.includes(e.uid))).toBe(false);
    actions.undo();
    expect(entries().filter((e) => old.includes(e.uid))).toHaveLength(3);
  });

  it('lets go of the group when the plan changes, a piece is picked up, or it is cancelled', () => {
    const p = actions.savePreset('Lounge', 'living')!;
    actions.applyPreset(p.id, 'living');
    actions.setPlan('sample-1bed');
    expect(getState().group).toBeNull();
    actions.applyPreset(p.id, 'living');
    actions.setPlacing({ uid: 'x', item: 'basic-vase', x: 1, y: 1, rot: 0 });
    expect(getState().group).toBeNull();
    actions.setPlacing(null);
    actions.applyPreset(p.id, 'living');
    actions.cancelGroup();
    expect(getState().group).toBeNull();
    expect(actions.applyPreset('nope', 'living')).toBe(false);
  });

  it('renames and deletes presets', () => {
    const p = actions.savePreset('Lounge', 'living')!;
    actions.renamePreset(p.id, 'Den');
    expect(getState().presets[0].name).toBe('Den');
    actions.deletePreset(p.id);
    expect(getState().presets).toEqual([]);
  });
});

describe('saved presets', () => {
  it('keeps good presets and drops broken ones when loading', () => {
    const good = { id: 'p', name: 'P', kind: 'room', w: 10, d: 8, createdAt: 1, pieces: [{ item: 'a', x: 0, y: 0, rot: 0 }, { item: 'b', x: 1, y: 0, rot: 0, on: 7, walls: 'x' }] };
    const out = cleanPreset(good)!;
    expect(out.pieces[1]).toEqual({ item: 'b', x: 1, y: 0, rot: 0 });
    expect(cleanPreset({ ...good, w: 0 })).toBeNull();
    expect(cleanPreset({ ...good, pieces: [{ item: 'a', x: 'no', y: 0, rot: 0 }] })).toBeNull();
    expect(cleanPreset({ ...good, kind: 'weird' })!.kind).toBe('room');
  });
});
