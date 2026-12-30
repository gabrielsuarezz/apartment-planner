import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { dragBetween, entries, entry, open, screenPoint, state } from './helpers';
import type { Entry } from './helpers';

const select = (page: Page, uid: string | null) => page.evaluate((u) => (window as any).__app.actions.select(u), uid);
const itemField = <T>(page: Page, id: string, key: string): Promise<T> =>
  page.evaluate(([i, k]) => (window as any).__app.store.getState().items[i][k], [id, key]);
/** Height the 3D model of a placed piece is drawn at, in feet. */
const drawnAt = (page: Page, uid: string): Promise<number> =>
  page.evaluate((u) => (window as any).__planner.debug.placement.group.children.find((o: any) => o.userData.uid === u).position.y, uid);

test('swap a piece for another of its kind, flip through with the keys, and undo back to it', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const sofa = (await entries(page)).find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  await select(page, sofa.uid);
  await expect(page.locator('#swap-select')).toHaveValue(sofa.item);
  // the sofa is turned to face east, so its back is its west edge, and that edge stays put
  const back = async (e: Entry) => e.x - (await itemField<number>(page, e.item, 'd')) / 24;
  const backBefore = await back(sofa);

  await page.keyboard.press(']');
  let now = await entry(page, sofa.uid);
  expect(now.item).toBe('listing-green-boucle-sectional');
  await expect(page.locator('#swap-select')).toHaveValue('listing-green-boucle-sectional');
  expect(await back(now)).toBeCloseTo(backBefore, 4);
  expect(now.y).toBeCloseTo(sofa.y, 6);
  await page.keyboard.press(']');
  await page.keyboard.press(']');
  now = await entry(page, sofa.uid);
  expect(now.item).toBe('listing-brown-sleeper-sectional');
  expect(await back(now)).toBeCloseTo(backBefore, 4);
  await expect(page.locator('#toast')).toContainText('4 of 25');

  // quick swaps of one piece are one step: a single undo brings the original back to its spot
  await page.keyboard.press('Control+z');
  expect(await entry(page, sofa.uid)).toMatchObject({ item: sofa.item, x: sofa.x, y: sofa.y, rot: sofa.rot });

  await page.locator('#swap-select').selectOption('basic-sectional-left');
  expect((await entry(page, sofa.uid)).item).toBe('basic-sectional-left');
  expect(problems).toEqual([]);
});

test('a vase on the coffee table rides along when the table is dragged, at the height of its top', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const table = (await entries(page)).find((e) => e.item === 'ikea-stockholm-oval-walnut')!;
  const top = (await itemField<number>(page, table.item, 'h')) / 12;
  // the oval table is turned to run north to south; the vase stands near its north end
  await page.evaluate(([x, y]) => (window as any).__app.actions.addEntry({ uid: 'vase1', item: 'basic-vase', x, y: y - 1.2, rot: 0 }, false), [table.x, table.y]);
  await select(page, null);
  await page.waitForTimeout(600);
  expect(await drawnAt(page, 'vase1')).toBeCloseTo(top, 2);

  await dragBetween(page, await screenPoint(page, table.x, table.y + 0.9, top), await screenPoint(page, table.x - 1.5, table.y + 2.4, top));
  const t2 = await entry(page, table.uid);
  const v2 = await entry(page, 'vase1');
  expect(t2.x).toBeLessThan(table.x - 1);
  expect(v2.x).toBeCloseTo(t2.x, 6);
  expect(v2.y).toBeCloseTo(t2.y - 1.2, 6);
  await page.waitForTimeout(700);
  expect(await drawnAt(page, 'vase1')).toBeCloseTo(top, 2);

  await page.keyboard.press('Control+z');
  expect(await entry(page, 'vase1')).toMatchObject({ x: table.x, y: table.y - 1.2 });
  expect(await entry(page, table.uid)).toMatchObject({ x: table.x, y: table.y });
  expect(problems).toEqual([]);
});

