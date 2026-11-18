/* Small things that sit on tables, shelves and counters: houseplants, vases, books, bowls and
   candles. Inches, origin at the center of the footprint on whatever the piece rests on, front
   toward +z. Leaves, petals, stems and fruit are merged into one mesh per material, so a bouquet
   costs a few draw calls rather than hundreds. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finish, finishColor, part } from './finishes.js';
import { box, clamp, opt, scaleUV, seeded, soft } from './parts.js';

const UP = new T.Vector3(0, 1, 0);

// Seeded by the item alone, so choosing another color never rearranges stems or fruit.
const seedOf = (spec) => {
  let s = 23;
  for (const ch of spec.id || '') s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  return s || 23;
};

const kindOf = (desc) => (desc || '').split(':')[0];
const hexOf = (desc, fallback) => {
  const a = (desc || '').split(':')[1];
  return /^#[0-9a-f]{3,8}$/i.test(a || '') ? a : fallback;
};

const made = new Map();
// A material made here rather than from a finish description, shared by key. Do not modify.
function material(key, make) {
  let m = made.get(key);
  if (!m) made.set(key, (m = make()));
  return m;
}
const satin = (color, roughness = 0.55) =>
  material(`satin|${color}|${roughness}`, () => new T.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.45 }));

/**
 * Clear glass that shows its edges: almost invisible where it faces you and more solid where
 * the surface turns away, the way a glass vase reads against a pale wall. Shared; do not modify.
 */
export function clearGlass(color = '#cfe3ea') {
  return material(`glass|${color}`, () => {
    const m = new T.MeshStandardMaterial({ color, roughness: 0.05, transparent: true, opacity: 0.1, depthWrite: false, envMapIntensity: 1.2 });
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', [
        'float edgeOn = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));',
        'diffuseColor.a = mix(diffuseColor.a, 0.75, edgeOn * edgeOn * edgeOn);',
        '#include <opaque_fragment>'
      ].join('\n'));
    };
    m.customProgramCacheKey = () => 'kit-clear-glass';
    return m;
  });
}

/* ---------- geometry helpers ---------- */

// Many small parts become one mesh.
function merge(g, geos, mat) {
  if (!geos.length) return null;
  const mesh = new T.Mesh(mergeGeometries(geos), mat);
  geos.forEach((x) => x.dispose());
  g.add(mesh);
  return mesh;
}

const basis = new T.Matrix4();
// A copy of a template geometry turned so its x, y and z axes lie along X, Y and Z, scaled, at P.
function orient(geo, P, X, Y, Z, s) {
  const k = typeof s === 'number' ? new T.Vector3(s, s, s) : s;
  return geo.clone().applyMatrix4(basis.makeBasis(X, Y, Z).scale(k).setPosition(P));
}

// Any unit vector at right angles to v.
const across = (v) => new T.Vector3().crossVectors(v, Math.abs(v.y) < 0.9 ? UP : new T.Vector3(1, 0, 0)).normalize();

// Points along a smooth curve through [radius, height] pairs given in fractions of R and H.
const outline = (pairs, R, H, n = 56) => new T.SplineCurve(pairs.map(([r, y]) => new T.Vector2(r * R, y * H))).getSpacedPoints(n);

/*
  A turned vessel with a real wall: across the base, up the outside, over a rounded lip and down
  the inside to a flat floor at floorY. `outside` runs from the foot to the lip, in inches.
  Returns the inside as points from the lip down to the middle of the floor.
*/
function vessel(g, outside, wall, floorY, mat, segs = 48) {
  const n = outside.length;
  const end = outside[n - 1];
  const tan = end.clone().sub(outside[n - 2]).normalize();
  const out = new T.Vector2(tan.y, -tan.x);
  const pts = [new T.Vector2(0, 0), ...outside];
  const c = end.clone().addScaledVector(out, -wall / 2);
  for (let k = 1; k < 8; k++) {
    const a = (k / 8) * Math.PI;
    pts.push(c.clone().addScaledVector(out, (Math.cos(a) * wall) / 2).addScaledVector(tan, (Math.sin(a) * wall) / 2));
  }
  // the inside follows the outside one wall thickness in, down to the floor
  const inside = [];
  for (let i = n - 1; i >= 0; i--) {
    const t = outside[Math.min(n - 1, i + 1)].clone().sub(outside[Math.max(0, i - 1)]).normalize();
    const q = outside[i].clone().addScaledVector(new T.Vector2(t.y, -t.x), -wall);
    const prev = inside[inside.length - 1];
    if (q.y <= floorY || q.x <= 0.02) {
      if (prev && prev.y > floorY && prev.y > q.y) inside.push(new T.Vector2(prev.x + ((q.x - prev.x) * (prev.y - floorY)) / (prev.y - q.y), floorY));
      break;
    }
    inside.push(q);
  }
  inside.push(new T.Vector2(0, floorY));
  pts.push(...inside);
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += pts[i].distanceTo(pts[i - 1]);
  const geo = new T.LatheGeometry(pts, segs);
  scaleUV(geo, 2 * Math.PI * Math.max(...outside.map((q) => q.x)), length);
  g.add(new T.Mesh(geo, mat));
  return inside;
}

