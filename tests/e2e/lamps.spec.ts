import { expect, test } from '@playwright/test';
import { open } from './helpers';

const pool = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const p = (window as any).__planner.debug;
    return {
      live: p.lampPool.live,
      lit: p.lampPool.lit().map((l: any) => ({ uid: l.uid, x: l.x, y: l.y, z: l.z })),
      on: p.lampPool.lights.filter((l: any) => l.visible && l.intensity > 0).length,
      programs: p.renderer.info.programs.length
    };
  });

test('lamps light up at night from a fixed pool of lights, which follow them without recompiling', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&light=midday&tray=0&hq=1');
  await page.evaluate(() => {
    const a = (window as any).__app.actions;
    a.addEntry({ uid: 'lamp1', item: 'basic-floor-lamp', x: 16, y: 11, rot: 0 }, false);
    a.addEntry({ uid: 'lamp2', item: 'basic-table-lamp', x: 7.6, y: 2.615, rot: 0 }, false);
    a.addEntry({ uid: 'pend1', item: 'basic-pendant-dome', x: 21.5, y: 15, rot: 0 }, false);
    a.select(null);
  });
  await page.waitForTimeout(400);
  expect((await pool(page)).live).toBe(0);

  await page.locator('#time-night').click();
  await page.waitForTimeout(600);
  let p = await pool(page);
  expect(p.live).toBe(6);
  expect(p.on).toBe(3);
  expect(p.lit.map((l) => l.uid).sort()).toEqual(['lamp1', 'lamp2', 'pend1']);
  // the table lamp stands on the desk, so its light is higher than the lamp alone
  expect(p.lit.find((l) => l.uid === 'lamp2')!.z).toBeGreaterThan(2.4 + 1);

  // moving a lamp moves its light, and the number of shader programs stays the same
  const programs = p.programs;
  await page.evaluate(() => (window as any).__app.actions.moveEntry('lamp1', 18, 12));
  await page.evaluate(() => { const c = (window as any).__planner.debug.cameras.persp; c.position.x += 5; (window as any).__planner.focusRoom('living'); });
  await page.waitForTimeout(1500);
  p = await pool(page);
  expect(p.lit.find((l) => l.uid === 'lamp1')).toMatchObject({ x: 18, y: 12 });
  expect(p.programs).toBe(programs);

  // standard quality uses a smaller pool
  await page.locator('#hq-btn').click();
  await page.waitForTimeout(400);
  expect((await pool(page)).live).toBe(3);

  await page.locator('#time-sunset').click();
  await page.waitForTimeout(400);
  p = await pool(page);
  expect(p.live).toBe(0);
  expect(p.on).toBe(0);
  expect(problems).toEqual([]);
});
