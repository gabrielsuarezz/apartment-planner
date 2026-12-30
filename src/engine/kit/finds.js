/* Models of real secondhand listings other than couches and beds, shaped from the sellers' photos:
   lamps, open shelves, a corner display cabinet, tables, a fabric dresser, a wall sculpture, a
   tufted rug and a suitcase record player. Inches, origin at the center of the footprint on
   whatever the piece rests on, back toward -z. */
import * as T from 'three';
import { finish, finishColor, part } from './finishes.js';
import { box, canvasTex, cyl, opt, rod, slab, soft, V } from './parts.js';
import { plump } from './plump.js';
import { clearGlass } from './tabletop.js';

const bulb = new T.MeshBasicMaterial({ color: '#fff1d6' });
const glowing = (m) => { m.userData.noShadow = true; return m; };
function add(g, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
// A shape turned from [radius, height] points, listed from the bottom edge up so it faces outward.
const turned = (pairs, n = 40, segs = 64) => new T.LatheGeometry(new T.SplineCurve(pairs.map(([r, y]) => new T.Vector2(r, y))).getSpacedPoints(n), segs);
const tube = (g, pts, r, mat, steps = 80) => add(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), steps, r, 12, false), mat);

// Materials made here rather than from a finish description, shared by key. Do not modify.
const made = new Map();
function material(key, make) {
  let m = made.get(key);
  if (!m) made.set(key, (m = make()));
  return m;
}

/* ---------- lamps ---------- */

const SAUCER = { r: 13.6, rim: 46.5 };

/*
  CB2's arc floor lamp: a chrome tube that leans out from a mirrored disc, curls back over and
  carries a wide, shallow metal saucer. The shade hangs at the left end.
  finishes: shade, base (all of the chrome).
*/
export function saucerlamp(spec) {
  const g = new T.Group();
  const kx = spec.w / 48, ky = spec.h / 60, R = (SAUCER.r * spec.d) / 28;
  const chrome = part(spec, 'base', 'metal:chrome'), paint = part(spec, 'shade', 'paint:#d8231f:gloss');
  const sx = -spec.w / 2 + R, bx = 9.5 * kx;
  add(g, turned([[7.2, 0], [7.1, 0.35], [6, 0.75], [3, 1.15], [0.01, 1.25]], 24), chrome, bx);
  cyl(g, 0.95, 1.1, 1.6, chrome, bx, 1, 0, 20);
  tube(g, [[9.5, 1.5], [10.3, 14], [11.8, 27], [15.6, 38.5], [20.4, 46.5], [23.2, 52], [22.4, 56.6], [17.6, 59.1], [9.5, 59.3], [0.5, 57.4], [-9.4, 54]].map(([x, y]) => V(x * kx, y * ky, 0)), 0.55, chrome, 120);
  // the joint that lets the shade tip
  const rim = SAUCER.rim * ky, top = rim + 5.6;
  cyl(g, 0.7, 0.7, 54.7 * ky - top, chrome, sx, top - 0.1, 0, 18);
  const joint = add(g, new T.CylinderGeometry(0.8, 0.8, 1.9, 18), chrome, sx + 0.4 * kx, 54 * ky, 0);
  joint.rotation.x = Math.PI / 2;
  const line = [[R, 0], [R * 0.97, 0.5], [R * 0.84, 1.9], [R * 0.62, 3.6], [R * 0.36, 4.9], [R * 0.12, 5.5], [0.01, 5.6]];
  add(g, turned(line, 40, 80), paint, sx, rim);
  const inside = material('saucer-inside', () => new T.MeshStandardMaterial({ color: '#d9d6d0', roughness: 0.65, side: T.DoubleSide, envMapIntensity: 0.4 }));
  add(g, turned(line.map(([r, y]) => [Math.max(0.01, r - 0.14), y - 0.12]), 40, 80), inside, sx, rim);
  const lip = add(g, new T.TorusGeometry(R - 0.06, 0.12, 8, 80), paint, sx, rim);
  lip.rotation.x = Math.PI / 2;
  // two bulbs on an S-shaped bracket under the shade
  cyl(g, 0.9, 0.9, 1.6, chrome, sx, rim + 3.7, 0, 18);
  [-1, 1].forEach((s) => {
    rod(g, V(sx, rim + 3.9, 0), V(sx + s * 2.6, rim + 3.4, s * 1.4), 0.25, 0.25, chrome, 8);
    rod(g, V(sx + s * 2.6, rim + 3.4, s * 1.4), V(sx + s * 0.6, rim + 3, s * 2), 0.6, 0.6, finish('paint:#1b1b1c'), 12);
    glowing(add(g, new T.SphereGeometry(1.1, 18, 12), bulb, sx - s * 1.1, rim + 2.7, s * 2.4));
  });
  return g;
}

