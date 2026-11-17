import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/* The page exposes two handles for tests: window.__app (store and actions) and
   window.__planner (the 3D engine). */

interface Entry { uid: string; item: string; x: number; y: number; rot: number; size?: string | number }

const entries = (page: Page): Promise<Entry[]> =>
  page.evaluate(() => {
    const s = (window as any).__app.store.getState();
    return s.layouts[s.layoutId].entries;
  });

const state = <T>(page: Page, key: string): Promise<T> =>
  page.evaluate((k) => (window as any).__app.store.getState()[k], key);

/** Screen position of a point in the plan, at a height in feet, for the camera in use. */
const screenPoint = (page: Page, x: number, y: number, height = 0): Promise<{ x: number; y: number }> =>
  page.evaluate(([px, py, h]) => {
    const p = (window as any).__planner;
    const mode = (window as any).__app.store.getState().mode;
    const cam = mode === 'plan' ? p.debug.cameras.ortho : mode === 'walk' ? p.debug.cameras.walkCam : p.debug.cameras.persp;
    cam.updateMatrixWorld();
    const v = cam.position.clone().set(px, h, py).project(cam);
    const r = p.debug.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  }, [x, y, height]);

async function open(page: Page, query: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('/?' + query);
  await page.waitForSelector('#stage canvas');
  await page.waitForFunction(() => !!(window as any).__planner);
  await page.waitForTimeout(1500);
  return problems;
}

test('every plan boots in every view without errors', async ({ page }) => {
  for (const plan of ['portofino-b1', 'sample-1bed']) {
    for (const view of ['overview', 'plan', 'walk']) {
      const problems = await open(page, `fresh=1&plan=${plan}&view=${view}&tray=0`);
      expect(problems, `${plan} ${view}`).toEqual([]);
      await expect(page.locator('#boot-error')).toHaveCount(0);
      expect((await entries(page)).length).toBeGreaterThan(0);
    }
  }
});

test('place a piece from the tray, then undo and redo it', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=1');
  const before = (await entries(page)).length;

  await page.locator('.ct-item', { hasText: 'STOCKHOLM' }).click();
  await expect.poll(() => state(page, 'placing')).not.toBeNull();
  // A clear patch of living-room floor that the open tray does not cover.
  const spot = await screenPoint(page, 22, 10.5);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.click(spot.x, spot.y);

  const after = await entries(page);
  expect(after).toHaveLength(before + 1);
  const placed = after[after.length - 1];
  expect(placed.item).toBe('ikea-stockholm-oval-walnut');
  expect(Math.abs(placed.x - 22)).toBeLessThan(0.6);
  expect(Math.abs(placed.y - 10.5)).toBeLessThan(0.6);
  await expect(page.locator('#item-card')).toBeVisible();

  await page.locator('#undo-btn').click();
  expect(await entries(page)).toHaveLength(before);
  await page.locator('#redo-btn').click();
  expect(await entries(page)).toHaveLength(before + 1);
  expect(problems).toEqual([]);
});

test('drag a piece, rotate and nudge it with the keyboard, and undo each step', async ({ page }) => {
  await open(page, 'fresh=1&view=plan&tray=0');
  const bed = (await entries(page)).find((e) => e.item === 'cb2-drommen-queen')!;

  const from = await screenPoint(page, bed.x, bed.y, 1.5);
  const to = await screenPoint(page, bed.x - 2, bed.y + 1.5, 1.5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();

  let moved = (await entries(page)).find((e) => e.uid === bed.uid)!;
  expect(moved.x).toBeLessThan(bed.x - 1);
  expect(moved.y).toBeGreaterThan(bed.y + 0.8);
  expect(await state(page, 'selected')).toBe(bed.uid);
  expect(await state<unknown[]>(page, 'past')).toHaveLength(1);

  await page.keyboard.press('r');
  moved = (await entries(page)).find((e) => e.uid === bed.uid)!;
  expect(moved.rot).toBe(0);
  await page.keyboard.press('ArrowRight');
  const nudged = (await entries(page)).find((e) => e.uid === bed.uid)!;
  expect(nudged.x).toBeCloseTo(moved.x + 1 / 12, 4);

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  const restored = (await entries(page)).find((e) => e.uid === bed.uid)!;
  expect(restored).toMatchObject({ x: bed.x, y: bed.y, rot: bed.rot });

  await page.keyboard.press('Control+Shift+z');
  expect((await entries(page)).find((e) => e.uid === bed.uid)!.x).toBeLessThan(bed.x - 1);
});

test('switch plans and layouts from the panel', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&tray=0');
  expect(await entries(page)).toHaveLength(7);

  await page.locator('#plan-select').selectOption('sample-1bed');
  await page.waitForTimeout(1200);
  expect(await entries(page)).toHaveLength(4);
  await expect(page.locator('#plan-name')).toHaveText('One-bed');
  await expect(page.locator('#room-list li')).toHaveCount(6);

  await page.getByRole('button', { name: 'New layout' }).click();
  await page.locator('#layout-name').fill('Idea B');
  await page.getByRole('button', { name: 'Empty' }).click();
  expect(await entries(page)).toHaveLength(0);
  await expect(page.locator('#layout-select option')).toHaveCount(2);

  await page.locator('#layout-select').selectOption({ label: 'Main' });
  expect(await entries(page)).toHaveLength(4);

  await page.locator('#plan-select').selectOption('portofino-b1');
  await page.waitForTimeout(1200);
  expect(await entries(page)).toHaveLength(7);
  expect(problems).toEqual([]);
});