// The inside radius of a vessel at height y, from the points vessel() returns.
function insideAt(inside, y) {
  if (y >= inside[0].y) return inside[0].x;
  for (let i = 1; i < inside.length; i++) {
    const a = inside[i - 1], b = inside[i];
    if (a.y !== b.y && (y - a.y) * (y - b.y) <= 0) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
  }
  return 0;
}

// A stem along a smooth curve through `pts`, tapering from r0 at its start to r1 at its end.
function stalk(pts, r0, r1, radial = 5) {
  const path = new T.CatmullRomCurve3(pts, false, 'centripetal');
  const segs = Math.max(6, Math.min(48, pts.length * 2));
  const geo = new T.TubeGeometry(path, segs, 1, radial, false);
  const pos = geo.attributes.position, c = new T.Vector3(), v = new T.Vector3();
  for (let i = 0; i <= segs; i++) {
    path.getPointAt(i / segs, c);
    const rad = r0 + (r1 - r0) * (i / segs);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(rad).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return geo;
}

/*
  A leaf or petal one inch long, base at the origin, pointing along +y and facing +z. `widest`
  moves the widest point toward the tip (above 1) or the base (below 1), `curl` bends it toward
  its face (negative droops it) and `fold` lifts the midrib into a shallow V.
*/
function bladeGeo(width, { widest = 0.85, curl = 0, fold = 0.2, rows = 7 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const half = (width / 2) * Math.pow(Math.sin(Math.PI * Math.pow(t, widest)), 0.75);
    const z = curl * t * t;
    pos.push(-half, t, z, 0, t, z + fold * half, half, t, z);
    uv.push(0, t, 0.5, t, 1, t);
  }
  for (let i = 0; i < rows; i++) {
    const a = i * 3;
    idx.push(a, a + 1, a + 4, a, a + 4, a + 3, a + 1, a + 2, a + 5, a + 1, a + 5, a + 4);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// A round leaf of radius 1 facing +z, its edge lifted toward its face by `cup`.
function discGeo(cup = 0.15, seg = 18) {
  const pos = [0, 0, 0], uv = [0.5, 0.5], idx = [];
  for (const ring of [0.55, 1]) {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * ring, Math.sin(a) * ring, cup * ring * ring);
      uv.push(0.5 + (Math.cos(a) * ring) / 2, 0.5 + (Math.sin(a) * ring) / 2);
    }
  }
  for (let k = 0; k < seg; k++) {
    const k1 = (k + 1) % seg;
    idx.push(0, 1 + k, 1 + k1, 1 + k, 1 + seg + k, 1 + seg + k1, 1 + k, 1 + seg + k1, 1 + k1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Leaves set along part of a stem (from and to are fractions of its length), spiralling round
// it and angled out toward its tip. With `tip`, they get smaller toward the end and the last one
// carries straight on from it.
function leavesAlong(out, leaf, pts, from, to, count, size, angle, r, tip = false) {
  const last = pts.length - 1;
  for (let k = 0; k < count; k++) {
    const f = from + (to - from) * (count > 1 ? k / (count - 1) : 0.5);
    const i = clamp(Math.round(f * last), 1, last);
    const tan = pts[Math.min(last, i + 1)].clone().sub(pts[i - 1]).normalize();
    const side = across(tan).applyAxisAngle(tan, k * 2.4 + r() * 0.6);
    const a = (tip && k === count - 1 ? 0.2 : angle) * (0.8 + r() * 0.4);
    const L = tan.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).normalize();
    let W = new T.Vector3().crossVectors(L, UP);
    if (W.lengthSq() < 1e-4) W = across(L);
    W.normalize();
    const N = new T.Vector3().crossVectors(W, L).normalize();
    out.push(orient(leaf, pts[i], W, L, N, size * (0.8 + r() * 0.35) * (tip ? 1 - 0.3 * (k / count) ** 2 : 1)));
  }
}

// A color a little lighter (dl above 0) or darker than `hex`.
function tone(hex, dl) {
  const c = new T.Color(hex), hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, T.SRGBColorSpace);
  return '#' + c.setHSL(hsl.h, hsl.s, clamp(hsl.l + dl, 0, 1), T.SRGBColorSpace).getHexString();
}

/* ---------- vases ---------- */

// Outsides of turned shapes as [radius, height] in fractions of the piece's radius and height,
// from the foot to the lip. A smooth curve is drawn through them.
const SHAPES = {
  bottle: [[0.62, 0], [0.86, 0.04], [0.98, 0.15], [1, 0.28], [0.92, 0.43], [0.66, 0.55], [0.4, 0.64], [0.3, 0.73], [0.28, 0.86], [0.31, 0.95], [0.37, 1]],
  round: [[0.6, 0], [0.84, 0.05], [0.98, 0.22], [1, 0.4], [0.93, 0.6], [0.76, 0.77], [0.6, 0.87], [0.55, 0.94], [0.59, 1]],
  cylinder: [[0.94, 0], [0.99, 0.012], [1, 0.04], [1, 0.3], [1, 0.65], [1, 1]],
  bowl: [[0.4, 0], [0.42, 0.03], [0.41, 0.075], [0.46, 0.11], [0.6, 0.22], [0.77, 0.4], [0.9, 0.64], [0.97, 0.85], [1, 1]]
};

// Water standing in a glass vessel up to `level`.
function water(g, inside, level) {
  const pts = [];
  const up = inside.slice().reverse();
  for (let i = 0; i < up.length; i++) {
    const q = up[i];
    if (q.y >= level) {
      const p = up[i - 1];
      pts.push(new T.Vector2(Math.max(0, p.x + ((q.x - p.x) * (level - p.y)) / (q.y - p.y) - 0.03), level));
      break;
    }
    pts.push(new T.Vector2(Math.max(0, q.x - 0.03), q.y + 0.02));
  }
  pts.push(new T.Vector2(0, level));
  g.add(new T.Mesh(new T.LatheGeometry(pts, 40), clearGlass('#c3ddd6')));
}

// Pulls the part of a stem below the lip in from the walls of the vessel.
function keepInside(pts, inside, lip, rad) {
  for (const q of pts) {
    if (q.y > lip + 0.25) continue;
    const max = Math.max(0, insideAt(inside, Math.min(q.y, lip)) - rad - 0.06);
    const h = Math.hypot(q.x, q.z);
    if (h > max) {
      q.x *= max / h;
      q.z *= max / h;
    }
  }
  return pts;
}

// The middle of a flower: golden for pale and pink blooms, dark for red ones, brown for yellow.
function heartColor(bloom) {
  const hsl = { h: 0, s: 0, l: 0 };
  new T.Color(bloom).getHSL(hsl, T.SRGBColorSpace);
  const hue = hsl.h * 360;
  if (hsl.s > 0.35 && (hue < 20 || hue > 330) && hsl.l < 0.6) return '#2b2420';
  if (hsl.s > 0.4 && hue >= 35 && hue <= 70) return '#6b4a26';
  return '#d6a43a';
}

// One open flower facing along `dir`: two rings of cupped petals round a domed middle.
function flower(petals, hearts, petal, ball, P, dir, size, twist) {
  const side0 = across(dir);
  for (const [count, lift, scale, offset] of [[8, 0.32, 1, 0], [6, 0.95, 0.74, 0.4]]) {
    for (let k = 0; k < count; k++) {
      const radial = side0.clone().applyAxisAngle(dir, twist + offset + (k / count) * Math.PI * 2);
      const L = dir.clone().multiplyScalar(Math.sin(lift)).addScaledVector(radial, Math.cos(lift)).normalize();
      const X = new T.Vector3().crossVectors(L, dir).normalize();
      const Z = new T.Vector3().crossVectors(X, L).normalize();
      petals.push(orient(petal, P.clone().addScaledVector(radial, size * 0.03), X, L, Z, (size / 2) * scale));
    }
  }
  const X = across(dir), Z = new T.Vector3().crossVectors(X, dir).normalize();
  hearts.push(orient(ball, P.clone().addScaledVector(dir, size * 0.05), X, dir, Z, new T.Vector3(size * 0.15, size * 0.08, size * 0.15)));
}

// A pampas plume along +y from its base, fullest a third of the way up and drooping toward +x.
function plumeGeo(len, rad, droop) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    pts.push(new T.Vector2(Math.max(0.001, rad * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8) * (1 - 0.2 * t)), t * len));
  }
  const geo = new T.LatheGeometry(pts, 12);
  scaleUV(geo, 2 * Math.PI * rad, len);
  // a gentle bend; the lathe's own normals are close enough, and recomputing them would show the seam
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / len;
    pos.setX(i, pos.getX(i) + droop * len * t * t);
  }
  return geo;
}