/*
  IKEA's KVARTETT table lamp: a frosted glass shade on a satin metal stem that widens toward the
  top, over a low domed foot. A perforated disc and a clear knob close the top of the shade.
  finishes: shade, base.
*/
export function kvartett(spec) {
  const g = new T.Group();
  const H = spec.h, R = Math.min(spec.w, spec.d) / 2;
  const metal = part(spec, 'base', 'metal:#b4b8bc'), glass = part(spec, 'shade', 'paper:#f4501c');
  add(g, turned([[R * 0.78, 0], [R * 0.84, 0.12], [R * 0.82, 0.45], [R * 0.62, 0.95], [R * 0.3, 1.28], [0.01, 1.35]], 30), metal);
  const y0 = H * 0.55, y1 = H * 0.955;
  cyl(g, 1.35, 0.55, y0 + 1 - 1.2, metal, 0, 1.2, 0, 32);
  const h = y1 - y0, rt = R * 0.62;
  // smooth sides, a rounded shoulder and a flat top with a hole in it
  const line = [new T.Vector2(R, 0)];
  for (let i = 1; i <= 6; i++) line.push(new T.Vector2(R + ((rt - R) * i) / 6.4, (h * 0.96 * i) / 6.4));
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); line.push(new T.Vector2(rt - 0.35 + Math.cos(a) * 0.35, h - 0.35 + Math.sin(a) * 0.35)); }
  line.push(new T.Vector2(1.15, h - 0.12));
  add(g, new T.LatheGeometry(line, 56), glass, 0, y0);
  const holes = material('kvartett-vent', () => new T.MeshStandardMaterial({
    color: '#ffffff', metalness: 0.6, roughness: 0.4,
    map: canvasTex(128, 128, (c, w, hh) => {
      c.fillStyle = '#c3c6c9'; c.fillRect(0, 0, w, hh); c.fillStyle = '#2a2320';
      for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { c.beginPath(); c.arc((x + (y % 2 ? 0.75 : 0.25)) * 12, y * 12 + 4, 4, 0, 7); c.fill(); }
    })
  }));
  const vent = add(g, new T.CircleGeometry(1.2, 32), holes, 0, y1 - 0.2);
  vent.rotation.x = -Math.PI / 2;
  add(g, turned([[0.55, 0], [0.5, 0.25], [0.28, 0.65], [0.12, H - y1 + 0.05], [0.01, H - y1 + 0.1]], 14, 20), clearGlass('#e8f0f0'), 0, y1 - 0.1);
  glowing(add(g, new T.SphereGeometry(0.85, 14, 10), bulb, 0, y0 + h * 0.5));
  return g;
}

/* ---------- storage ---------- */

/*
  Open shelves made of offset boxes, seen from the front in inches: x from the left edge, y down
  from the top. `cubes` are closed frames [x0, x1, y0, y1] by their outside; `across` and `up` are
  single boards [y, x0, x1] and [x, y0, y1] by their near edge.
*/
const STAGGERED = {
  // from the size chart in the listing
  weathered: {
    w: 35.5, h: 70.75, t: 1.25,
    cubes: [[8.25, 27.1, 9.95, 23.65], [8.65, 22.35, 32.15, 51.05]],
    across: [[14.05, 1.25, 8.25], [14.05, 27.1, 34.25], [45.35, 1.25, 8.65], [36.8, 22.35, 34.25], [59.75, 1.25, 34.25]],
    up: [[21.35, 1.25, 9.95], [12.75, 23.65, 32.15], [12.75, 51.05, 59.75], [21.35, 61, 69.5]]
  },
  // read off the one photo, scaled to the published outside
  espresso: {
    w: 31.5, h: 67, t: 1.9,
    cubes: [[5, 22.5, 7, 19.4], [12.7, 25, 28.1, 47.4]],
    across: [[10.2, 1.9, 5], [14.2, 22.5, 29.6], [32, 1.9, 12.7], [41, 25, 29.6], [54.8, 1.9, 29.6]],
    up: [[9.6, 1.9, 7], [16.5, 19.4, 28.1], [20.2, 47.4, 54.8], [8.6, 56.7, 65.1]]
  }
};

