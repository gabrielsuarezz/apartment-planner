/*
  Lights that hang from the ceiling. Inches, origin at the center of the footprint on the floor
  like every other piece; the light itself hangs well above it.

    spec.w, spec.d   the fixture's footprint (a linear light runs along x)
    spec.h           the height of the fixture body alone, without its cord
    spec.elev        the height of the bottom of the fixture above the floor
    spec.ceilingIn   the ceiling height when the piece is in a room. Thumbnails and the gallery
                     leave it out and get a short cord instead.

  The body runs from elev to elev + h, and a cord rises from its top to a small canopy against
  the ceiling. Glowing parts (bulbs, diffusers, lit linings, opal glass) cast no shadow.

  params: style (drum | globe | dome | cone | sputnik | saucer | planets | linear). A sputnik is a metal
  hub with arms radiating to bare bulbs; a saucer a wide, flattened opal shade; planets six
  painted metal globes on rods that tip up and down in turn, each with its own finish (green, teal,
  purple, sky, yellow, red). A linear light is a slim bar lit from
  below, or with shades (2 to 8) a row of small shades on a rail, shaped by shade (drum | globe
  | dome | cone).
  finishes: shade, metal (cord, canopy and hardware). A globe's shade color is its glass, lit
  from inside; 'glass' makes it clear, with the bulb showing.
*/
import * as T from 'three';
import { finish, finishColor, part } from './finishes.js';
import { clamp, cyl, opt, rod, scaleUV, soft, V } from './parts.js';
import { clearGlass } from './tabletop.js';

/** Cord drawn above the fixture when there is no ceiling to reach (thumbnails, the gallery). */
const SHORT_CORD = 18;
const CANOPY = { r: 2.5, h: 1 };
const SHADE = { drum: 'fabric:#ece6d9:linen', globe: 'paper:#f6f2ea', dome: 'metal:black', cone: 'metal:black', sputnik: 'metal:brass', saucer: 'paper:#f6f2ea', planets: 'metal:white', linear: 'metal:black' };

const made = new Map();
// A material made here rather than from a finish description, shared by key. Do not modify.
function material(key, make) {
  let m = made.get(key);
  if (!m) made.set(key, (m = make()));
  return m;
}
const bulb = () => material('bulb', () => new T.MeshBasicMaterial({ color: '#fff4de' }));
// A surface lit from within or behind: diffusers and the insides of shades.
const lit = (color, side = T.FrontSide) =>
  material(`lit|${color}|${side}`, () => new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.85, roughness: 0.75, side, envMapIntensity: 0.3 }));
// Opal glass: glossy, and glowing from the bulb inside.
const opal = (color) =>
  material(`opal|${color}`, () => new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.14, envMapIntensity: 0.8 }));
// Fabric and paper shades glow a little, the way a lit shade does; other shades are as finished.
function shadeMat(desc) {
  const kind = desc.split(':')[0];
  if (kind !== 'fabric' && kind !== 'paper') return finish(desc);
  return material(`shade|${desc}`, () => {
    const m = finish(desc).clone();
    m.emissive.set(finishColor(desc));
    m.emissiveIntensity = kind === 'paper' ? 0.5 : 0.3;
    return m;
  });
}

function add(g, geo, mat, x, y, z) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
// Marks a mesh that gives light, so it neither casts nor receives shadows.
function glowing(m) {
  m.userData.noShadow = true;
  return m;
}
function rim(g, mat, x, y, z, r, tube) {
  const ring = add(g, new T.TorusGeometry(r, tube, 8, 72), mat, x, y, z);
  ring.rotation.x = Math.PI / 2;
}

/*
  The shades. Each draws one with its bottom at y0 and its top at y1, centered on (x, z), and
  returns the height its cord or stem attaches at. m holds the materials.
*/

// A fabric drum: the shade with a lit lining, a diffuser across the bottom, and a spider
// holding the socket at the top.
function drum(g, m, x, z, y0, y1, R) {
  const h = y1 - y0;
  const side = new T.CylinderGeometry(R, R, h, 72, 1, true);
  scaleUV(side, 2 * Math.PI * R, h);
  add(g, side, m.shade, x, y0 + h / 2, z);
  glowing(add(g, new T.CylinderGeometry(R - 0.06, R - 0.06, h - 0.04, 72, 1, true), lit('#f6eddc', T.BackSide), x, y0 + h / 2, z));
  rim(g, m.shade, x, y0, z, R - 0.03, 0.07);
  rim(g, m.shade, x, y1, z, R - 0.03, 0.07);
  const diffuser = glowing(add(g, new T.CircleGeometry(R - 0.08, 64), lit('#fbf6ec', T.DoubleSide), x, y0 + 0.35, z));
  diffuser.rotation.x = Math.PI / 2;
  const hub = y1 - 0.5;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6;
    rod(g, V(x, hub, z), V(x + Math.cos(a) * (R - 0.1), y1 - 0.12, z + Math.sin(a) * (R - 0.1)), 0.07, 0.07, m.metal, 6);
  }
  cyl(g, 0.65, 0.65, 2.6, m.metal, x, hub - 2.2, z, 16);
  const br = clamp(R * 0.15, 0.9, 1.7);
  glowing(add(g, new T.SphereGeometry(br, 20, 14), bulb(), x, hub - 2.2 - br * 0.85, z));
  return hub + 0.4;
}

