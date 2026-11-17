/* Generic beds, tables and storage. Inches, origin at the center of the footprint on the floor,
   back toward -z. */
import * as T from 'three';
import { finish, part } from './finishes.js';
import { box, clamp, cyl, opt, rod, seeded, slab, soft, V } from './parts.js';

/*
  Bed. The overall width and depth include the frame; the mattress fills what is left.
  params: headboard (panel | upholstered | slat | none), frame (platform | legs),
          railHeight (top of the frame), pillows.
  finishes: frame, headboard, bedding, pillows.
*/
export function bed(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const frame = part(spec, 'frame', 'wood:oak');
  const style = opt(p, 'headboard', 'panel');
  const hbMat = part(spec, 'headboard', style === 'upholstered' ? 'fabric:#cfc6b6:linen' : (spec.finish && spec.finish.frame) || 'wood:oak');
  const bedding = part(spec, 'bedding', 'fabric:#f3f1ec:linen');
  const pillowMat = part(spec, 'pillows', 'fabric:#fbfaf7:linen');
  const mattressMat = finish('fabric:#efefea:linen');
  const onLegs = opt(p, 'frame', 'platform') === 'legs';
  const legH = onLegs ? 6 : 2;
  const railH = clamp(opt(p, 'railHeight', onLegs ? 13 : 11), legH + 3, H);
  const hbT = style === 'none' ? 0 : style === 'upholstered' ? 4 : 2.2;
  const zBack = -D / 2, zHead = zBack + hbT, zFoot = D / 2;

  // headboard
  if (style === 'slat') {
    [-1, 1].forEach((sx) => box(g, 2.2, H, 2.2, frame, sx * (W / 2 - 1.1), H / 2, zBack + 1.1));
    const n = Math.max(3, Math.round((H - railH) / 5));
    for (let i = 0; i < n; i++) box(g, W - 4.4, 2.2, 1.2, frame, 0, railH + 2 + ((H - railH - 4) * i) / Math.max(1, n - 1), zBack + 1.1);
  } else if (style !== 'none') {
    soft(g, W, H - legH, hbT, style === 'upholstered' ? 1.6 : 0.5, hbMat, 0, legH + (H - legH) / 2, zBack + hbT / 2);
  }

  // frame
  soft(g, W, railH - legH, zFoot - zHead, 0.6, frame, 0, legH + (railH - legH) / 2, (zHead + zFoot) / 2);
  const lx = W / 2 - 2.2;
  [[-lx, zBack + 2.2], [lx, zBack + 2.2], [-lx, zFoot - 2.2], [lx, zFoot - 2.2]].forEach(([x, z]) => {
    if (onLegs) rod(g, V(x, 0, z), V(x, legH, z), 0.7, 1.1, frame, 12);
    else box(g, 3, legH, 3, frame, x, legH / 2, z);
  });

  // mattress, bedding and pillows
  const mW = W - 3, mL = zFoot - zHead - 1.5, mT = 10;
  const mZ = zHead + 0.5 + mL / 2, top = railH - 1 + mT;
  soft(g, mW, mT, mL, 2, mattressMat, 0, top - mT / 2, mZ);
  const dz0 = zHead + 0.5 + mL * 0.24, dz1 = zFoot - 0.4;
  soft(g, mW + 1.4, 2.4, dz1 - dz0, 1.1, bedding, 0, top + 0.9, (dz0 + dz1) / 2);
  box(g, 0.8, 8, dz1 - dz0, bedding, -(mW / 2 + 0.5), top - 3.3, (dz0 + dz1) / 2);
  box(g, 0.8, 8, dz1 - dz0, bedding, mW / 2 + 0.5, top - 3.3, (dz0 + dz1) / 2);
  box(g, mW + 1.8, 8, 0.8, bedding, 0, top - 3.3, dz1 + 0.1);
  soft(g, mW + 1.6, 2.8, 7, 1.1, bedding, 0, top + 1.1, dz0 + 2.5);
  const count = clamp(Math.round(opt(p, 'pillows', mW > 50 ? 2 : 1)), 1, 4);
  const pw = Math.min(27, (mW - 2) / count - 1);
  for (let i = 0; i < count; i++) {
    const x = -((count - 1) * (pw + 1)) / 2 + i * (pw + 1);
    const pillow = soft(g, pw, 5.5, 17, 2.6, pillowMat, x, top + 3.6, zHead + 9.5);
    pillow.rotation.x = 0.35;
  }
  return g;
}