/*
  params.layout: weathered | espresso. Lying on its side is a size option called 'long', which turns
  the whole frame a quarter turn.  finishes: body.
*/
export function staggered(spec) {
  const g = new T.Group(), inner = new T.Group();
  const p = spec.params || {};
  const L = STAGGERED[opt(p, 'layout', 'weathered')] || STAGGERED.weathered;
  const long = spec.size === 'long';
  const W = long ? spec.h : spec.w, H = long ? spec.w : spec.h, D = spec.d;
  const kx = W / L.w, ky = H / L.h, t = L.t;
  const wood = part(spec, 'body', 'wood:gray');
  // boards are drawn from their edges; the outer frame runs the full depth and the rest sit back a hair
  const flat = (x0, x1, y, d = D - 0.3) => plump(inner, (x1 - x0) * kx, t, d, wood, ((x0 + x1) / 2) * kx - W / 2, H - (y + t / 2) * ky, 0, { r: 0.08, seg: [1, 1, 1], corner: 1, grain: 'x' });
  const tall = (x, y0, y1, d = D - 0.3) => plump(inner, t, (y1 - y0) * ky, d, wood, (x + t / 2) * kx - W / 2, H - ((y0 + y1) / 2) * ky, 0, { r: 0.08, seg: [1, 1, 1], corner: 1, grain: 'y' });
  flat(0, L.w, 0, D); flat(0, L.w, L.h - t, D);
  tall(0, t, L.h - t, D); tall(L.w - t, t, L.h - t, D);
  L.cubes.forEach(([x0, x1, y0, y1]) => { flat(x0, x1, y0); flat(x0, x1, y1 - t); tall(x0, y0 + t, y1 - t); tall(x1 - t, y0 + t, y1 - t); });
  L.across.forEach(([y, x0, x1]) => flat(x0, x1, y));
  L.up.forEach(([x, y0, y1]) => tall(x, y0, y1));
  if (long) {
    // on its side, with what was the top at the left
    inner.rotation.z = Math.PI / 2;
    inner.position.set(H / 2, W / 2, 0);
  }
  g.add(inner);
  return g;
}