/*
  Vase. Width and depth are the spread of whatever is in it; height is the overall height.
  params: shape (bottle | round | cylinder), stems (none | branches | flowers | grass).
  finishes: body (glass gives clear glass, with water when something stands in it), stems, and
  blooms (the flowers, the pampas plumes, or the leaves on branches).
*/
export function vase(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const stems = opt(p, 'stems', 'branches');
  const spread = Math.min(spec.w, spec.d) / 2, H = spec.h;
  const empty = stems === 'none';
  const vh = empty ? H : clamp(H * (stems === 'flowers' ? 0.5 : 0.42), 3.5, 16);
  const R = empty ? spread : clamp(spread * 0.45, 1.6, 4.5);
  const desc = (spec.finish && spec.finish.body) || 'ceramic:#e9e4da';
  const glass = kindOf(desc) === 'glass';
  const wall = clamp(R * 0.07, 0.14, 0.3);
  const floorY = glass ? clamp(vh * 0.08, 0.4, 1) : clamp(vh * 0.05, 0.25, 0.6);
  const body = glass ? clearGlass(hexOf(desc, '#cfe3ea')) : finish(desc);
  const inside = vessel(g, outline(SHAPES[opt(p, 'shape', 'bottle')] || SHAPES.round, R, vh - wall / 2), wall, floorY, body);
  if (empty) return g;
  if (glass) water(g, inside, floorY + (vh - floorY) * 0.42);

  const r = seeded(seedOf(spec));
  const stemDesc = (spec.finish && spec.finish.stems) || (stems === 'branches' ? 'paint:#6b5a48' : stems === 'grass' ? 'paint:#cdb88f' : 'leaf:#4d7a44');
  const bloomDesc = (spec.finish && spec.finish.blooms) || (stems === 'branches' ? 'leaf:#5f7f45' : stems === 'grass' ? 'fabric:#e8dcc2:boucle' : 'paint:#f1ede4');
  const n = stems === 'flowers' ? 8 : stems === 'grass' ? 9 : 7;
  const stemR = stems === 'branches' ? 0.13 : stems === 'grass' ? 0.07 : 0.09;
  const lip = vh;
  // the narrowest part of the inside above the belly, which every stem has to pass through
  const neck = Math.min(...inside.filter((q) => q.y > floorY + (lip - floorY) * 0.35).map((q) => q.x));
  const stalks = [], leaves = [], heads = [], hearts = [];
  const leaf = bladeGeo(stems === 'flowers' ? 0.22 : 0.44, { curl: stems === 'flowers' ? -0.25 : -0.1, fold: 0.25 });
  const petal = bladeGeo(0.78, { widest: 1.7, curl: 0.35, fold: 0.04 });
  const ball = new T.SphereGeometry(1, 10, 6);
  const size = clamp(spread * 0.55, 1.8, 3.6);
  const plume = clamp((H - vh) * 0.55, 4, 14);

  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.9;
    const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    const k = i === 0 ? 0.08 : 0.25 + r() * 0.75;
    let reach, top;
    if (stems === 'flowers') {
      // a domed bunch: the middle stems stand tallest
      reach = (spread - size / 2) * k;
      top = H - size * 0.3 - k * k * (H - vh) * 0.28;
    } else if (stems === 'grass') {
      // a fan: the outer stems lean further and stand a little lower
      reach = Math.max(0.5, spread - plume * 0.35) * k;
      top = H - plume * 0.88 - k * k * (H - vh - plume) * 0.35 - r() * plume * 0.1;
    } else {
      reach = spread * (0.45 + 0.5 * k);
      top = H * (i === 0 ? 1 : 0.8 + r() * 0.18);
    }
    const baseY = floorY + 0.3;
    const B = out.clone().multiplyScalar(-neck * 0.5 * r()).setY(baseY);
    const M = out.clone().multiplyScalar(neck * (0.15 + 0.4 * r())).setY(lip);
    const U = M.clone().addScaledVector(M.clone().sub(B).normalize(), (top - lip) * 0.4).addScaledVector(out, reach * 0.12);
    const tip = out.clone().multiplyScalar(reach).setY(top);
    const pts = keepInside(new T.CatmullRomCurve3([B, M, U, tip], false, 'centripetal').getPoints(28), inside, lip, stemR);
    stalks.push(stalk(pts, stemR, stemR * (stems === 'branches' ? 0.4 : 0.7)));
    const end = pts[pts.length - 1], dir = end.clone().sub(pts[pts.length - 3]).normalize();
    const above = pts.findIndex((q) => q.y > lip + 0.5) / (pts.length - 1);

    if (stems === 'flowers') {
      flower(heads, hearts, petal, ball, end, dir, size * (0.85 + r() * 0.3), r() * 6);
      leavesAlong(leaves, leaf, pts, above + 0.04, above + 0.22, 1 + (i % 2), 3 * (0.8 + r() * 0.3), 0.45, r);
    } else if (stems === 'grass') {
      const bend = out.clone().addScaledVector(dir, -out.dot(dir));
      const X = bend.lengthSq() > 1e-4 ? bend.normalize() : across(dir);
      const Z = new T.Vector3().crossVectors(X, dir).normalize();
      const geo = plumeGeo(plume * (0.8 + r() * 0.25), clamp(plume * 0.15, 0.6, 2) * (0.85 + r() * 0.3), 0.08 + k * 0.16);
      heads.push(geo.applyMatrix4(basis.makeBasis(X, dir, Z).setPosition(end.clone().addScaledVector(dir, -0.4))));
    } else {
      leavesAlong(leaves, leaf, pts, Math.max(above, 0.4), 1, 13, 1.9, 0.75, r, true);
      if (i % 2 === 0) {
        // a side twig from partway up, with its own leaves
        const at = Math.round(pts.length * 0.62);
        const s = pts[at], twigOut = across(dir).applyAxisAngle(dir, r() * 6);
        twigOut.y = Math.abs(twigOut.y);
        const len = 3 + r() * 1.5;
        const twig = [s.clone(), s.clone().addScaledVector(dir, len * 0.4).addScaledVector(twigOut, len * 0.25), s.clone().addScaledVector(dir, len * 0.75).addScaledVector(twigOut, len * 0.6)];
        stalks.push(stalk(twig, stemR * 0.55, stemR * 0.3, 4));
        leavesAlong(leaves, leaf, new T.CatmullRomCurve3(twig).getPoints(10), 0.3, 1, 6, 1.6, 0.75, r, true);
      }
    }
  }
  merge(g, stalks, finish(stemDesc));
  if (stems === 'flowers') {
    const color = finishColor(bloomDesc);
    merge(g, heads, finish(`leaf:${color}`));
    merge(g, hearts, satin(heartColor(color), 0.8));
    merge(g, leaves, finish(stemDesc));
  } else if (stems === 'grass') {
    merge(g, heads, finish(bloomDesc));
  } else {
    merge(g, leaves, finish(`leaf:${finishColor(bloomDesc)}`));
  }
  [leaf, petal, ball].forEach((x) => x.dispose());
  return g;
}

