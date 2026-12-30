import { expect, test } from '@playwright/test';
import { entries, open } from './helpers';

test('the shopping list totals the real pieces, follows status changes, and copies as text', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const problems = await open(page, 'fresh=1&view=plan&tray=0');
  // one stand-in, which is listed apart with no price
  await page.evaluate(() => (window as any).__app.actions.addEntry({ uid: 'lamp1', item: 'basic-floor-lamp', x: 16, y: 11, rot: 0 }, false));

  await page.locator('#shop-btn').click();
  const list = page.getByRole('dialog', { name: 'Shopping list' });
  await expect(list).toBeVisible();
  // the bed $899, sofa $850, desk $799 and coffee table $449.99 have prices; the rest do not
  await expect(page.locator('#sl-all')).toHaveText('$2,997.99');
  await expect(page.locator('#sl-bought')).toHaveText('$0');
  await expect(page.locator('#sl-tobuy')).toHaveText('$2,997.99');
  await expect(page.locator('#sl-real > li')).toHaveCount(7);
  await expect(page.locator('#sl-stand')).toContainText('Floor lamp');
  await expect(page.locator('#sl-real')).not.toContainText('Floor lamp');

  await list.getByRole('combobox', { name: 'Status of Drommen Queen Bed' }).selectOption('bought');
  await expect(page.locator('#sl-bought')).toHaveText('$899');
  await expect(page.locator('#sl-tobuy')).toHaveText('$2,098.99');
  expect(await page.evaluate(() => (window as any).__app.store.getState().items['cb2-drommen-queen'].status)).toBe('bought');

  await page.locator('#sl-copy').click();
  await expect(page.locator('#toast')).toContainText('Copied');
  // the system clipboard may hand back Windows line endings
  const text = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  expect(text).toContain('Shopping list: Portofino Place B1 · Main');
  expect(text).toContain('Bought\n- Drommen Queen Bed: $899');
  expect(text).toContain('- Floor lamp');
  expect(text).toContain('Total $2,997.99 · bought $899 · still to buy $2,098.99');

  // when the browser refuses, the text is shown to copy by hand
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); });
  await page.locator('#sl-copy').click();
  await expect(page.locator('#sl-text')).toHaveValue(/Total \$2,997\.99/);

  // keys pressed in the dialog leave the furniture alone
  const sofa = (await entries(page)).find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  await page.evaluate((u) => (window as any).__app.actions.select(u), sofa.uid);
  await page.locator('#sl-copy').focus();
  await page.keyboard.press('r');
  await page.keyboard.press('Delete');
  expect((await entries(page)).find((e) => e.uid === sofa.uid)).toMatchObject({ rot: sofa.rot });

  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  expect(problems).toEqual([]);
});