/*
  A five-sided display cabinet for a corner: the square corner at the back left goes into the
  corner of the room. Glass above with a strip of light under the top, a cupboard below.
  finishes: body, top, light, handles.
*/
export function cornercase(spec) {
  const g = new T.Group();
  const W = spec.w, D = spec.d, H = spec.h;
  const white = part(spec, 'body', 'paint:#eceae6'), wood = part(spec, 'top', 'wood:#4a372c'), pull = part(spec, 'handles', 'metal:black');
  const hue = finishColor((spec.finish && spec.finish.light) || 'paint:#7fe8a4');
  const x0 = -W / 2, z0 = -D / 2, baseH = H * 0.3, topT = 1, side = 0.48;
  // the outline, shrunk by `s` on every side, back left corner first
  const outline = (s) => [[x0 + s, z0 + s], [W / 2 - s, z0 + s], [W / 2 - s, z0 + D * side - s * 0.4], [x0 + W * side - s * 0.4, D / 2 - s], [x0 + s, D / 2 - s]];
  const plate = (s, h, y, mat) => {
    const sh = new T.Shape(outline(s).map(([x, z]) => new T.Vector2(x, -z)).reverse());
    const geo = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return add(g, geo, mat, 0, y, 0);
  };
  plate(1.6, 2, 0, white);
  plate(0.7, baseH - 2.8, 2, white);
  plate(0.2, 0.8, baseH - 0.8, white);
  plate(0, topT, H - topT, wood);
  // the glazed part: a wall along each side of the room, and a white strip at each end
  const y0 = baseH, y1 = H - topT, h = y1 - y0, ym = (y0 + y1) / 2;
  const lining = material(`corner-lining|${hue}`, () => new T.MeshStandardMaterial({ color: '#f2f2ef', emissive: hue, emissiveIntensity: 0.32, roughness: 0.7 }));
  box(g, W - 1.4, h, 0.6, lining, 0, ym, z0 + 1);
  box(g, 0.6, h, D - 1.4, lining, x0 + 1, ym, 0);
  const strip = D * side * 0.45;
  box(g, 0.7, h, strip, white, W / 2 - 1, ym, z0 + 0.7 + strip / 2);
  box(g, strip, h, 0.7, white, x0 + 0.7 + strip / 2, ym, D / 2 - 1);
  const glass = clearGlass('#cfeadf'), pts = outline(1);
  const pane = (a, b, inset = 0) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) - inset;
    const m = box(g, len, h - 0.4, 0.2, glass, (a[0] + b[0]) / 2, ym, (a[1] + b[1]) / 2);
    m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    m.userData.noShadow = true;
    return m;
  };
  pane([W / 2 - 1, z0 + strip], pts[2]);
  pane(pts[2], pts[3], 0.3);
  pane(pts[3], [x0 + strip, D / 2 - 1]);
  const edge = material('glass-edge', () => new T.MeshStandardMaterial({ color: '#7fae9c', roughness: 0.15, transparent: true, opacity: 0.55 }));
  [0.36, 0.68].forEach((f) => {
    const m = plate(1.4, 0.25, y0 + h * f, clearGlass('#bfe3d4'));
    m.userData.noShadow = true;
    const loop = outline(1.4);
    [1, 2, 3].forEach((i) => rod(g, V(loop[i][0], y0 + h * f + 0.12, loop[i][1]), V(loop[i + 1][0], y0 + h * f + 0.12, loop[i + 1][1]), 0.12, 0.12, edge, 6));
  });
  const led = material(`led|${hue}`, () => new T.MeshBasicMaterial({ color: hue }));
  const mid = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  const dir = new T.Vector2(pts[3][0] - pts[2][0], pts[3][1] - pts[2][1]).normalize();
  const face = -Math.atan2(dir.y, dir.x) + Math.PI;
  const c = mid(pts[2], pts[3], 0.5), doorW = Math.hypot(pts[3][0] - pts[2][0], pts[3][1] - pts[2][1]);
  // places something against the slanted front: along it, up, and out from it
  const front = (w, hh, d, mat, along, y, away) => {
    const m = box(g, w, hh, d, mat, c[0] - dir.x * along + 0.707 * away, y, c[1] - dir.y * along + 0.707 * away);
    m.rotation.y = face;
    return m;
  };
  // a strip of light just under the top, and small chrome hinges on the door
  glowing(front(doorW * 0.8, 0.35, 0.35, led, 0, y1 - 0.4, -1.2));
  [y1 - 0.8, y0 + 0.8].forEach((y) => front(1.1, 0.8, 0.5, finish('metal:chrome'), -doorW / 2 + 1, y, 0.05));
  // the cupboard door: a frame around upright boards, and a black pull
  const dw = doorW - 1.2, dh = baseH - 4.4, dy = 2.6 + dh / 2;
  front(dw, dh, 0.6, white, 0, dy, 0.55);
  [-1, 1].forEach((s) => { front(1.5, dh, 0.35, white, s * (dw / 2 - 0.75), dy, 0.95); front(dw, 1.5, 0.35, white, 0, dy + s * (dh / 2 - 0.75), 0.95); });
  const groove = finish('paint:#c9c6c0');
  for (let i = 1; i < 5; i++) front(0.12, dh - 3, 0.1, groove, -dw / 2 + 1.5 + ((dw - 3) * i) / 5, dy, 0.88);
  front(0.4, 3.8, 0.4, pull, dw / 2 - 0.8, dy + 0.6, 1.9);
  [-1, 1].forEach((s) => front(0.4, 0.4, 1, pull, dw / 2 - 0.8, dy + 0.6 + s * 1.7, 1.4));
  // the light's buttons, on the right side
  box(g, 0.2, 2, 2.6, finish('paint:#17181a:gloss'), W / 2 - 0.62, baseH - 3.2, z0 + D * side * 0.55);
  return g;
}

/* A light steel frame with a board on top and soft fabric drawers. params: rows. finishes: body (the
   drawers), top, legs, handles. */