test('an arrangement survives a reload', async ({ page }) => {
  await open(page, 'view=plan&tray=0');
  const sofa = (await entries(page)).find((e) => e.item === 'offerup-curved-boucle-sofa')!;
  await page.evaluate((uid) => {
    const { actions } = (window as any).__app;
    actions.select(uid);
    actions.rotateSelected(90);
  }, sofa.uid);
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__planner);
  const after = (await entries(page)).find((e) => e.uid === sofa.uid);
  expect(after).toBeDefined();
  expect(after!.rot).not.toBe(sofa.rot);
});

test('add a piece of your own, place it, and find it again after a reload', async ({ page }) => {
  const problems = await open(page, 'view=plan&tray=1');
  await page.getByRole('button', { name: 'Add your own' }).click();
  await page.locator('#pe-type').selectOption('dresser');
  await page.getByRole('button', { name: 'Add and place it' }).click();
  await expect(page.getByRole('alert')).toContainText('name');
  await page.locator('#pe-name').fill('Test dresser');
  await page.locator('#pe-w').fill('55');
  await page.getByRole('button', { name: 'Add and place it' }).click();
  await expect.poll(() => state(page, 'placing')).not.toBeNull();

  const spot = await screenPoint(page, 22, 10.5);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.click(spot.x, spot.y);
  expect((await entries(page)).some((e) => e.item === 'own-test-dresser')).toBe(true);
  await expect(page.locator('#item-card .ic-name')).toHaveText('Test dresser');
  await expect(page.locator('#item-card .ic-dims')).toContainText('55"');
  await expect(page.locator('.ct-item[data-item="own-test-dresser"]')).toBeVisible();

  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__planner);
  const ids = await page.evaluate(() => Object.keys((window as any).__app.store.getState().items));
  expect(ids).toContain('own-test-dresser');
  expect((await entries(page)).some((e) => e.item === 'own-test-dresser')).toBe(true);
  expect(problems).toEqual([]);
});

test('recolor and resize a stand-in from its card', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=1');
  await page.locator('#catalog-search').fill('sofa, 3');
  await page.locator('.ct-item[data-item="basic-sofa-3"]').click();
  await expect.poll(() => state(page, 'placing')).not.toBeNull();
  const spot = await screenPoint(page, 22, 10.5);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.click(spot.x, spot.y);
  const sofa = (await entries(page)).find((e) => e.item === 'basic-sofa-3')!;
  expect(sofa).toBeDefined();
  await expect(page.locator('#item-card .ic-trust')).toHaveText('Typical size');

  await page.locator('#item-card').getByRole('button', { name: 'Navy' }).click();
  expect((await entries(page)).find((e) => e.uid === sofa.uid)).toMatchObject({ variant: 'navy' });

  await page.getByRole('button', { name: 'Change size' }).click();
  await page.locator('#size-w').fill('90');
  await page.getByRole('button', { name: 'Save size' }).click();
  await expect(page.locator('#item-card .ic-trust')).toHaveText('Size edited by you');
  await expect(page.locator('#item-card .ic-dims')).toContainText('90"');
  await page.getByRole('button', { name: /^Restore/ }).click();
  await expect(page.locator('#item-card .ic-trust')).toHaveText('Typical size');
  await expect(page.locator('#item-card .ic-dims')).toContainText('84"');
  expect(problems).toEqual([]);
});