// A glass globe held at its neck by a fitter. Opal glass glows; clear glass shows the bulb.
function globe(g, m, x, z, y0, y1, R) {
  const rg = Math.min(R, (y1 - y0) * 0.46);
  const cy = y0 + rg;
  const clear = m.shadeDesc.split(':')[0] === 'glass';
  const glass = clear ? clearGlass('#dce8e5') : opal(finishColor(m.shadeDesc));
  glowing(add(g, new T.SphereGeometry(rg, 48, 32), glass, x, cy, z));
  const neck = clamp(rg * 0.32, 0.8, 3.2);
  const neckY = cy + Math.sqrt(Math.max(0, rg * rg - neck * neck));
  const galleryH = clamp((y1 - neckY) * 0.5, 0.6, 1.6);
  cyl(g, neck + 0.18, neck + 0.1, galleryH, m.metal, x, neckY - 0.3, z, 36);
  const capY = neckY - 0.3 + galleryH;
  if (y1 > capY + 0.1) cyl(g, Math.min(0.6, neck * 0.5), neck * 0.62, y1 - capY, m.metal, x, capY, z, 24);
  if (clear) {
    cyl(g, 0.55, 0.55, neckY - cy - rg * 0.2, m.metal, x, cy + rg * 0.2, z, 12);
    glowing(add(g, new T.SphereGeometry(clamp(rg * 0.22, 0.8, 1.8), 20, 14), bulb(), x, cy, z));
  }
  return y1;
}

// Outside of a shade turned from a profile of [radius, height] points running from the rim up,
// with a lit inside one skin's thickness in.
function shell(g, m, x, z, y0, pts, R) {
  const outer = new T.LatheGeometry(pts, 72);
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += pts[i].distanceTo(pts[i - 1]);
  scaleUV(outer, 2 * Math.PI * R, length);
  add(g, outer, m.shade, x, y0, z);
  const inner = pts.slice().reverse().map((q) => new T.Vector2(Math.max(0.01, q.x - 0.07), q.y - 0.05));
  glowing(add(g, new T.LatheGeometry(inner, 72), lit('#f7f1e6'), x, y0, z));
  rim(g, m.shade, x, y0, z, R - 0.05, 0.1);
}

// A spun dome on a short neck, white and lit inside.
function dome(g, m, x, z, y0, y1, R) {
  const h = y1 - y0;
  const neckH = clamp(h * 0.16, 0.8, 2.5), neckR = clamp(R * 0.12, 0.6, 1.6);
  const hd = h - neckH;
  const pairs = [[1, 0], [0.985, 0.05], [0.93, 0.2], [0.8, 0.45], [0.58, 0.72], [0.34, 0.92], [neckR / R, 1]];
  shell(g, m, x, z, y0, new T.SplineCurve(pairs.map(([r, y]) => new T.Vector2(r * R, y * hd))).getSpacedPoints(40), R);
  cyl(g, neckR, neckR * 1.08, neckH + 0.2, m.metal, x, y1 - neckH - 0.2, z, 24);
  const br = clamp(R * 0.16, 0.7, 2);
  glowing(add(g, new T.SphereGeometry(br, 20, 14), bulb(), x, y0 + hd * 0.42, z));
  return y1;
}

// A straight cone, wide at the bottom, under a small cap, lit inside.
function cone(g, m, x, z, y0, y1, R) {
  const h = y1 - y0;
  const capH = clamp(h * 0.1, 0.6, 2), hc = h - capH;
  const rt = clamp(R * 0.2, 0.7, 2.2);
  shell(g, m, x, z, y0, [new T.Vector2(R, 0), new T.Vector2((R + rt) / 2, hc / 2), new T.Vector2(rt, hc)], R);
  cyl(g, Math.min(0.6, rt * 0.6), rt + 0.08, capH + 0.1, m.metal, x, y1 - capH - 0.1, z, 24);
  const br = clamp(R * 0.15, 0.7, 1.6);
  glowing(add(g, new T.SphereGeometry(br, 20, 14), bulb(), x, y0 + hc * 0.4, z));
  return y1;
}