export function clothdrawers(spec) {
  const g = new T.Group();
  const W = spec.w, D = spec.d, H = spec.h, n = opt(spec.params || {}, 'rows', 4);
  const cloth = part(spec, 'body', 'fabric:#35353a:linen'), top = part(spec, 'top', 'wood:black'), steel = part(spec, 'legs', 'metal:black'), pull = part(spec, 'handles', 'leather:#1c1c1e');
  soft(g, W, 0.7, D, 0.2, top, 0, H - 0.35, 0);
  const x = W / 2 - 0.6, z = D / 2 - 0.6, y0 = H * 0.09, y1 = H - 0.7, rh = (y1 - y0) / n;
  [[-x, -z], [x, -z], [-x, z], [x, z]].forEach(([a, b]) => {
    cyl(g, 0.38, 0.38, y1 - 0.4, steel, a, 0.4, b, 12);
    cyl(g, 0.6, 0.65, 0.6, finish('paint:#1a1a1b'), a, 0, b, 14);
  });
  for (let r = 0; r <= n; r++) {
    const y = Math.min(y0 + rh * r, y1 - 0.4);
    [-1, 1].forEach((s) => { rod(g, V(s * x, y, -z), V(s * x, y, z), 0.24, 0.24, steel, 8); if (r === 0 || r === n) rod(g, V(-x, y, s * z), V(x, y, s * z), 0.24, 0.24, steel, 8); });
  }
  for (let r = 0; r < n; r++) {
    const y = y0 + rh * (r + 0.5);
    plump(g, W - 2.2, rh - 0.7, D - 0.7, cloth, 0, y, 0.15, { r: 0.35, seg: [6, 3, 4], puff: [0.1, 0, 0.18] });
    // a soft strap for a handle, bowed out from the front
    tube(g, [V(-2.1, y + 0.45, D / 2 - 0.1), V(-1.2, y + 0.05, D / 2 + 0.55), V(0, y - 0.1, D / 2 + 0.7), V(1.2, y + 0.05, D / 2 + 0.55), V(2.1, y + 0.45, D / 2 - 0.1)], 0.24, pull, 24);
  }
  return g;
}

/* ---------- tables ---------- */

/*
  Coffee tables. params.style:
    reeve    a long oval top on four round splayed legs with brass feet, joined by two crossed boards
    fluted   a round top with a softened edge on a ribbed drum
  finishes: top, legs, metal (the brass feet).
*/
export function lowtable(spec) {
  const g = new T.Group();
  const W = spec.w, D = spec.d, H = spec.h;
  const top = part(spec, 'top', 'wood:walnut'), legs = part(spec, 'legs', (spec.finish && spec.finish.top) || 'wood:walnut');
  if (opt(spec.params || {}, 'style', 'reeve') === 'fluted') {
    const R = W / 2, r = R * 0.62;
    // the top thins toward its edge on the underside
    const disc = add(g, turnedFlat([[0, H], [R - 0.45, H], [R - 0.12, H - 0.12], [R, H - 0.45], [R - 0.12, H - 0.8], [R - 1.6, H - 1.3], [0, H - 1.3]], 96), top);
    disc.scale.z = D / W;
    planar(disc.geometry);
    cyl(g, r - 0.45, r - 0.45, H - 1.2, legs, 0, 0, 0, 48);
    const n = 64;
    const ribs = new T.InstancedMesh(new T.CylinderGeometry(0.6, 0.6, H - 1.25, 10), legs, n);
    const m = new T.Matrix4();
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ribs.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (r - 0.4), (H - 1.25) / 2, Math.sin(a) * (r - 0.4))); }
    g.add(ribs);
    return g;
  }
  const t = 0.95, brass = part(spec, 'metal', 'metal:brass');
  slab(g, 'oval', W, D, t, top, H);
  const lx = W * 0.29, lz = D * 0.27, ox = 3.4, oz = 1.9, y1 = H - t;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const at = (y) => V(sx * (lx + ox * (1 - y / y1)), y, sz * (lz + oz * (1 - y / y1)));
    rod(g, at(1.3), at(y1), 0.62, 0.98, legs, 20);
    rod(g, at(0), at(1.35), 0.5, 0.63, brass, 20);
  });
  // two boards crossing under the top, from leg to opposite leg
  [-1, 1].forEach((s) => {
    const len = 2 * Math.hypot(lx + 0.6, lz + 0.4) - 1;
    const b = plump(g, len, 2.3, 0.85, legs, 0, y1 - 3.4 + (s > 0 ? 0 : 0.01), 0, { r: 0.12, seg: [1, 1, 1], corner: 1, grain: 'x' });
    b.rotation.y = Math.atan2(s * (lz + 0.4), lx + 0.6);
  });
  return g;
}
// A shape turned from straight segments, so its edges stay crisp.
function turnedFlat(pairs, segs) {
  const geo = new T.LatheGeometry(pairs.map(([r, y]) => new T.Vector2(Math.max(0.001, r), y)).reverse(), segs);
  geo.computeVertexNormals();
  return geo;
}
// Lays wood grain straight across a round top instead of around it.
function planar(geo) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
}

/* ---------- wall and floor ---------- */