/* ---------- houseplant ---------- */

/*
  A small potted houseplant for a table or shelf: round leaves on fine stalks rising from the
  middle of the pot, larger and wider spread below, small and upright on top.
  finishes: pot, leaves.
*/
export function houseplant(spec) {
  const g = new T.Group();
  const W = spec.w, D = spec.d, H = spec.h;
  const spread = Math.min(W, D) / 2;
  const r = seeded(seedOf(spec));
  const potH = clamp(H * 0.4, 2.5, 8), potR = clamp(spread * 0.55, 1.6, 5);
  const wall = clamp(potR * 0.06, 0.12, 0.25);
  const potPts = [[0.74, 0], [0.77, 0.01], [0.79, 0.04], [0.85, 0.45], [0.89, 0.77], [0.91, 0.79], [0.97, 0.8], [0.99, 0.83], [1, 0.95], [1, 1]];
  const inside = vessel(g, potPts.map(([x, y]) => new T.Vector2(x * potR, y * (potH - wall / 2))), wall, potH * 0.3, part(spec, 'pot', 'ceramic:#e9e4da'), 40);
  const soilY = potH * 0.86;
  const soil = new T.Mesh(new T.CircleGeometry(insideAt(inside, soilY) + 0.02, 32), satin('#3a2e25', 0.95));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = soilY;
  g.add(soil);

  const leafDesc = (spec.finish && spec.finish.leaves) || 'leaf:#3d6e33';
  const lighter = tone(finishColor(leafDesc), 0.06);
  const disc = discGeo(0.16);
  const stalks = [], dark = [], light = [];
  const n = clamp(Math.round(spread * 3.6), 9, 22);
  const stemTop = soilY + (H - soilY) * 0.55;
  const lean = new T.Vector3((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
  stalks.push(stalk([new T.Vector3(0, soilY - 0.3, 0), new T.Vector3(0, (soilY + stemTop) / 2, 0).add(lean.clone().multiplyScalar(0.5)), new T.Vector3(0, stemTop, 0).add(lean)], 0.2, 0.1, 6));
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1);
    const rad = clamp(spread * 0.3, 0.6, 1.8) * (1 - 0.45 * f) * (0.85 + r() * 0.25);
    const a = k * 2.4 + r() * 0.5;
    const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    const reach = (spread - rad) * (1 - 0.72 * f) * (0.8 + r() * 0.2);
    const y = soilY + 1.1 + (H - soilY - 1.1 - rad * 0.45) * Math.pow(f, 0.85);
    const S = new T.Vector3(0, soilY + (stemTop - soilY) * Math.min(1, f * 1.2), 0).add(lean.clone().multiplyScalar(Math.min(1, f * 1.2)));
    const E = out.clone().multiplyScalar(reach * 0.78).setY(y);
    const mid = S.clone().lerp(E, 0.5).addScaledVector(UP, 0.3 * S.distanceTo(E));
    stalks.push(stalk([S, mid, E], 0.06, 0.045, 4));
    // the leaf faces up and out, more upright the higher it is
    const tilt = 0.85 - 0.6 * f + (r() - 0.5) * 0.3;
    const N = UP.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(out, Math.sin(tilt)).normalize();
    const Y = out.clone().addScaledVector(N, -out.dot(N)).normalize();
    const X = new T.Vector3().crossVectors(Y, N).normalize();
    (k % 3 ? dark : light).push(orient(disc, E.clone().addScaledVector(Y, rad * 0.3), X, Y, N, rad));
  }
  merge(g, stalks, satin('#6f9150', 0.7));
  merge(g, dark, finish(leafDesc));
  merge(g, light, finish(`leaf:${lighter}`));
  disc.dispose();
  return g;
}

