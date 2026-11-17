/* Prints the average color of small patches in two screenshots, for comparing lighting.
     node tests/px.mjs a.png b.png "x,y x,y ..."                                           */
import fs from 'node:fs';
import { PNG } from 'pngjs';

const [a, b, pts] = process.argv.slice(2);
const A = PNG.sync.read(fs.readFileSync(a));
const B = PNG.sync.read(fs.readFileSync(b));
const patch = (img, x, y) => {
  let r = 0, g = 0, bl = 0, n = 0;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const k = ((y + j) * img.width + (x + i)) * 4;
    r += img.data[k]; g += img.data[k + 1]; bl += img.data[k + 2]; n++;
  }
  return [r / n, g / n, bl / n].map((v) => Math.round(v));
};
for (const p of pts.split(' ')) {
  const [x, y] = p.split(',').map(Number);
  const pa = patch(A, x, y), pb = patch(B, x, y);
  const ratio = pa.map((v, i) => (pb[i] / Math.max(1, v)).toFixed(2));
  console.log(`${p.padEnd(9)} a=${String(pa).padEnd(13)} b=${String(pb).padEnd(13)} b/a=${ratio}`);
}