/*
  Each rod of the wall sculpture, read off the seller's photos: middle, top, width and length in
  thousandths of the piece's width, and its color. Rods whose top is low sit behind the others.
*/
const RODS = [
  [18, 90, 38, 301, 'dark'], [49, 26, 14, 247, 'tan'], [72, 93, 23, 270, 'metal'], [94, 115, 23, 270, 'dark'], [117, 4, 10, 247, 'brown'],
  [115, 194, 11, 283, 'cream'], [141, 136, 36, 301, 'tan'], [174, 74, 20, 286, 'brown'], [183, 195, 10, 283, 'dark'], [201, 4, 15, 247, 'cream'],
  [220, 26, 23, 247, 'metal'], [248, 45, 36, 293, 'dark'], [271, 193, 13, 283, 'brown'], [287, 3, 11, 247, 'tan'], [298, 90, 19, 286, 'cream'],
  [323, 136, 38, 301, 'brown'], [351, 111, 17, 286, 'tan'], [364, 190, 8, 283, 'cream'], [377, 0, 15, 247, 'dark'], [396, 158, 21, 318, 'metal'],
  [425, 41, 34, 301, 'cream'], [451, 189, 11, 283, 'dark'], [459, 0, 10, 247, 'brown'], [475, 68, 17, 286, 'tan'], [500, 132, 36, 301, 'dark'],
  [525, 108, 17, 286, 'cream'], [535, 0, 10, 247, 'dark'], [552, 187, 13, 283, 'tan'], [571, 40, 35, 301, 'brown'], [601, 22, 17, 270, 'metal'],
  [616, 0, 14, 262, 'brown'], [636, 187, 8, 283, 'cream'], [645, 67, 18, 286, 'dark'], [676, 127, 35, 301, 'cream'], [699, 85, 18, 286, 'tan'],
  [706, 0, 11, 262, 'cream'], [731, 185, 14, 283, 'brown'], [746, 36, 36, 301, 'dark'], [786, 152, 15, 318, 'metal'], [790, 0, 15, 262, 'dark'],
  [818, 185, 8, 283, 'tan'], [822, 64, 20, 286, 'brown'], [859, 125, 35, 301, 'tan'], [877, 0, 10, 262, 'brown'], [887, 182, 11, 283, 'cream'],
  [903, 104, 21, 270, 'dark'], [925, 81, 23, 270, 'metal'], [946, 13, 14, 247, 'tan'], [981, 77, 38, 301, 'dark']
];

/* A wall sculpture of upright tubes on two hidden rails. spec.elev is the height of its center.
   finishes: dark, brown, tan, cream, metal. */
export function tubeart(spec) {
  const g = new T.Group();
  const W = spec.w, H = spec.h, D = spec.d, cy = spec.elev != null ? spec.elev : 60;
  const mats = { dark: part(spec, 'dark', 'paint:#2c2a2c'), brown: part(spec, 'brown', 'paint:#5c3a2e'), tan: part(spec, 'tan', 'paint:#d3b07c'), cream: part(spec, 'cream', 'paint:#ece6d8'), metal: part(spec, 'metal', 'metal:#c08a72') };
  const low = Math.max(...RODS.map((r) => r[1] + r[3])), ky = H / low, kx = W / 1000;
  const rail = finish('metal:black');
  [0.36, 0.62].forEach((f) => box(g, W * 0.93, 0.8, 0.5, rail, 0, cy + H / 2 - H * f, -D / 2 + 0.25));
  RODS.forEach(([x, top, w, len, color], i) => {
    const r = (w * kx) / 2, h = len * ky;
    // thick tubes stand furthest off the wall and the short low ones lie closest to it
    const z = w > 30 ? D / 2 - r : top > 180 ? -D / 2 + 0.5 + r : -D / 2 + 0.6 + r + (D - 2 * r - 0.6) * (0.35 + 0.12 * (i % 3));
    cyl(g, r, r, h, mats[color], x * kx - W / 2, cy + H / 2 - top * ky - h, Math.min(z, D / 2 - r), w > 30 ? 24 : 14);
  });
  return g;
}