/*
  Table: dining, coffee, side, console or desk.
  params: shape (rect | round | oval), legs (four | pedestal | trestle | panel | hairpin),
          topThickness, apron, shelf.
  finishes: top, legs.
*/
export function table(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const topMat = part(spec, 'top', 'wood:oak');
  const legMat = part(spec, 'legs', (spec.finish && spec.finish.top) || 'wood:oak');
  const shape = opt(p, 'shape', 'rect');
  const style = opt(p, 'legs', 'four');
  const topT = clamp(opt(p, 'topThickness', H > 24 ? 1.4 : 1.1), 0.5, 4);
  const under = H - topT;
  slab(g, shape, W, D, topT, topMat, H);

  const round = shape !== 'rect';
  if (style === 'pedestal') {
    const r = Math.min(W, D) / 2;
    cyl(g, clamp(r * 0.14, 1.6, 4), clamp(r * 0.2, 2, 5), under - 1.2, legMat, 0, 1.2, 0, 24);
    const foot = cyl(g, r * 0.5, r * 0.56, 1.2, legMat, 0, 0, 0, 40);
    foot.scale.set(1, 1, clamp(D / W, 0.6, 1.6));
    cyl(g, clamp(r * 0.3, 3, 9), clamp(r * 0.14, 1.6, 4), 1.4, legMat, 0, under - 1.4, 0, 24);
  } else if (style === 'trestle') {
    [-1, 1].forEach((sx) => {
      const x = sx * (W / 2 - Math.min(10, W * 0.16));
      rod(g, V(x, 0, -D / 2 + 3), V(x, under, -D * 0.12), 1.2, 1.2, legMat, 4);
      rod(g, V(x, 0, D / 2 - 3), V(x, under, D * 0.12), 1.2, 1.2, legMat, 4);
      box(g, 2.4, 1.6, D - 4, legMat, x, 0.8, 0);
    });
    box(g, W - Math.min(20, W * 0.32), 2.2, 1.6, legMat, 0, under * 0.45, 0);
  } else if (style === 'panel') {
    [-1, 1].forEach((sx) => soft(g, 1.6, under, D - 1, 0.3, legMat, sx * (W / 2 - 1.6), under / 2, 0));
    box(g, W - 4.8, Math.min(8, under * 0.3), 1, legMat, 0, under - Math.min(8, under * 0.3) / 2, -D / 2 + 1.5);
  } else {
    const hair = style === 'hairpin';
    const inset = hair ? 2.5 : 2.2;
    const spots = round
      ? [0, 1, 2, 3].map((i) => {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        return [Math.cos(a) * (W / 2 - inset) * 0.78, Math.sin(a) * (D / 2 - inset) * 0.78];
      })
      : [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [sx * (W / 2 - inset), sz * (D / 2 - inset)]);
    spots.forEach(([x, z]) => {
      const sx = Math.sign(x), sz = Math.sign(z);
      if (hair) {
        rod(g, V(x, 0, z), V(x - sx * 1.6, under, z), 0.3, 0.3, legMat, 8);
        rod(g, V(x, 0, z), V(x, under, z - sz * 1.6), 0.3, 0.3, legMat, 8);
      } else if (round) {
        rod(g, V(x + sx * 1.2, 0, z + sz * 1.2), V(x, under, z), 0.6, 1.0, legMat, 12);
      } else {
        box(g, 2, under, 2, legMat, x, under / 2, z);
      }
    });
    if (!round && !hair && opt(p, 'apron', H > 24)) {
      const ah = clamp(under * 0.12, 2, 4);
      [-1, 1].forEach((s) => {
        box(g, W - 2 * inset - 2, ah, 0.9, legMat, 0, under - ah / 2, s * (D / 2 - inset));
        box(g, 0.9, ah, D - 2 * inset - 2, legMat, s * (W / 2 - inset), under - ah / 2, 0);
      });
    }
  }
  if (opt(p, 'shelf', false)) slab(g, shape, W * 0.82, D * 0.82, 0.9, topMat, clamp(under * 0.38, 4, 12));
  return g;
}