test('a vase picked from the catalog lands on the table under the pointer', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&tray=0');
  const table = (await entries(page)).find((e) => e.item === 'ikea-stockholm-oval-walnut')!;
  const top = (await itemField<number>(page, table.item, 'h')) / 12;
  await page.evaluate(() => (window as any).__planner.beginPlacing('basic-vase-flowers', true));
  const spot = await screenPoint(page, table.x, table.y + 1.5, top);
  await page.mouse.move(spot.x - 30, spot.y - 30);
  await page.mouse.move(spot.x, spot.y, { steps: 4 });
  await page.mouse.click(spot.x, spot.y);
  const placed = (await entries(page)).find((e) => e.item === 'basic-vase-flowers')!;
  expect(placed).toBeDefined();
  expect(Math.abs(placed.x - table.x)).toBeLessThan(0.3);
  expect(Math.abs(placed.y - (table.y + 1.5))).toBeLessThan(0.3);
  await expect(page.locator('#item-card .ic-ft')).toContainText('Sits on the');
  await page.waitForTimeout(700);
  expect(await drawnAt(page, placed.uid)).toBeCloseTo(top, 2);
  expect(problems).toEqual([]);
});

test('Ctrl+D and Alt-drag make copies, each undone in one step', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const before = await entries(page);
  const bed = before.find((e) => e.item === 'cb2-drommen-queen')!;
  await select(page, bed.uid);
  await page.keyboard.press('Control+d');
  let now = await entries(page);
  expect(now).toHaveLength(before.length + 1);
  const copy = now[now.length - 1];
  expect(copy).toMatchObject({ item: bed.item, rot: bed.rot });
  expect(copy.x).toBeCloseTo(bed.x + 1, 6);
  expect(copy.y).toBeCloseTo(bed.y + 1, 6);
  expect(await state(page, 'selected')).toBe(copy.uid);
  await page.keyboard.press('Control+z');
  expect(await entries(page)).toHaveLength(before.length);

  // Alt-drag the coffee table: a copy goes where the pointer goes and the original stays
  const table = before.find((e) => e.item === 'ikea-stockholm-oval-walnut')!;
  await select(page, null);
  await page.keyboard.down('Alt');
  await dragBetween(page, await screenPoint(page, table.x, table.y, 1.3), await screenPoint(page, table.x - 1.5, table.y - 2.5, 1.3));
  await page.keyboard.up('Alt');
  now = await entries(page);
  expect(now).toHaveLength(before.length + 1);
  expect(await entry(page, table.uid)).toMatchObject({ x: table.x, y: table.y });
  const dragged = now[now.length - 1];
  expect(dragged.item).toBe(table.item);
  expect(dragged.y).toBeLessThan(table.y - 2);
  await page.keyboard.press('Control+z');
  expect(await entries(page)).toHaveLength(before.length);
  expect(problems).toEqual([]);
});

test('dragging the round handle turns the selected piece to face the pointer', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const table = (await entries(page)).find((e) => e.item === 'ikea-stockholm-oval-walnut')!;
  await select(page, table.uid);
  await page.waitForTimeout(300);
  const knob = await page.evaluate(() => {
    const k = (window as any).__planner.debug.placement.knob;
    return { x: k.position.x, y: k.position.z, h: k.position.y, shown: k.parent.visible };
  });
  expect(knob.shown).toBe(true);
  // the table faces east; swing the handle round to its south side
  await dragBetween(page, await screenPoint(page, knob.x, knob.y, knob.h), await screenPoint(page, table.x, table.y + 3.5), 12);
  expect((await entry(page, table.uid)).rot).toBe(0);
  await page.keyboard.press('Control+z');
  expect((await entry(page, table.uid)).rot).toBe(table.rot);
  expect(problems).toEqual([]);
});

test('pieces light up under the pointer and stay outlined while selected', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&tray=0');
  const bed = (await entries(page)).find((e) => e.item === 'cb2-drommen-queen')!;
  const lit = () => page.evaluate(() => {
    const h = (window as any).__planner.debug.placement.highlights();
    return { selected: h.selected.map((o: any) => o.userData.uid), hover: h.hover.map((o: any) => o.userData.uid) };
  });
  const over = await screenPoint(page, bed.x, bed.y, 1.8);
  await page.mouse.move(over.x - 40, over.y);
  await page.mouse.move(over.x, over.y, { steps: 3 });
  await expect.poll(lit).toEqual({ selected: [], hover: [bed.uid] });
  await select(page, bed.uid);
  await expect.poll(lit).toEqual({ selected: [bed.uid], hover: [] });
  expect(problems).toEqual([]);
});

test('upper cabinets hide with a wall cut low and in the floor plan', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&walls=down&tray=0');
  const hung = (): Promise<boolean[]> => page.evaluate(() =>
    (window as any).__planner.debug.apt.walls.filter((w: any) => w.hung.children.length).map((w: any) => w.hung.visible));
  expect((await hung()).length).toBeGreaterThan(0);
  expect((await hung()).every((v) => !v)).toBe(true);
  await page.locator('#walls-up').click();
  await expect.poll(async () => (await hung()).every((v) => v)).toBe(true);
  await page.locator('#mode-plan').click();
  await expect.poll(async () => (await hung()).every((v) => !v)).toBe(true);
  await page.locator('#mode-walk').click();
  await expect.poll(async () => (await hung()).every((v) => v)).toBe(true);
  expect(problems).toEqual([]);
});