/* The tufted patches of IKEA's LOKALT rug, as outlines in thousandths of its width (y down its length). */
const PATCHES = [
  ['green', [[258, 40], [300, 25], [420, 35], [425, 170], [390, 250], [330, 294], [258, 290], [268, 200]]],
  ['red', [[575, 60], [640, 50], [652, 100], [630, 148], [576, 161]]],
  ['tan', [[620, 214], [640, 185], [720, 195], [800, 157], [870, 165], [884, 195], [850, 235], [800, 250], [770, 270], [625, 270]]],
  ['blue', [[45, 300], [70, 275], [218, 272], [210, 325], [220, 385], [130, 385], [70, 355]]],
  ['black', [[482, 305], [530, 295], [560, 330], [520, 365], [478, 378]]],
  ['black', [[172, 555], [200, 520], [234, 518], [234, 636], [190, 630], [170, 590]]],
  ['red', [[312, 495], [420, 465], [500, 485], [508, 580], [450, 583], [425, 550], [380, 590], [345, 650], [318, 640]]],
  ['blue', [[590, 460], [630, 430], [725, 432], [725, 697], [595, 698], [580, 620]]],
  ['green', [[830, 420], [870, 375], [915, 400], [930, 450], [928, 580], [880, 575], [810, 585], [812, 480]]],
  ['green', [[412, 728], [470, 742], [520, 745], [614, 732], [612, 795], [520, 788], [412, 797]]],
  ['black', [[790, 685], [840, 675], [862, 770], [800, 780], [742, 796]]],
  ['tan', [[20, 805], [70, 750], [150, 732], [133, 850], [126, 908], [60, 865]]],
  ['blue', [[180, 838], [250, 830], [310, 860], [333, 940], [330, 1050], [290, 1110], [195, 1122], [185, 1085], [225, 1070], [215, 930], [182, 910]]],
  ['red', [[428, 910], [530, 895], [660, 905], [706, 950], [710, 1030], [640, 1050], [600, 1100], [550, 1200], [500, 1218], [430, 1160]]],
  ['blue', [[783, 950], [860, 900], [920, 845], [950, 855], [940, 910], [880, 990], [805, 1033]]],
  ['tan', [[764, 1140], [840, 1145], [848, 1230], [845, 1310], [820, 1368], [768, 1368]]],
  ['green', [[35, 1310], [45, 1255], [110, 1240], [160, 1265], [280, 1272], [303, 1300], [270, 1335], [160, 1340], [60, 1350]]],
  ['black', [[505, 1310], [550, 1270], [590, 1295], [603, 1345], [585, 1378], [540, 1378]]]
];

/* A flat wool rug with thick tufted patches standing up from it.
   finishes: body, and red, blue, green, tan, black. */
export function patchrug(spec) {
  const g = new T.Group();
  const W = spec.w, D = spec.d, k = W / 1000, base = 0.3;
  const cream = finishColor((spec.finish && spec.finish.body) || 'fabric:#f1ece0');
  const shades = { red: '#b3202a', blue: '#6fa3b8', green: '#a9b551', tan: '#dcb87c', black: '#232326' };
  box(g, W, base, D, finish(`fabric:${cream}:linen`), 0, base / 2, 0);
  // box textures stretch over the whole face, so give the weave its own inch-sized top
  const top = add(g, new T.PlaneGeometry(W, D), finish(`fabric:${cream}:linen`), 0, base + 0.01);
  const uv = top.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * D);
  top.rotation.x = -Math.PI / 2;
  PATCHES.forEach(([name, pts]) => {
    const color = finishColor((spec.finish && spec.finish[name]) || `fabric:${shades[name]}`);
    const curve = new T.CatmullRomCurve3(pts.map(([x, y]) => V(x * k - W / 2, 0, D / 2 - (y * D) / 1412)), true, 'catmullrom', 0.35);
    const s = new T.Shape(curve.getSpacedPoints(48).map((q) => new T.Vector2(q.x, q.z)));
    const geo = new T.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.3, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    add(g, geo, finish(`fabric:${color}:boucle`), 0, base + 0.16);
  });
  g.traverse((o) => { if (o.isMesh) o.userData.noCast = true; });
  return g;
}

/* ---------- tabletop ---------- */