/* ---------- books ---------- */

// One hardcover lying flat with its spine toward +z: two boards, a page block set in from their
// edges, and a rounded spine with a label.
function hardcover(g, w, t, d, cover, pages, label) {
  const bt = clamp(t * 0.09, 0.05, 0.12);
  const o = clamp(Math.min(w, d) * 0.012, 0.07, 0.14);
  const sp = clamp(t * 0.32, 0.12, 0.45);
  soft(g, w, bt, d, 0.04, cover, 0, bt / 2, 0);
  soft(g, w, bt, d, 0.04, cover, 0, t - bt / 2, 0);
  box(g, w - 2 * o, t - 2 * bt + 0.02, d - o - sp, pages, 0, t / 2, (o - sp) / 2);
  soft(g, w, t, sp * 2, Math.min(t / 2 - 0.01, sp - 0.01), cover, 0, t / 2, d / 2 - sp);
  box(g, w * 0.34, t * 0.3, 0.04, label, w * 0.08, t / 2, d / 2 - 0.005);
}

/*
  A stack of books lying flat, spines toward the front, the biggest at the bottom.
  params: count (1 to 6). finishes: a, b, c are the cover colors.
*/
export function books(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const n = clamp(Math.round(opt(p, 'count', 3)), 1, 6);
  const r = seeded(seedOf(spec));
  const covers = [['a', 'paint:#2f4858'], ['b', 'paint:#e6d5bd'], ['c', 'paint:#8a8f7a']].map(([k, fallback]) => (spec.finish && spec.finish[k]) || fallback);
  const pages = satin('#f0eadb', 0.85);
  const raw = Array.from({ length: n }, () => 0.8 + r() * 0.45);
  const sum = raw.reduce((a, b) => a + b, 0);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = (spec.h * raw[i]) / sum;
    const w = spec.w * (1 - (i / n) * 0.1 - r() * 0.06), d = spec.d * (1 - (i / n) * 0.08 - r() * 0.05);
    const desc = covers[i % covers.length];
    const lum = new T.Color(finishColor(desc)).getHSL({ h: 0, s: 0, l: 0 }, T.SRGBColorSpace).l;
    const book = new T.Group();
    hardcover(book, w, t, d, finish(desc), pages, satin(lum > 0.55 ? '#3a3632' : '#e9dfc8', 0.6));
    book.position.set((r() - 0.5) * (spec.w - w), y, (r() - 0.5) * (spec.d - d));
    book.rotation.y = (r() - 0.5) * 0.16;
    g.add(book);
    y += t;
  }
  return g;
}

