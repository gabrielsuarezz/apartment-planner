/* Shared helpers for the browser tests. The page exposes two handles: window.__app (store and
   actions) and window.__planner (the 3D engine). */
import type { Page } from '@playwright/test';

export interface Entry { uid: string; item: string; x: number; y: number; rot: number; size?: string | number; variant?: string; elev?: number; colors?: Record<string, string> }

export const entries = (page: Page): Promise<Entry[]> =>
  page.evaluate(() => {
    const s = (window as any).__app.store.getState();
    return s.layouts[s.layoutId].entries;
  });

export const entry = async (page: Page, uid: string): Promise<Entry> => (await entries(page)).find((e) => e.uid === uid)!;

export const state = <T>(page: Page, key: string): Promise<T> =>
  page.evaluate((k) => (window as any).__app.store.getState()[k], key);

/** Screen position of a point in the plan, at a height in feet, for the camera in use. */
export const screenPoint = (page: Page, x: number, y: number, height = 0): Promise<{ x: number; y: number }> =>
  page.evaluate(([px, py, h]) => {
    const p = (window as any).__planner;
    const mode = (window as any).__app.store.getState().mode;
    const cam = mode === 'plan' ? p.debug.cameras.ortho : mode === 'walk' ? p.debug.cameras.walkCam : p.debug.cameras.persp;
    cam.updateMatrixWorld();
    const v = cam.position.clone().set(px, h, py).project(cam);
    const r = p.debug.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  }, [x, y, height]);

/** Loads the app and collects console errors and page errors. Positions in the tests are the drawing's B1, so that plan opens unless the query names one. */
export async function open(page: Page, query: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('/?' + (/(^|&)plan=/.test(query) ? query : query + '&plan=portofino-b1'));
  await page.waitForSelector('#stage canvas');
  await page.waitForFunction(() => !!(window as any).__planner);
  await page.waitForTimeout(1500);
  return problems;
}

/** Presses the mouse at one screen point, moves to another in steps, and lets go. */
export async function dragBetween(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 8): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: steps / 2 });
  await page.mouse.move(to.x, to.y, { steps: steps / 2 });
  await page.mouse.up();
}