// A metal hub with arms radiating evenly in every direction, each ending in a bare bulb.
function sputnik(g, m, x, z, y0, y1, R) {
  const cy = (y0 + y1) / 2, reach = Math.min(R, (y1 - y0) / 2) - 1.2;
  const hub = add(g, new T.SphereGeometry(clamp(R * 0.1, 1.2, 2.6), 24, 16), m.shade, x, cy, z);
  hub.castShadow = true;
  const n = 18;
  for (let k = 0; k < n; k++) {
    // spread the arms with a golden-angle spiral, flattened a little toward the horizontal
    const yv = 1 - (2 * (k + 0.5)) / n, rr = Math.sqrt(1 - yv * yv), a = k * 2.39996;
    const d = V(Math.cos(a) * rr, yv * 0.7, Math.sin(a) * rr).normalize();
    const end = V(x + d.x * reach, cy + d.y * reach, z + d.z * reach);
    rod(g, V(x, cy, z), end, 0.13, 0.13, m.shade, 6);
    cyl(g, 0.32, 0.3, 0.8, m.shade, end.x, end.y - 0.4, end.z, 8);
    glowing(add(g, new T.SphereGeometry(0.75, 12, 8), bulb(), end.x + d.x * 0.6, end.y + d.y * 0.6, end.z + d.z * 0.6));
  }
  rod(g, V(x, cy, z), V(x, y1, z), 0.3, 0.3, m.shade, 8);
  return y1;
}

// A wide, flattened opal shade with a small metal cap: the saucer, or bubble, lamp.
function saucer(g, m, x, z, y0, y1, R) {
  const h = y1 - y0, cy = y0 + h * 0.45;
  const s = glowing(add(g, new T.SphereGeometry(R, 48, 24), opal(finishColor(m.shadeDesc)), x, cy, z));
  s.scale.set(1, (h * 0.45) / R, 1);
  [0.25, 0.5, 0.75].forEach((t) => {
    const ring = add(g, new T.TorusGeometry(R * Math.sqrt(1 - (t * 2 - 1) ** 2 * 0.8) * 1.002, 0.06, 6, 64), lit('#f3ece0'), x, cy - h * 0.45 + h * 0.9 * t, z);
    ring.rotation.x = Math.PI / 2;
  });
  cyl(g, clamp(R * 0.12, 1, 2.2), clamp(R * 0.14, 1.2, 2.6), Math.max(0.6, y1 - (cy + h * 0.45)) + 0.4, m.metal, x, cy + h * 0.45 - 0.4, z, 24);
  return y1;
}

const PLANETS = [['green', '#3f9a5c'], ['teal', '#1f86a3'], ['purple', '#4f3a8c'], ['sky', '#8cc9e2'], ['yellow', '#eda51f'], ['red', '#d6262b']];
// Six painted globes on rods from one hub, every other one tipped up. Each globe is cut open where
// it faces out and down, white inside, with the bulb showing.
function planets(g, m, x, z, y0, y1, R) {
  const cy = (y0 + y1) / 2, r = Math.min(3.1, (y1 - y0) * 0.24), lift = (y1 - y0) / 2 - r, reach = R - r;
  cyl(g, 0.9, 0.9, 1.9, m.metal, x, cy - 0.95, z, 24);
  PLANETS.forEach(([name, color], k) => {
    const a = -Math.PI / 3 + (k * Math.PI) / 3 + 0.12, s = k % 2 ? -1 : 1;
    const out = V(Math.cos(a), 0, Math.sin(a)), at = V(x + out.x * reach, cy + s * lift, z + out.z * reach);
    const from = V(x, cy, z), dir = at.clone().sub(from).normalize();
    rod(g, from, at.clone().addScaledVector(dir, -r + 0.2), 0.26, 0.26, m.metal, 12);
    // a white collar where the rod meets the globe
    const neck = at.clone().addScaledVector(dir, -r * 0.98);
    rod(g, neck.clone().addScaledVector(dir, -0.35), neck.clone().addScaledVector(dir, 0.6), 0.75, 1.15, m.metal, 20);
    const face = out.clone().multiplyScalar(0.75).add(V(0, -0.66, 0)).normalize();
    const turn = new T.Quaternion().setFromUnitVectors(V(0, -1, 0), face);
    const cut = Math.PI * 0.76;
    const ball = add(g, new T.SphereGeometry(r, 40, 24, 0, Math.PI * 2, 0, cut), finish((m.colors && m.colors[name]) || `paint:${color}:gloss`), at.x, at.y, at.z);
    ball.quaternion.copy(turn);
    const inside = glowing(add(g, new T.SphereGeometry(r - 0.08, 32, 18, 0, Math.PI * 2, 0, cut), lit('#fbf6ec', T.BackSide), at.x, at.y, at.z));
    inside.quaternion.copy(turn);
    glowing(add(g, new T.SphereGeometry(r * 0.42, 18, 12), bulb(), at.x + face.x * r * 0.3, at.y + face.y * r * 0.3, at.z + face.z * r * 0.3));
  });
  rod(g, V(x, cy, z), V(x, y1, z), 0.3, 0.3, m.metal, 12);
  return y1;
}