test('walking: a click hands the mouse to the view without opening anything or erroring', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=walk&tray=0');
  const doors = () => page.evaluate(() => (window as any).__planner.debug.apt.doors.map((d: any) => d.open));
  const yaw = () => page.evaluate(() => (window as any).__planner.debug.cameras.walkCam.rotation.y as number);
  const before = await doors();
  const box = (await page.locator('#stage canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(200);
  const turnedFrom = await yaw();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, { steps: 6 });
  await page.waitForTimeout(400);
  expect(await doors()).toEqual(before);
  // when the browser grants the mouse, moving it turns the view with no button held
  const locked = await page.evaluate(() => document.pointerLockElement === (window as any).__planner.debug.renderer.domElement);
  if (locked) expect(Math.abs((await yaw()) - turnedFrom)).toBeGreaterThan(0.1);
  await page.keyboard.press('Escape');
  expect(problems).toEqual([]);
});

test('a coarser grid makes a dragged piece land on whole feet', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const bed = (await entries(page)).find((e) => e.item === 'cb2-drommen-queen')!;
  await page.locator('#grid-select').selectOption('12');
  // a spot in the open, where the only line to match is the coffee table's center at y = 15
  await dragBetween(page, await screenPoint(page, bed.x, bed.y, 1.5), await screenPoint(page, bed.x - 2.3, bed.y - 1.1, 1.5));
  let moved = await entry(page, bed.uid);
  expect(moved.x).not.toBe(bed.x);
  expect(Math.abs(moved.x - Math.round(moved.x))).toBeLessThan(1e-9);
  expect(Math.abs(moved.y - Math.round(moved.y))).toBeLessThan(1e-9);

  // holding Alt while moving places it freely, to the inch
  const from = await screenPoint(page, moved.x, moved.y, 1.5), to = await screenPoint(page, moved.x - 0.62, moved.y + 0.41, 1.5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.keyboard.down('Alt');
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  const free = await entry(page, bed.uid);
  expect(free.x - moved.x).toBeCloseTo(-0.62, 1);
  expect(Math.abs(free.x * 12 - Math.round(free.x * 12))).toBeLessThan(1e-6);
  expect(problems).toEqual([]);
});

test('Shift+click picks several pieces; dragging one moves them all and R turns them together', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const all = await entries(page);
  const sofa = all.find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  const table = all.find((e) => e.item === 'ikea-stockholm-oval-walnut')!;
  const sofaAt = await screenPoint(page, sofa.x, sofa.y, 1.2), tableAt = await screenPoint(page, table.x, table.y + 1.5, 1.3);
  await page.mouse.click(sofaAt.x, sofaAt.y);
  await page.keyboard.down('Shift');
  await page.mouse.click(tableAt.x, tableAt.y);
  await page.keyboard.up('Shift');
  expect(await state(page, 'selection')).toEqual([sofa.uid, table.uid]);
  await expect(page.locator('#item-card .ic-name')).toHaveText('2 pieces');

  await dragBetween(page, tableAt, await screenPoint(page, table.x + 1, table.y + 3, 1.3));
  const s2 = await entry(page, sofa.uid), t2 = await entry(page, table.uid);
  expect(t2.y - table.y).toBeGreaterThan(1);
  expect(s2.x - sofa.x).toBeCloseTo(t2.x - table.x, 6);
  expect(s2.y - sofa.y).toBeCloseTo(t2.y - table.y, 6);
  expect(await state(page, 'selection')).toEqual([sofa.uid, table.uid]);

  await page.keyboard.press('r');
  const s3 = await entry(page, sofa.uid), t3 = await entry(page, table.uid);
  expect(s3.rot).not.toBe(s2.rot);
  // turning together keeps the distance between them
  expect(Math.hypot(s3.x - t3.x, s3.y - t3.y)).toBeCloseTo(Math.hypot(s2.x - t2.x, s2.y - t2.y), 6);

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await entry(page, sofa.uid)).toMatchObject({ x: sofa.x, y: sofa.y, rot: sofa.rot });
  expect(await entry(page, table.uid)).toMatchObject({ x: table.x, y: table.y, rot: table.rot });

  // a click on one of them, without dragging, picks just that one
  await page.mouse.click(sofaAt.x, sofaAt.y);
  expect(await state(page, 'selection')).toEqual([sofa.uid]);
  expect(problems).toEqual([]);
});