/* ---------- bowls and fruit ---------- */

// The height a ball of radius `rad` dropped at (x, z) comes to rest at, on the inside of the
// bowl or on balls already there.
function settle(balls, inside, x, z, rad) {
  const rho = Math.hypot(x, z);
  let y = -Infinity;
  for (let i = 1; i < inside.length; i++) {
    const a = inside[i - 1], b = inside[i];
    for (let k = 0; k <= 4; k++) {
      const dr = rho - (a.x + ((b.x - a.x) * k) / 4);
      if (Math.abs(dr) < rad) y = Math.max(y, a.y + ((b.y - a.y) * k) / 4 + Math.sqrt(rad * rad - dr * dr));
    }
  }
  for (const q of balls) {
    const dh = Math.hypot(x - q.x, z - q.z), rr = rad + q.r;
    if (dh < rr) y = Math.max(y, q.y + Math.sqrt(rr * rr - dh * dh));
  }
  return y;
}

// Fruit templates, each centered on the ball that stands in for it when settling.
function fruitShapes() {
  const lathe = (pairs, seg = 20) => new T.LatheGeometry(pairs.map(([r, y]) => new T.Vector2(r, y)), seg);
  const apple = lathe([[0, -0.78], [0.3, -0.86], [0.66, -0.76], [0.93, -0.42], [1, 0], [0.93, 0.42], [0.66, 0.72], [0.28, 0.82], [0.08, 0.7], [0, 0.66]]);
  const lemon = lathe([[0, -1.3], [0.12, -1.22], [0.3, -1.08], [0.72, -0.74], [0.96, -0.25], [1, 0], [0.96, 0.25], [0.72, 0.74], [0.3, 1.08], [0.12, 1.22], [0, 1.3]]);
  lemon.rotateZ(Math.PI / 2);
  const orange = new T.SphereGeometry(1, 22, 16);
  orange.scale(1, 0.95, 1);
  return { apple, lemon, orange };
}

