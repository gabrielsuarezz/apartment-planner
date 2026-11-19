import { expect, test } from '@playwright/test';
import { entries, open, screenPoint, state } from './helpers';

test('photo mode hides the interface, saves a PNG named after the plan, and Esc brings it back', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&light=sunset&tray=0');
  const sofa = (await entries(page)).find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  await page.evaluate((u) => (window as any).__app.actions.select(u), sofa.uid);

  await page.locator('#photo-btn').click();
  await expect(page.locator('#photo-bar')).toBeVisible();
  for (const sel of ['.tools', '.side', '#item-card', '.topright .light', '#hint']) await expect(page.locator(sel).first()).toBeHidden();
  expect(await state(page, 'selected')).toBeNull();

  // a click on a piece only frames the view; nothing gets picked
  const at = await screenPoint(page, sofa.x, sofa.y, 1);
  await page.mouse.click(at.x, at.y);
  expect(await state(page, 'selected')).toBeNull();

  const download = page.waitForEvent('download');
  await page.locator('#photo-save').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^portofino-place-b1-main-\d{4}-\d{2}-\d{2}\.png$/);
  const path = await file.path();
  const fs = await import('node:fs');
  const head = fs.readFileSync(path).subarray(0, 24);
  // a PNG, twice the 1440 x 900 window
  expect(head.subarray(1, 4).toString()).toBe('PNG');
  expect([head.readUInt32BE(16), head.readUInt32BE(20)]).toEqual([2880, 1800]);
  await expect(page.locator('#toast')).toContainText('Saved portofino-place-b1-main');

  await page.keyboard.press('Escape');
  await expect(page.locator('#photo-bar')).toBeHidden();
  await expect(page.locator('.tools')).toBeVisible();
  expect(problems).toEqual([]);
});