/*
  A suitcase record player with rounded corners. Open, the lid leans back and a record is on; the size
  option 'closed' shuts it.  finishes: body, label (the record's).
*/
export function recordplayer(spec) {
  const g = new T.Group();
  const closed = spec.size === 'closed';
  const W = spec.w - (closed ? 0 : 0.5), H = 4.63, D = closed ? spec.d : 10.5;
  const skin = part(spec, 'body', 'leather:#eae7de'), black = finish('paint:#1a1a1c'), chrome = finish('metal:chrome');
  const zc = closed ? 0 : spec.d / 2 - D / 2 - 0.4, R = 2.6;
  // a shallow tray with rounded corners when seen from above
  const trace = (s, inset) => {
    const w = W / 2 - inset, d = D / 2 - inset, r = Math.max(0.2, R - inset);
    s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.absarc(w - r, -d + r, r, -Math.PI / 2, 0); s.lineTo(w, d - r); s.absarc(w - r, d - r, r, 0, Math.PI / 2);
    s.lineTo(-w + r, d); s.absarc(-w + r, d - r, r, Math.PI / 2, Math.PI); s.lineTo(-w, -d + r); s.absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5);
    return s;
  };
  const slabby = (h, inset = 0, rimOnly = 0) => {
    const s = trace(new T.Shape(), inset);
    if (rimOnly) s.holes.push(trace(new T.Path(), inset + rimOnly));
    const b = 0.18, geo = new T.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, b, 0);
    return geo;
  };
  const baseH = 2.9, lidH = H - baseH - 0.2;
  add(g, slabby(baseH), skin, 0, 0.2, zc);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => cyl(g, 0.4, 0.4, 0.25, black, a * (W / 2 - 2.4), 0, zc + b * (D / 2 - 2.2), 12));
  // carrying handle and latch on the front
  soft(g, 4, 0.5, 0.55, 0.2, skin, 0, 1.9, zc + D / 2 + 0.3);
  [-1, 1].forEach((s) => box(g, 0.7, 0.6, 0.5, chrome, s * 2.1, 1.9, zc + D / 2 + 0.08));
  if (closed) {
    add(g, slabby(lidH), skin, 0, baseH + 0.2, zc);
    box(g, 1, 0.9, 0.2, chrome, 0, baseH + 0.2, zc + D / 2 + 0.05);
    return g;
  }
  const yb = baseH + 0.2;
  add(g, slabby(0.12, 0.7), black, 0, yb - 0.02, zc);
  // the record overhangs the left and front of the case, as they do
  const rx = -1.7, rz = zc + 0.45, vinyl = material('vinyl', () => new T.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.32, envMapIntensity: 0.9,
    map: canvasTex(512, 512, (c, w) => {
      c.fillStyle = '#121214'; c.fillRect(0, 0, w, w);
      for (let i = 0; i < 46; i++) { c.strokeStyle = i % 9 === 0 ? 'rgba(0,0,0,0.9)' : `rgba(255,255,255,${0.03 + (i % 4) * 0.012})`; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, w / 2, 90 + i * 3.5, 0, 7); c.stroke(); }
    })
  }));
  const rad = Math.min(5.9, W / 2 + rx);
  cyl(g, 3.6, 3.6, 0.3, black, rx, yb, rz, 40);
  const disc = add(g, new T.CylinderGeometry(rad, rad, 0.1, 72), [black, vinyl, black], rx, yb + 0.42, rz);
  disc.userData.noCast = true;
  cyl(g, rad / 3, rad / 3, 0.03, part(spec, 'label', 'paint:#e5a21c'), rx, yb + 0.47, rz, 40);
  cyl(g, 0.12, 0.12, 0.4, chrome, rx, yb + 0.45, rz, 10);
  // the arm, its rest and two knobs
  const ax = W / 2 - 2.3, az = zc - D / 2 + 2.3;
  cyl(g, 0.75, 0.85, 0.7, black, ax, yb, az, 24);
  rod(g, V(ax, yb + 0.85, az - 0.5), V(ax + 0.1, yb + 0.7, az + 5.2), 0.16, 0.13, chrome, 10);
  const head = box(g, 0.6, 0.35, 1.3, black, ax - 0.1, yb + 0.65, az + 5.6);
  head.rotation.y = 0.35;
  [1.2, 2.6].forEach((dz) => cyl(g, 0.42, 0.45, 0.35, black, W / 2 - 1.2, yb + 0.05, zc + dz, 20));
  // the lid stands open on its hinge, hollow side forward
  const lid = new T.Group();
  add(lid, slabby(lidH, 0, 0.45), skin, 0, 0, D / 2);
  add(lid, slabby(0.45, 0.2), skin, 0, lidH - 0.45, D / 2);
  const mark = material('crosley-mark', () => new T.MeshBasicMaterial({
    transparent: true, depthWrite: false,
    map: canvasTex(256, 48, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#1c1c1e'; c.font = 'bold 34px Georgia, serif'; c.textAlign = 'center'; c.fillText('CROSLEY', w / 2, 36, w - 12); c.fillRect(8, 24, w - 16, 3); })
  }));
  const word = glowing(add(lid, new T.PlaneGeometry(2.9, 0.55), mark, 0, lidH - 0.5, D / 2));
  word.rotation.x = Math.PI / 2;
  lid.position.set(0, yb + 0.1, zc - D / 2 + 0.1);
  lid.rotation.x = -Math.PI / 2 - 0.28;
  g.add(lid);
  return g;
}