/*
  Fruit piled in a bowl: one in the middle and a ring round it on the bottom, then a bunch of
  bananas and another piece on top. Each settles on the bowl or on what is under it.
*/
function fillFruit(g, inside, R, r) {
  const s0 = clamp(R * 0.24, 1, 1.7);
  const shapes = fruitShapes();
  const skins = {
    orange: satin('#e3842a', 0.6), lemon: satin('#e9c63f', 0.45), green: satin('#9dbb45', 0.38),
    red: satin('#ab352c', 0.32), banana: satin('#e8c64b', 0.55), stem: satin('#5b4a32', 0.8)
  };
  const geos = new Map();
  const add = (mat, geo) => (geos.get(mat) || geos.set(mat, []).get(mat)).push(geo);
  const balls = [];
  const put = (kind, x, z) => {
    const s = s0 * (kind === 'lemon' ? 0.8 : kind === 'orange' ? 1.02 : 0.96) * (0.94 + r() * 0.1);
    const rad = kind === 'apple-red' || kind === 'apple-green' ? s * 0.9 : s;
    const y = settle(balls, inside, x, z, rad);
    balls.push({ x, y, z, r: rad });
    const yaw = r() * Math.PI * 2;
    if (kind === 'lemon') {
      const geo = shapes.lemon.clone().scale(s, s, s);
      geo.rotateY(yaw).translate(x, y, z);
      add(skins.lemon, geo);
      // the long lemon also rests on its ends
      [-1, 1].forEach((e) => balls.push({ x: x + Math.cos(yaw) * s * 0.75 * e, y: y - s * 0.15, z: z - Math.sin(yaw) * s * 0.75 * e, r: s * 0.7 }));
    } else if (kind === 'orange') {
      add(skins.orange, shapes.orange.clone().scale(s, s, s).translate(x, y, z));
    } else {
      const tip = new T.Vector3(x, y + s * 0.62, z);
      add(kind === 'apple-red' ? skins.red : skins.green, shapes.apple.clone().scale(s, s, s).rotateY(yaw).translate(x, y, z));
      add(skins.stem, stalk([tip, tip.clone().add(new T.Vector3(0.08, s * 0.32, 0.05))], 0.06, 0.045, 4));
    }
  };
  // the bottom layer
  put('orange', 0, 0);
  const ring = clamp(Math.floor((2 * Math.PI * R * 0.5) / (2 * s0 * 1.05)), 3, 10);
  const kinds = ['apple-green', 'orange', 'lemon', 'apple-red', 'orange', 'apple-green', 'lemon', 'apple-red'];
  const turn = r() * Math.PI * 2;
  for (let i = 0; i < ring; i++) {
    const a = turn + (i / ring) * Math.PI * 2;
    put(kinds[i % kinds.length], Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5);
  }
  // a bunch of three bananas laid across the top, crown near one side
  const L = s0 * 4.6, rb = s0 * 0.4, yaw = turn + 0.6;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const local = (x, y, z) => new T.Vector3(x * cos - z * sin, y, x * sin + z * cos);
  const crown = -R * 0.5;
  const lines = [-1, 0, 1].map((k) => {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = crown + L * t * Math.cos(k * 0.22);
      const z = -0.22 * L * (1 - (2 * t - 1) ** 2) + L * t * Math.sin(k * 0.22) + k * rb * 0.6;
      const y = 0.1 * L * (2 * t - 1) ** 2 + (k === 0 ? rb * 0.5 : 0);
      pts.push(local(x, y, z));
    }
    return pts;
  });
  const radiusAt = (t) => rb * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.5);
  let lift = -Infinity;
  lines.forEach((pts) => pts.forEach((q, i) => {
    const rq = radiusAt(i / 12);
    lift = Math.max(lift, settle(balls, inside, q.x, q.z, rq) - q.y);
  }));
  lines.forEach((pts) => {
    pts.forEach((q) => (q.y += lift));
    const geo = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, 1, 5, false);
    const pos = geo.attributes.position, path = new T.CatmullRomCurve3(pts), c = new T.Vector3(), v = new T.Vector3();
    for (let i = 0; i <= 24; i++) {
      path.getPointAt(i / 24, c);
      for (let j = 0; j <= 5; j++) {
        const k = i * 6 + j;
        v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(Math.max(0.05, radiusAt(i / 24))).add(c);
        pos.setXYZ(k, v.x, v.y, v.z);
      }
    }
    add(skins.banana, geo);
    const tipDir = pts[12].clone().sub(pts[11]).normalize();
    add(skins.stem, new T.SphereGeometry(rb * 0.2, 6, 4).translate(...pts[12].clone().addScaledVector(tipDir, rb * 0.05).toArray()));
    pts.forEach((q, i) => balls.push({ x: q.x, y: q.y, z: q.z, r: radiusAt(i / 12) }));
  });
  const knot = lines[1][0].clone().add(local(-0.5, 0.1, 0));
  lines.forEach((pts) => add(skins.stem, stalk([knot, pts[0].clone().lerp(knot, 0.4), pts[1]], rb * 0.35, rb * 0.45, 5)));
  // a few more on top, clear of the bananas
  for (const [x, z, kind] of [[R * 0.25, R * 0.34, 'apple-red'], [-R * 0.2, R * 0.36, 'orange'], [R * 0.05, -R * 0.38, 'apple-green']]) {
    const q = local(x, 0, z);
    put(kind, q.x, q.z);
  }
  geos.forEach((list, mat) => merge(g, list, mat));
  Object.values(shapes).forEach((x) => x.dispose());
}

// Moss balls heaped in a bowl.
function fillMoss(g, inside, R, r, mat, mat2) {
  const balls = [], a = [], b = [];
  const s = R * 0.27;
  const spots = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047) * R * 0.5, Math.sin(i * 1.047) * R * 0.5])];
  spots.forEach(([x, z], i) => {
    const rad = s * (0.85 + r() * 0.3);
    const y = settle(balls, inside, x, z, rad);
    balls.push({ x, y, z, r: rad });
    const geo = new T.SphereGeometry(rad, 18, 12);
    scaleUV(geo, 2 * Math.PI * rad, Math.PI * rad);
    (i % 2 ? a : b).push(geo.translate(x, y, z));
  });
  merge(g, a, mat);
  merge(g, b, mat2);
}

