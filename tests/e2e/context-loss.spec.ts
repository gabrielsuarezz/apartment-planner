import { expect, test } from '@playwright/test';

// When the graphics card drops the 3D context, the app should say so and rebuild the view
// once the browser hands it back, instead of leaving a blank page.
test('recovers after the 3D context is lost', async ({ page }) => {
  await page.goto('/?fresh=1&tray=0');
  await page.waitForFunction(() => !!(window as unknown as { __planner?: unknown }).__planner);
  const first = await page.evaluate(() => {
    const w = window as unknown as { __planner: unknown; __first: unknown; __lose: { loseContext(): void; restoreContext(): void } };
    w.__first = w.__planner;
    const gl = document.querySelector('#stage canvas') as HTMLCanvasElement;
    w.__lose = (gl.getContext('webgl2') as WebGL2RenderingContext).getExtension('WEBGL_lose_context')!;
    w.__lose.loseContext();
    return true;
  });
  expect(first).toBe(true);
  await expect(page.locator('#gl-notice')).toBeVisible();
  await page.evaluate(() => (window as unknown as { __lose: { restoreContext(): void } }).__lose.restoreContext());
  await expect(page.locator('#gl-notice')).toHaveCount(0);
  await page.waitForFunction(() => {
    const w = window as unknown as { __planner: unknown; __first: unknown };
    return w.__planner && w.__planner !== w.__first;
  });
  await expect(page.locator('#stage canvas')).toHaveCount(1);
});
