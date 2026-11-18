/*
  Screenshots of the app in specific states, for tuning the look.

    node tests/probe.mjs --jobs tests/shots/jobs.json --out tests/shots/probe

  jobs.json is a list of { "name": "a", "query": "view=walk&light=sunset", "eval": "optional JS", "ui": false }.
  `eval` runs in the page after it settles, with `p` set to the engine handle (window.__planner).
  Other fields: evalFile (a script run before eval), wait (selector to wait for), settle and
  after (milliseconds), size ({ width, height }), touch.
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

const base = arg('url', 'http://127.0.0.1:5173');
const out = path.resolve(root, arg('out', 'tests/shots/probe'));
const jobs = JSON.parse(fs.readFileSync(path.resolve(root, arg('jobs', 'tests/shots/jobs.json')), 'utf8').replace(/^﻿/, ''));
const size = { width: +arg('width', 1440), height: +arg('height', 900) };
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--enable-webgl'] });
const problems = [];
for (const job of jobs) {
  const ctx = await browser.newContext({ viewport: job.size || size, deviceScaleFactor: 1, hasTouch: !!job.touch });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${job.name}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[${job.name}] ${e.message}`));
  const query = job.query ? job.query + '&fresh=1' : 'fresh=1';
  await page.goto(`${base}/?${query}`, { waitUntil: 'load' });
  await page.waitForSelector(job.wait || 'canvas', { timeout: 30000 });
  if (job.ui === false) {
    await page.addStyleTag({ content: '.panel, #labels, #clear-labels, #crosshair, #joystick, #minimap, #measure-label { visibility: hidden !important; }' });
  }
  await page.waitForTimeout(job.settle ?? 3500);
  // `evalFile` names a script (or a list of them) to run before `eval`, for setups too long to
  // keep in the job list. They share one scope, so a later file can use what an earlier defines.
  const files = [].concat(job.evalFile || []);
  const script = files.map((f) => fs.readFileSync(path.resolve(root, f), 'utf8') + '\n').join('') + (job.eval || '');
  if (script) {
    const result = await page.evaluate(`(async () => { const p = window.__planner; ${script} })()`);
    if (result !== undefined) console.log(`[${job.name}]`, JSON.stringify(result));
    await page.waitForTimeout(job.after ?? 1500);
  }
  await page.screenshot({ path: path.join(out, job.name + '.png') });
  await ctx.close();
  console.log('saved', job.name);
}
await browser.close();
if (problems.length) {
  console.log('\nConsole problems:');
  [...new Set(problems)].forEach((p) => console.log('  ' + p));
  process.exitCode = 2;
}