/*
  A bowl on a low foot. params: fill (none | fruit | moss). finishes: body, fill (the moss).
*/
export function bowl(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const R = Math.min(spec.w, spec.d) / 2, H = spec.h;
  const fill = opt(p, 'fill', 'none');
  const bowlH = fill === 'none' ? H : clamp(H * 0.62, 1.5, H);
  const wall = clamp(R * 0.035, 0.14, 0.3);
  const inside = vessel(g, outline(SHAPES.bowl, R, bowlH - wall / 2), wall, bowlH * 0.08 + wall, part(spec, 'body', 'wood:walnut'), 56);
  const r = seeded(seedOf(spec));
  if (fill === 'fruit') fillFruit(g, inside, R, r);
  else if (fill === 'moss') fillMoss(g, inside, R, r, part(spec, 'fill', 'fabric:#6f8a4f:boucle'), finish('fabric:#58773f:boucle'));
  return g;
}

/* ---------- candles ---------- */

function roundedRect(w, d, r) {
  const s = new T.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// A flat tray with a low lip. Returns the height of its floor.
function tray(g, w, d, mat) {
  const r = Math.min(1.1, d * 0.22, w * 0.22);
  const lip = clamp(Math.min(w, d) * 0.045, 0.18, 0.35);
  soft(g, w, 0.3, d, 0.12, mat, 0, 0.15, 0);
  const ring = roundedRect(w - 0.1, d - 0.1, r);
  ring.holes.push(roundedRect(w - 0.1 - 2 * lip, d - 0.1 - 2 * lip, Math.max(0.05, r - lip)));
  const geo = new T.ExtrudeGeometry(ring, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  const m = new T.Mesh(geo, mat);
  m.position.y = 0.3;
  g.add(m);
  return 0.3;
}

// A candle flame, white at the base and amber at the tip. It glows, so it casts no shadow.
function flame(g, x, y, z) {
  const geo = new T.LatheGeometry([[0, 0], [0.11, 0.07], [0.15, 0.2], [0.12, 0.38], [0.06, 0.58], [0, 0.74]].map(([a, b]) => new T.Vector2(a, b)), 14);
  const colors = [], base = new T.Color('#fff6dc'), tip = new T.Color('#ffaa3c'), c = new T.Color();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    c.copy(base).lerp(tip, Math.min(1, pos.getY(i) / 0.6));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const m = new T.Mesh(geo, material('flame', () => new T.MeshBasicMaterial({ vertexColors: true })));
  m.position.set(x, y, z);
  m.userData.noShadow = true;
  g.add(m);
}

/*
  Pillar candles on a small tray, lit. params: count (1 to 5). finishes: body (wax), tray.
*/
export function candles(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const n = clamp(Math.round(opt(p, 'count', 3)), 1, 5);
  const r = seeded(seedOf(spec));
  const wax = part(spec, 'body', 'paint:#f3eee2');
  const wick = satin('#2a2623', 0.9);
  const floor = tray(g, spec.w, spec.d, part(spec, 'tray', 'metal:brass'));
  const cr = clamp(Math.min(spec.d * 0.34, spec.w / (n * 2.25)), 0.7, 2);
  // a tall, a middling and a short one, in an order that suits the piece
  const heights = [1, 0.72, 0.5, 0.86, 0.6].slice(0, n);
  for (let i = heights.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [heights[i], heights[j]] = [heights[j], heights[i]];
  }
  const tallest = spec.h - floor - 1.05;
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : -spec.w / 2 + cr * 1.25 + (i / (n - 1)) * (spec.w - cr * 2.5);
    const z = n > 2 ? (i % 2 ? 0.22 : -0.22) * Math.max(0, spec.d - 2 * cr) : 0;
    const h = Math.max(1, tallest * heights[i]);
    // straight sides, a softened top edge and a shallow pool where the wax has melted
    const profile = [[0, 0], [cr, 0], [cr, h - 0.22], [cr - 0.05, h - 0.05], [cr - 0.16, h], [cr - 0.3, h - 0.04], [cr * 0.55, h - 0.16], [0, h - 0.2]];
    const body = new T.Mesh(new T.LatheGeometry(profile.map(([a, b]) => new T.Vector2(a, b)), 36), wax);
    body.position.set(x, floor, z);
    g.add(body);
    const top = floor + h - 0.2;
    g.add(new T.Mesh(stalk([new T.Vector3(x, top - 0.05, z), new T.Vector3(x + 0.02, top + 0.2, z), new T.Vector3(x + 0.06, top + 0.38, z + 0.02)], 0.035, 0.03, 4), wick));
    flame(g, x + 0.06, top + 0.33, z + 0.02);
  }
  return g;
}