test('Shift-drag on the floor boxes pieces in; Ctrl+A picks all and Delete removes them in one step', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const all = await entries(page);
  const sofa = all.find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  const table = all.find((e) => e.item === 'ikea-stockholm-oval-walnut')!;
  // from an empty corner of the living room, across the sofa and the coffee table
  const from = await screenPoint(page, 15.6, 9.0), to = await screenPoint(page, 23.5, 20.5);
  await page.keyboard.down('Shift');
  await dragBetween(page, from, to);
  await page.keyboard.up('Shift');
  const picked = await state<string[]>(page, 'selection');
  expect(picked).toContain(sofa.uid);
  expect(picked).toContain(table.uid);
  expect(picked).toHaveLength(2);
  await expect(page.locator('.pick-box')).toHaveCount(0);

  await page.keyboard.press('Control+a');
  expect(await state<string[]>(page, 'selection')).toHaveLength(all.length);
  await page.keyboard.press('Delete');
  expect(await entries(page)).toHaveLength(0);
  await page.keyboard.press('Control+z');
  expect(await entries(page)).toHaveLength(all.length);
  await page.keyboard.press('Escape');
  expect(await state<string[]>(page, 'selection')).toEqual([]);
  expect(problems).toEqual([]);
});

test('the sound switch remembers its setting', async ({ page }) => {
  await open(page, 'view=overview&tray=0');
  await expect(page.locator('#sound-btn')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#sound-btn').click();
  await expect(page.locator('#sound-btn')).toHaveText('Sound off');
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__planner);
  await expect(page.locator('#sound-btn')).toHaveAttribute('aria-pressed', 'false');
});

test('recolor the parts of a piece from the card, undo it, and put it back', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const sofa = (await entries(page)).find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  await select(page, sofa.uid);
  // the real sofa is a hand-built model with its own finish, so it has no custom colors
  await expect(page.locator('.ic-colors')).toHaveCount(0);
  await page.locator('#swap-select').selectOption('basic-sofa-3');
  const colors = page.locator('.ic-colors');
  await expect(colors).toHaveAttribute('open', '');

  await colors.getByRole('group', { name: 'Upholstery' }).getByRole('button', { name: 'Mustard' }).click();
  await colors.getByRole('group', { name: 'Upholstery' }).getByLabel('Upholstery material').selectOption('velvet');
  await colors.getByRole('group', { name: 'Legs' }).getByRole('button', { name: 'Rosewood' }).click();
  expect((await entry(page, sofa.uid)).colors).toEqual({ body: 'fabric:#c9952e:velvet', legs: 'wood:rosewood' });
  await expect(colors.getByRole('group', { name: 'Legs' }).locator('.cp-name')).toHaveText('Rosewood');

  await page.keyboard.press('Control+z');
  expect((await entry(page, sofa.uid)).colors).toEqual({ body: 'fabric:#c9952e:velvet' });
  await page.locator('#colors-reset').click();
  expect((await entry(page, sofa.uid)).colors).toBeUndefined();
  expect(problems).toEqual([]);
});

test('a listing can be laid out both ways, pulled out, and recolored', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const sofa = (await entries(page)).find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  await select(page, sofa.uid);

  await page.locator('#swap-select').selectOption('listing-rtg-east-side-chaise-teal');
  const layout = page.getByRole('group', { name: 'Layout' });
  await expect(layout.getByRole('button', { name: 'Chaise left' })).toHaveAttribute('aria-pressed', 'true');
  await layout.getByRole('button', { name: 'Chaise right' }).click();
  expect(await entry(page, sofa.uid)).toMatchObject({ item: 'listing-rtg-east-side-chaise-teal', variant: 'right' });
  await expect(layout.getByRole('button', { name: 'Chaise right' })).toHaveAttribute('aria-pressed', 'true');

  await page.locator('#swap-select').selectOption('listing-brown-sleeper-sectional');
  await page.getByRole('group', { name: 'Bed' }).getByRole('button', { name: 'Pulled out' }).click();
  expect((await entry(page, sofa.uid)).variant).toBe('open');
  await expect(page.getByRole('group', { name: 'Upholstery' })).toBeVisible();
  expect(problems).toEqual([]);
});