/*
  Storage with a grid of fronts: nightstand, dresser, sideboard, media console, wardrobe,
  cabinet, or an open bookcase.
  params: cols, rows, fronts (drawers | doors | open), legs (plinth | taper | block | metal | none),
          handles (bar | knob | none), books (fill open shelves).
  finishes: body, fronts, top, legs, handles.
*/
export function casegood(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const body = part(spec, 'body', 'wood:oak');
  const frontMat = part(spec, 'fronts', (spec.finish && spec.finish.body) || 'wood:oak');
  const topMat = part(spec, 'top', (spec.finish && spec.finish.body) || 'wood:oak');
  const legMat = part(spec, 'legs', (spec.finish && spec.finish.body) || 'wood:oak');
  const handleMat = part(spec, 'handles', 'metal:black');
  const cols = clamp(Math.round(opt(p, 'cols', Math.max(1, Math.round(W / 30)))), 1, 8);
  const rows = clamp(Math.round(opt(p, 'rows', Math.max(1, Math.round(H / 12)))), 1, 10);
  const fronts = opt(p, 'fronts', 'drawers');
  const legStyle = opt(p, 'legs', 'plinth');
  const handles = opt(p, 'handles', 'bar');
  const legH = legStyle === 'none' ? 0 : legStyle === 'plinth' ? clamp(H * 0.08, 2, 4) : clamp(opt(p, 'legHeight', 6), 2, H * 0.4);
  const bodyH = H - legH;
  const wall = 0.9;

  // base
  if (legStyle === 'plinth') box(g, W - 2, legH, D - 2.4, legMat, 0, legH / 2, -0.4);
  else if (legStyle !== 'none') {
    const ix = W / 2 - 2.4, iz = D / 2 - 2.2;
    [[-ix, -iz], [ix, -iz], [-ix, iz], [ix, iz]].forEach(([x, z]) => {
      if (legStyle === 'block') box(g, 2, legH, 2, legMat, x, legH / 2, z);
      else if (legStyle === 'metal') cyl(g, 0.45, 0.45, legH, legMat, x, 0, z, 10);
      else rod(g, V(x + Math.sign(x) * 0.8, 0, z + Math.sign(z) * 0.6), V(x, legH, z), 0.55, 1.0, legMat, 12);
    });
  }

  const y0 = legH, innerW = W - 2 * wall, innerH = bodyH - 2 * wall;
  if (fronts === 'open') {
    // a shell with shelves and dividers
    box(g, wall, bodyH, D, body, -W / 2 + wall / 2, y0 + bodyH / 2, 0);
    box(g, wall, bodyH, D, body, W / 2 - wall / 2, y0 + bodyH / 2, 0);
    box(g, innerW, wall, D, topMat, 0, y0 + bodyH - wall / 2, 0);
    box(g, innerW, wall, D, body, 0, y0 + wall / 2, 0);
    box(g, innerW, innerH, 0.4, body, 0, y0 + bodyH / 2, -D / 2 + 0.2);
    for (let r = 1; r < rows; r++) box(g, innerW, 0.75, D - 0.6, body, 0, y0 + wall + (innerH * r) / rows, 0.2);
    for (let c = 1; c < cols; c++) box(g, 0.75, innerH, D - 0.6, body, -innerW / 2 + (innerW * c) / cols, y0 + bodyH / 2, 0.2);
    if (opt(p, 'books', true)) fillShelves(g, spec, y0 + wall, innerW, innerH, cols, rows, D);
    return g;
  }

  soft(g, W, bodyH, D, 0.35, body, 0, y0 + bodyH / 2, 0);
  if (spec.finish && spec.finish.top) soft(g, W + 0.6, 1, D + 0.4, 0.3, topMat, 0, H + 0.1, 0.1);

  // fronts sit slightly proud of the body with a small reveal between them
  const gap = 0.35, fw = (innerW - gap * (cols - 1)) / cols, fh = (innerH - gap * (rows - 1)) / rows;
  const zf = D / 2 + 0.25;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const x = -innerW / 2 + fw / 2 + c * (fw + gap);
      const y = y0 + wall + fh / 2 + r * (fh + gap);
      soft(g, fw, fh, 0.7, 0.18, frontMat, x, y, zf);
      if (handles === 'none') continue;
      const doors = fronts === 'doors';
      // door pulls sit at the meeting edge of a pair; drawer pulls are centered
      const hx = doors ? x + (c % 2 === 0 && cols > 1 ? fw / 2 - 1.6 : -fw / 2 + 1.6) * (cols > 1 ? 1 : -1) : x;
      const hy = doors ? clamp(y, y0 + 12, y0 + bodyH - 6) : y + (rows === 1 ? 0 : fh * 0.18);
      if (handles === 'knob') {
        const k = new T.Mesh(new T.SphereGeometry(0.6, 12, 8), handleMat);
        k.position.set(hx, hy, zf + 0.75);
        g.add(k);
      } else if (doors) {
        box(g, 0.45, clamp(fh * 0.2, 3, 8), 0.45, handleMat, hx, hy, zf + 0.6);
      } else {
        box(g, clamp(fw * 0.3, 3, 8), 0.45, 0.45, handleMat, hx, hy, zf + 0.6);
      }
    }
  }
  return g;
}