test('wall art snaps to the nearest wall and faces the room', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=plan&tray=1');
  await page.locator('#catalog-search').fill('wall art, 18');
  await page.locator('.ct-item[data-item="basic-art-small"]').click();
  await expect.poll(() => state(page, 'placing')).not.toBeNull();

  // just inside the living room's east wall (centerline x = 27, face at 26.81)
  const nearEast = await screenPoint(page, 26.2, 11.5);
  await page.mouse.move(nearEast.x, nearEast.y);
  await page.mouse.click(nearEast.x, nearEast.y);
  let art = (await entries(page)).find((e) => e.item === 'basic-art-small')!;
  expect(art.rot).toBeCloseTo(-90, 1);
  expect(art.x).toBeGreaterThan(26.7);
  expect(art.x).toBeLessThan(26.81);
  await expect(page.locator('#item-card .ic-warn')).toHaveCount(0);

  // drag it toward the slider wall on the north side of the room (face at y = 8.335)
  const from = await screenPoint(page, art.x, art.y, 4.75);
  const to = await screenPoint(page, 25.2, 9.0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
  art = (await entries(page)).find((e) => e.item === 'basic-art-small')!;
  expect(art.rot).toBeCloseTo(0, 1);
  expect(art.y).toBeGreaterThan(8.33);
  expect(art.y).toBeLessThan(8.5);
  expect(problems).toEqual([]);
});

test('walls stand up, cut low, or follow the camera', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&tray=0');
  /** One letter per outside wall: U at full height, d cut low. */
  const outside = (): Promise<string> => page.evaluate(() =>
    (window as any).__planner.debug.apt.walls.filter((w: any) => w.ext && w.out).map((w: any) => (w.up ? 'U' : 'd')).join(''));
  const inside = (): Promise<boolean[]> => page.evaluate(() =>
    (window as any).__planner.debug.apt.walls.filter((w: any) => !w.ext).map((w: any) => w.up));

  await expect(page.locator('#walls-auto')).toHaveAttribute('aria-pressed', 'true');
  const fromSouthEast = await outside();
  expect(fromSouthEast).toContain('U');
  expect(fromSouthEast).toContain('d');
  expect((await inside()).every((up) => !up)).toBe(true);

  // look from the opposite corner: the walls that were up come down and the others rise
  await page.evaluate(() => {
    const p = (window as any).__planner;
    const cam = p.debug.cameras.persp;
    const apt = p.debug.apt;
    const xs = apt.walls.map((w: any) => w.mid[0]), ys = apt.walls.map((w: any) => w.mid[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    cam.position.set(2 * cx - cam.position.x, cam.position.y, 2 * cy - cam.position.z);
  });
  await expect.poll(outside).not.toBe(fromSouthEast);
  const fromNorthWest = await outside();
  const flipped = [...fromSouthEast].filter((c, i) => c !== fromNorthWest[i]).length;
  expect(flipped).toBeGreaterThan(fromSouthEast.length / 2);

  await page.locator('#walls-up').click();
  await expect.poll(outside).toMatch(/^U+$/);
  expect((await inside()).every((up) => up)).toBe(true);
  await page.locator('#walls-down').click();
  await expect.poll(outside).toMatch(/^d+$/);

  // walking and the floor plan always show full walls
  await page.locator('#mode-walk').click();
  await expect.poll(outside).toMatch(/^U+$/);
  await page.locator('#mode-overview').click();
  await expect.poll(outside).toMatch(/^d+$/);
  expect(problems).toEqual([]);
});

test('doors, measuring and views respond', async ({ page }) => {
  const problems = await open(page, 'fresh=1&view=overview&tray=0');
  await expect(page.locator('#doors-btn')).toHaveText('Open all doors');
  await page.locator('#doors-btn').click();
  await expect(page.locator('#doors-btn')).toHaveText('Close all doors');

  await page.locator('#mode-plan').click();
  await page.locator('#measure-btn').click();
  await expect(page.locator('#measure-readout')).toBeVisible();
  const a = await screenPoint(page, 16, 12);
  const b = await screenPoint(page, 26, 12);
  await page.mouse.click(a.x, a.y);
  await page.mouse.move(b.x, b.y);
  await page.mouse.click(b.x, b.y);
  await expect(page.locator('#measure-label')).toHaveText(`10' 0"`);

  await page.locator('#mode-walk').click();
  await expect(page.locator('#minimap')).toBeVisible();
  await expect(page.locator('#catalog')).toBeHidden();
  await page.locator('#time-night').click();
  await page.waitForTimeout(800);
  expect(problems).toEqual([]);
});