const SHAPES = { drum, globe, dome, cone, sputnik, saucer, planets };

// A cord from `from` up to a canopy against the ceiling.
function hang(g, metal, x, z, from, ceiling, r = 0.11) {
  cyl(g, CANOPY.r, CANOPY.r * 0.94, CANOPY.h, metal, x, ceiling - CANOPY.h, z, 36);
  const grip = ceiling - CANOPY.h - 0.7;
  cyl(g, 0.3, 0.24, 0.7, metal, x, grip, z, 10);
  if (grip > from + 0.05) rod(g, V(x, from, z), V(x, grip, z), r, r, metal, 8);
}

// A long light over a table: a slim bar lit from below, or a row of small shades on a rail,
// hung from two cables.
function linear(g, m, W, D, y0, y1, ceiling, p, shape) {
  const n = clamp(Math.round(opt(p, 'shades', 0)), 0, 8);
  const h = y1 - y0;
  if (!n) {
    const r = Math.min(0.6, h / 3, D / 3);
    soft(g, W, h, D, r, m.shade, 0, y0 + h / 2, 0);
    const strip = glowing(add(g, new T.PlaneGeometry(W - 2 * r - 0.4, Math.max(0.2, D - 2 * r - 0.2)), lit('#fbf6ec'), 0, y0 - 0.02, 0));
    strip.rotation.x = Math.PI / 2;
  } else {
    const railH = clamp(h * 0.12, 0.8, 1.4), railD = clamp(D * 0.2, 1, 1.8);
    soft(g, W, railH, railD, Math.min(0.3, railH / 2.5), m.metal, 0, y1 - railH / 2, 0);
    const pitch = W / n;
    const r = Math.min(D / 2, pitch * 0.44);
    const sh = Math.max(2, h - railH - Math.min(3, h * 0.2));
    for (let k = 0; k < n; k++) {
      const x = -W / 2 + pitch * (k + 0.5);
      const top = SHAPES[shape](g, m, x, 0, y0, y0 + sh, r);
      rod(g, V(x, top, 0), V(x, y1 - railH + 0.1, 0), 0.14, 0.14, m.metal, 8);
    }
  }
  const inset = Math.min(W * 0.12, 6);
  [-1, 1].forEach((s) => hang(g, m.metal, s * (W / 2 - inset), 0, y1, ceiling, 0.05));
}

/*
  Pendant light. See the top of this file for the sizes, params and finishes it reads.
*/
export function pendant(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  let style = opt(p, 'style', 'drum');
  if (style !== 'linear' && !SHAPES[style]) style = 'drum';
  const shape = SHAPES[opt(p, 'shade', 'dome')] ? opt(p, 'shade', 'dome') : 'dome';
  const row = style === 'linear' && opt(p, 'shades', 0) > 0;
  const shadeDesc = (spec.finish && spec.finish.shade) || SHADE[row ? shape : style];
  const m = { shade: shadeMat(shadeDesc), shadeDesc, metal: part(spec, 'metal', 'metal:black'), colors: spec.finish };
  const y0 = spec.elev != null ? spec.elev : 84;
  const y1 = y0 + spec.h;
  const ceiling = spec.ceilingIn != null ? Math.max(spec.ceilingIn, y1 + CANOPY.h + 0.8) : y1 + SHORT_CORD + CANOPY.h + 0.7;
  if (style === 'linear') linear(g, m, spec.w, spec.d, y0, y1, ceiling, p, shape);
  else hang(g, m.metal, 0, 0, SHAPES[style](g, m, 0, 0, y0, y1, Math.min(spec.w, spec.d) / 2), ceiling, style === 'planets' ? 0.3 : 0.11);
  return g;
}