// Rows of books and a few boxes, so open shelves do not look bare.
function fillShelves(g, spec, y0, innerW, innerH, cols, rows, D) {
  let seed = 11;
  for (const ch of spec.id || 'shelf') seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
  const r = seeded(seed || 7);
  const covers = ['#2f4858', '#a8b5c0', '#6b4f3a', '#d9cfc1', '#8c3b3b', '#3d3d3d', '#c6a46b', '#e9e4d8', '#4f6b52'].map((c) => finish('paint:' + c));
  const cellW = innerW / cols, cellH = innerH / rows;
  const depth = Math.min(8, D - 2.5);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (r() < 0.12) continue;
      const left = -innerW / 2 + col * cellW + 1, right = left + cellW - 2;
      const base = y0 + row * cellH + (row ? 0.4 : 0);
      let x = left;
      const stop = left + (cellW - 2) * (0.55 + r() * 0.45);
      while (x < Math.min(stop, right - 1)) {
        const w = 0.8 + r() * 1.5, h = Math.min(cellH - 1.6, 6.5 + r() * 4.5);
        if (h < 3) break;
        box(g, w, h, depth * (0.75 + r() * 0.25), covers[Math.floor(r() * covers.length)], x + w / 2, base + h / 2, -D / 2 + 1 + depth / 2);
        x += w + 0.08;
      }
    }
  }
}

/* A floating wall shelf. spec.elev is the height of its top surface. */
export function shelf(spec) {
  const g = new T.Group();
  const y = spec.elev != null ? spec.elev : 54;
  soft(g, spec.w, Math.max(1, spec.h), spec.d, 0.3, part(spec, 'body', 'wood:oak'), 0, y - Math.max(1, spec.h) / 2, 0);
  return g;
}
