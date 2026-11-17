/*
  Screenshot capture for comparing the look before and after a change.

    node tests/capture.mjs --out tests/shots/before        (with the dev server running)
    ...make the change...
    node tests/capture.mjs --out tests/shots/after
    node tests/capture.mjs --diff tests/shots/before tests/shots/after

  Each run saves one scene shot per view and time of day with the panels hidden, plus one
  shot per view with the interface visible. Options: --url, --plan, --views, --lights,
  --hq 0|1, --ui 0|1, --settle <ms>, --warn 1 (also report console warnings).
*/
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};

const VIEWS = arg('views', 'overview,plan,walk').split(',');
const LIGHTS = arg('lights', 'morning,midday,sunset,night').split(',');
const SIZE = { width: 1440, height: 900 };

async function diff(a, b) {
  const { PNG } = await import('pngjs');
  const pixelmatch = (await import('pixelmatch')).default;
  const names = fs.readdirSync(a).filter((f) => f.endsWith('.png') && fs.existsSync(path.join(b, f)));
  const out = path.join(b, '_diff');
  fs.mkdirSync(out, { recursive: true });
  const rows = [];
  for (const name of names) {
    const A = PNG.sync.read(fs.readFileSync(path.join(a, name)));
    const B = PNG.sync.read(fs.readFileSync(path.join(b, name)));
    if (A.width !== B.width || A.height !== B.height) {
      rows.push({ name, changed: 'size differs' });
      continue;
    }
    const D = new PNG({ width: A.width, height: A.height });
    const n = pixelmatch(A.data, B.data, D.data, A.width, A.height, { threshold: 0.08 });
    let sum = 0;
    for (let i = 0; i < A.data.length; i += 4) {
      sum += Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]);
    }
    fs.writeFileSync(path.join(out, name), PNG.sync.write(D));
    rows.push({ name, changedPct: +((n / (A.width * A.height)) * 100).toFixed(2), meanAbs: +(sum / (A.data.length * 0.75)).toFixed(2) });
  }
  console.table(rows);
}

async function capture() {
  const base = arg('url', 'http://127.0.0.1:5173');
  const out = path.resolve(root, arg('out', 'tests/shots/current'));
  const plan = arg('plan', '');
  const hq = arg('hq', '1') === '1';
  const settle = +arg('settle', 4500);
  fs.mkdirSync(out, { recursive: true });

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--enable-webgl']
  });
  const problems = [];

  async function shot(view, light, withUi) {
    const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`[${view}/${light}] ${m.text()}`);
      else if (m.type() === 'warning' && arg('warn', '0') === '1') problems.push(`(warning) ${m.text().slice(0, 300)}`);
    });
    page.on('pageerror', (e) => problems.push(`[${view}/${light}] ${e.message}`));
    const query = `view=${view}&light=${light}&hq=${hq ? 1 : 0}&walls=cut&tray=${withUi ? 1 : 0}&fresh=1${plan ? '&plan=' + plan : ''}`;
    await page.goto(`${base}/?${query}`, { waitUntil: 'load' });
    await page.waitForSelector('canvas', { timeout: 30000 });
    if (!withUi) {
      await page.addStyleTag({ content: '.panel, #labels, #clear-labels, #crosshair, #joystick, #minimap, #measure-label { visibility: hidden !important; }' });
    }
    await page.waitForTimeout(settle);
    const name = withUi ? `ui-${view}.png` : `scene-${light}-${view}.png`;
    await page.screenshot({ path: path.join(out, name) });
    await ctx.close();
    console.log('saved', name);
  }

  for (const light of LIGHTS) for (const view of VIEWS) await shot(view, light, false);
  if (arg('ui', '1') === '1') for (const view of VIEWS) await shot(view, 'sunset', true);

  await browser.close();
  if (problems.length) {
    console.log('\nConsole problems:');
    [...new Set(problems)].forEach((p) => console.log('  ' + p));
    process.exitCode = 2;
  } else {
    console.log('\nNo console errors.');
  }
}

const d = args.indexOf('--diff');
if (d >= 0) await diff(path.resolve(root, args[d + 1]), path.resolve(root, args[d + 2]));
else await capture();
