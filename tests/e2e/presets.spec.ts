import { expect, test } from '@playwright/test';
import { dragBetween, entries, open, screenPoint, state } from './helpers';

const group = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const g = (window as any).__app.store.getState().group;
    return g && { index: g.index, dx: g.dx, dy: g.dy, count: g.fits[g.index].entries.length, first: g.fits[g.index].entries[0] };
  });

test('save a room as a preset in B1, try it in the sample plan, turn it, drag it, place it, and keep it after a reload', async ({ page }) => {
  // not fresh: the preset must be saved on the device (each test starts with empty storage)
  const problems = await open(page, 'view=plan&tray=0&plan=portofino-b1');

  await page.getByRole('button', { name: 'Save the Living Room as a preset' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save as a preset' });
  await expect(dialog).toContainText('3 pieces from the Living Room');
  await page.locator('#preset-name').fill('Our living room');
  await dialog.getByRole('button', { name: 'Save preset' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#preset-list li')).toHaveCount(1);
  await expect(page.locator('#preset-list')).toContainText('Our living room');

  await page.locator('#plan-select').selectOption('sample-1bed');
  await page.waitForTimeout(1500);
  const before = (await entries(page)).length;

  await page.locator('#preset-list').getByRole('button', { name: 'Try in a room' }).click();
  await expect(page.locator('#preset-room')).toHaveValue('living');
  await expect(page.locator('#preset-replace')).toBeChecked();
  await page.getByRole('button', { name: 'Try it' }).click();
  await expect(page.locator('#item-card')).toContainText('Trying in the Living Room');
  await expect(page.locator('#preset-turn')).toContainText('option 1 of 4');
  expect((await entries(page)).length).toBe(before);

  await page.keyboard.press('r');
  await expect(page.locator('#preset-turn')).toContainText('option 2 of 4');
  await page.locator('#preset-next').click();
  await expect(page.locator('#preset-turn')).toContainText('option 3 of 4');
  await page.keyboard.press('Shift+R');
  await page.keyboard.press('Shift+R');
  await expect(page.locator('#preset-turn')).toContainText('option 1 of 4');

  // wait for the camera to settle on the room, then drag the group by one of its pieces
  await page.waitForTimeout(900);
  const g0 = (await group(page))!;
  const from = await screenPoint(page, g0.first.x, g0.first.y, 0.5);
  const to = await screenPoint(page, g0.first.x + 1, g0.first.y + 0.5, 0.5);
  await dragBetween(page, from, to);
  const g1 = (await group(page))!;
  expect(g1.dx).toBeCloseTo(1, 0);
  expect(g1.dy).toBeCloseTo(0.5, 0);
  expect((await entries(page)).length).toBe(before);

  await page.keyboard.press('Enter');
  expect(await state(page, 'group')).toBeNull();
  // the preset's 3 pieces replace the 3 that were in the room
  const placed = await entries(page);
  expect(placed.length).toBe(before);
  // the dragged piece is placed where the drag left it
  expect(placed.some((e) => Math.abs(e.x - (g1.first.x + g1.dx)) < 1e-3 && Math.abs(e.y - (g1.first.y + g1.dy)) < 1e-3)).toBe(true);
  await page.keyboard.press('Control+z');
  expect((await entries(page)).length).toBe(before);

  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForFunction(() => (window as any).__app?.store.getState().ready);
  await expect(page.locator('#preset-list li')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('save picked pieces from their card, and Esc lets a tried preset go', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  const all = await entries(page);
  const sofa = all.find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  const table = all.find((e) => e.item === 'ikea-stockholm-oval-walnut')!;
  await page.evaluate((ids) => (window as any).__app.actions.selectMany(ids), [sofa.uid, table.uid]);
  await page.locator('#save-preset-btn').click();
  await expect(page.getByRole('dialog')).toContainText('2 pieces picked together');
  await page.keyboard.press('Enter');
  await expect(page.locator('#preset-list li')).toHaveCount(1);

  await page.locator('#preset-list').getByRole('button', { name: 'Try in a room' }).click();
  await page.locator('#preset-room').selectOption('bed1');
  await page.getByRole('button', { name: 'Try it' }).click();
  await expect(page.locator('#item-card')).toContainText('Trying in the Guest Bedroom');
  await page.keyboard.press('Escape');
  await expect(page.locator('#item-card')).toBeHidden();
  expect(await state(page, 'group')).toBeNull();
  expect((await entries(page)).length).toBe(all.length);
  expect(problems).toEqual([]);
});
