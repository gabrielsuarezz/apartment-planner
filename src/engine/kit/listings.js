/* Models of real secondhand listings, shaped from the sellers' photos: sectionals and sofas that
   share one builder with many options, a two-piece bouclé sectional, and five queen beds.
   Inches, origin at the center of the footprint on the floor, back or headboard toward -z. */
import * as T from 'three';
import { finish, part } from './finishes.js';
import { clamp, cyl, opt, rod, V } from './parts.js';
import { mirrorX, plump } from './plump.js';

const smooth = (v) => { const c = clamp(v, 0, 1); return c * c * (3 - 2 * c); };

/* ---------- shared pieces ---------- */

/** A throw pillow leaning back: thin at the seams, with corners that poke out. */
function throwPillow(g, mat, size, x, y, z, { tilt = 0.35, turn = 0, roll = 0, thick = 6, h = size } = {}) {
  const m = plump(g, size, h, thick, mat, x, y, z, {
    r: 1, seg: [10, 10, 1],
    warp: (p, u, v) => {
      p.z *= 0.12 + 0.95 * Math.sqrt(Math.max(0, (1 - u ** 4) * (1 - v ** 4)));
      p.x *= 1 - 0.07 * (1 - v * v);
      p.y *= 1 - 0.07 * (1 - u * u);
    }
  });
  m.rotation.set(-tilt, turn, roll, 'YXZ');
  m.userData.loose = true; // a corner may stand higher than the piece itself
  return m;
}

/** Legs under a sofa or bed. `spots` are [x, z] pairs; angled legs lean away from the middle. */
function feet(g, style, spots, h, mat) {
  if (style === 'none' || h < 0.4) return;
  spots.forEach(([x, z]) => {
    const sx = Math.sign(x) || 1, sz = Math.sign(z) || 1;
    if (style === 'splay') rod(g, V(x + sx * h * 0.24, 0, z + sz * h * 0.2), V(x, h + 0.4, z), 0.55, 1.15, mat, 16);
    else if (style === 'taper') cyl(g, 1.15, 0.7, h + 0.2, mat, x, 0, z, 18);
    else if (style === 'block') plump(g, 2.8, h + 0.2, 2.8, mat, x, h / 2, z, { r: 0.15, seg: [1, 1, 1], grain: 'y' });
    else if (style === 'wedge') {
      plump(g, 3, h + 0.2, 3, mat, x, h / 2, z, { r: 0.15, seg: [1, 1, 1], grain: 'y', warp: (p, u, v) => { const k = 0.8 + 0.2 * v; p.x *= k; p.z *= k; } });
    } else if (style === 'bar') plump(g, 1, h + 0.2, 1, mat, x, h / 2, z, { r: 0.12, seg: [1, 1, 1] });
  });
}

const light = new Map();
/** A soft glow with no light source of its own: the texture fades from the edge of a lit strip. */
function glowMat(key, color, strength, draw, w, h) {
  let m = light.get(key);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = clamp(draw(x / (w - 1), y / (h - 1)), 0, 1) * 255, i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = a;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c);
    m = new T.MeshBasicMaterial({ color, alphaMap: t, transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    light.set(key, m);
  }
  return m;
}
function glow(g, w, h, mat, x, y, z, flat = false) {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
  if (flat) m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.userData.noShadow = true;
  g.add(m);
  return m;
}

/* ---------- sofas and sectionals ---------- */

/*
  One upholstered sofa, with or without a chaise.

  params
    side          'left' | 'right': the chaise end as you face the piece; leave out for a plain sofa.
                  A variant called 'left' or 'right' overrides it.
    bodyDepth     depth of the sofa part; chaise: width of the chaise cushion
    seats, backs  cushions on the sofa part (the chaise has its own)
    seatHeight, seatThick, legHeight
    arm           { w, back, front, drop, tuck, ease, r, shell, pillow }: width; top height at the back
                  and front, and how the slope is shaped; how far the bottom sits in from the top, and
                  whether that is a straight lean (ease 1) or a curve (3); shell: thickness of a hard
                  outer arm with a loose cushion inside; pillow: a padded top this thick
    tee           how far the end cushions wrap around in front of the arms; teeChaise: only the chaise does
    back          'cushions' | 'tight'; backTop: height of the frame behind loose cushions;
                  backThick, cushionThick, cushionTop (when the frame stands above the cushions), lean, puff
    channels      upright seams per section of a tight back; tufts [columns, rows]; with a tight back
                  the tufts make a grid of buttons joined by faint creases
    raked, rakedBack  how far the foot of each arm sits in from its front and back edges
    piping        a cord this thick around the cushions
    baseInset     how far the base sits back under the cushions
    rail          a wooden rail under the upholstery, this tall; plinth: the same, as a wide wooden base
    legs          splay | taper | block | wedge | bar | none
    pillows       [{ at, size, part, turn, forward }], `at` from -0.5 to 0.5 across the piece
    pullout       true for a slab that rolls out from under the seat when the variant is 'open'
*/
export function couch(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const side = spec.variant === 'left' || spec.variant === 'right' ? spec.variant : opt(p, 'side', null);
  const fab = part(spec, 'body', 'fabric:#d8d2c4:linen');
  const legMat = part(spec, 'legs', 'wood:walnut');
  const legStyle = opt(p, 'legs', 'taper');
  const legH = clamp(opt(p, 'legHeight', 5), 0, 9);
  const seatH = clamp(opt(p, 'seatHeight', 18), legH + 8, H - 6);
  const seatT = opt(p, 'seatThick', 6.5);
  const a = { w: 6, back: seatH + 7, front: seatH + 7, drop: 1, tuck: 0, ease: 1, r: 1.3, ...p.arm };
  const bodyD = side ? clamp(opt(p, 'bodyDepth', 38), 28, D) : D;
  const tight = opt(p, 'back', 'cushions') === 'tight';
  const backT = opt(p, 'backThick', tight ? 7 : 5);
  const cushT = opt(p, 'cushionThick', 7);
  const lean = opt(p, 'lean', 0.16);
  const puff = opt(p, 'puff', 1);
  const inset = opt(p, 'baseInset', 0.8);
  const railH = opt(p, 'rail', 0) || opt(p, 'plinth', 0);
  const tee = opt(p, 'tee', 0);
  const cord = opt(p, 'piping', 0), sewn = (axis) => (cord ? { r: cord, axis } : undefined);

  const zB = -D / 2, zSeat = zB + backT, zF = zB + bodyD;
  // where each arm stops: at the front, or short of it when a cushion wraps around
  const wraps = (s) => tee > 0 && (s > 0 || !opt(p, 'teeChaise', false));
  const armEnd = (s) => (wraps(s) ? zF - tee : zF - 0.4);
  const xL = -W / 2 + a.w, xR = W / 2 - a.w;
  const chW = side ? clamp(opt(p, 'chaise', 30), 20, xR - xL - 20) : 0;
  const xS = xR - chW; // where the sofa part meets the chaise
  const y0 = legH + railH, deck = seatH - seatT;

  // upholstered base, over a wooden rail or plinth if it has one
  const foot = a.tuck + 0.4;
  const base = (x0, x1, z1, mat, y, h, r, grain) => plump(g, x1 - x0, h, z1 - zB - 0.5, mat, (x0 + x1) / 2, y + h / 2, (z1 + zB + 0.5) / 2, { r, seg: [2, 1, 2], grain });
  const chEnd = tee ? W / 2 - inset : xR - 0.2;
  base(-W / 2 + foot, W / 2 - foot, zF - inset, fab, y0, deck - y0 + 0.5, 0.9);
  if (side) base(xS + 0.4, chEnd, D / 2 - inset, fab, y0, deck - y0 + 0.5, 0.9);
  if (railH) {
    const wood = part(spec, 'base', (spec.finish && spec.finish.legs) || 'wood:walnut');
    const ri = opt(p, 'plinth', 0) ? 1.2 : 1.6;
    base(-W / 2 + foot + ri * 0.6, W / 2 - foot - ri * 0.6, zF - inset - ri, wood, legH, railH + 0.15, 0.3, 'x');
    if (side) base(xS + 1.2, chEnd - 0.6, D / 2 - inset - ri, wood, legH, railH + 0.15, 0.3, 'x');
  }

  // arms: a slab whose top slopes from back to front and whose foot can sit in from the top
  [-1, 1].forEach((s) => {
    const thick = a.shell || a.w, top = Math.max(a.back, a.front), len = armEnd(s) - zB;
    const capped = a.pillow || 0;
    const yTop = (t) => a.front + (a.back - a.front) * Math.pow((1 - t) / 2, a.drop) - capped;
    const bottom = y0;
    plump(g, thick, top - bottom, len, fab, 0, 0, 0, {
      r: a.r, seg: [2, 12, 16],
      warp: (q, u, v, t) => {
        const up = (v + 1) / 2;
        q.y = bottom + (q.y + (top - bottom) / 2) - (top - yTop(t)) * up;
        q.x += s * (W / 2 - thick / 2 - a.tuck * Math.pow(1 - up, a.ease));
        q.z += zB + len / 2 - opt(p, 'raked', 0) * (1 - up) * (t + 1) / 2 + opt(p, 'rakedBack', 0) * (1 - up) * (1 - t) / 2;
      }
    });
    if (capped) {
      plump(g, thick + 0.4, capped + 1.6, len - 1, fab, s * (W / 2 - thick / 2 - 0.2), a.front - capped / 2 - 0.4, zB + len / 2 + 0.9, {
        r: capped * 0.6, seg: [6, 3, 14], puff: [0.4, 1.1, 0.8],
        warp: (q, u, v, t) => { q.y += (a.back - a.front) * Math.pow((1 - t) / 2, a.drop) - 0.7 * smooth((t - 0.5) * 2) - 0.5 * u * s; }
      });
    }
    if (a.shell) {
      const ch = Math.min(a.front, a.back) - seatH + 1.5, cl = armEnd(s) - zSeat - 1.5;
      const c = plump(g, a.w - a.shell + 0.6, ch, cl, fab, s * (W / 2 - a.shell - (a.w - a.shell) / 2 - a.tuck * 0.25), seatH + ch / 2 - 1.2, zSeat + cl / 2 + 0.8, { r: 2, seg: [2, 4, 8], puff: [0.8, 0.4, 0.4] });
      c.rotation.z = -s * 0.12;
    }
  });

  // seat cushions; at the ends they can wrap around the front of the arm
  const seat = (x0, x1, z1, end) => {
    const wrap = end && wraps(end) ? end : 0;
    const w = x1 - x0 - 0.35, d = z1 - zSeat + 1, zc = (z1 + zSeat - 2) / 2;
    plump(g, w, seatT, d, fab, (x0 + x1) / 2, seatH - seatT / 2, zc, {
      r: opt(p, 'seatRound', 1.7), pipe: sewn('y'), seg: [8, 2, wrap ? 26 : 8], puff: [0.15, 0.55 * puff, 0.5 * puff],
      warp: wrap ? (q, u) => { q.x += wrap * (a.w - 0.4) * smooth((q.z + zc - armEnd(wrap) - 0.1) / 1.4) * clamp((wrap * u + 1) / 2, 0, 1); } : undefined
    });
  };
  const seats = opt(p, 'seats', Math.max(1, Math.round((xS - xL) / 27)));
  const sw = (xS - xL) / seats;
  for (let i = 0; i < seats; i++) seat(xL + sw * i, xL + sw * (i + 1), zF, !side && seats === 1 ? 0 : i === 0 ? -1 : !side && i === seats - 1 ? 1 : 0);
  if (side) seat(xS, xR, D / 2, 1);

  // back
  const tufts = opt(p, 'tufts', null);
  if (tight) {
    const x0 = xL - Math.min(1.5, a.w * 0.3), x1 = xR + Math.min(1.5, a.w * 0.3), w = x1 - x0, h = H - y0;
    const sections = opt(p, 'channels', 0);
    const row = seatH + (H - seatH) * 0.52;
    const grid = !sections && tufts;
    // buttons sit in the middle of equal columns, on rows spread over the back above the seat
    const cols = grid ? Array.from({ length: tufts[0] }, (_, i) => w * ((i + 0.5) / tufts[0] - 0.5)) : [];
    const lines = grid ? Array.from({ length: tufts[1] }, (_, i) => seatH + (H - seatH) * (0.24 + (0.56 * (i + 0.5)) / tufts[1])) : [];
    plump(g, w, h, backT + 1.5, fab, (x0 + x1) / 2, y0 + h / 2, zSeat - (backT + 1.5) / 2 + 1.7, {
      r: 2, seg: [sections ? sections * 10 : grid ? tufts[0] * 8 : 8, grid ? 26 : 18, 2], puff: [0, 0.3, 0.4],
      warp: (q, u, v, t) => {
        q.z -= lean * 6 * Math.max(0, v) * (t > 0 ? 1 : 0.1) + 0.5;
        if (sections && t > 0) {
          const s = ((u + 1) / 2) * sections, near = Math.abs(s - Math.round(s)) * (w / sections);
          const y = q.y + y0 + h / 2;
          const inner = Math.round(s) > 0 && Math.round(s) < sections;
          // seams run up from the tufts to the top edge, and each tuft pulls the back in
          if (inner && y > row - 1) q.z -= 0.95 * Math.exp(-(near * near) / 0.7) * t;
          if (inner) q.z -= 1.5 * Math.exp(-(near * near + (y - row) ** 2) / 5) * t;
          q.z -= 0.6 * Math.exp(-((y - row) ** 2) / 1.6) * t;
          if (y > row) q.z += 0.5 * t; // the upper half is fuller than the lower
        }
        if (grid && t > 0) {
          const y = q.y + y0 + h / 2, dx = Math.min(...cols.map((c) => Math.abs(q.x - c))), dy = Math.min(...lines.map((l) => Math.abs(y - l)));
          q.z -= (1.5 * Math.exp(-(dx * dx + dy * dy) / 4) + 0.45 * Math.exp(-(dx * dx) / 0.8) * (y > seatH ? 1 : 0)) * t;
        }
      }
    });
    lines.forEach((l) => cols.forEach((c) => {
      const b = new T.Mesh(new T.SphereGeometry(0.55, 12, 8), fab);
      b.scale.z = 0.5;
      b.position.set((x0 + x1) / 2 + c, l, zSeat + 0.05 - lean * 6 * Math.max(0, ((l - y0) / h) * 2 - 1));
      g.add(b);
    }));
    if (sections) {
      for (let i = 1; i < sections; i++) {
        const b = new T.Mesh(new T.SphereGeometry(0.45, 12, 8), fab);
        b.scale.z = 0.5;
        b.position.set(x0 + (w * i) / sections, row, zSeat - 0.35);
        g.add(b);
      }
    }
  } else {
    const top = opt(p, 'backTop', H - 5);
    const x0 = a.shell || a.drop > 1.4 ? -W / 2 + 0.6 + a.tuck * 0.2 : -W / 2 + a.w * 0.5, x1 = -x0;
    plump(g, x1 - x0, top - y0, backT, fab, 0, y0 + (top - y0) / 2, zB + backT / 2, { r: Math.min(1.8, backT * 0.4), seg: [4, 4, 1] });
    const n = opt(p, 'backs', seats), bw = (xS - xL) / n, over = opt(p, 'backOver', 0);
    const spans = [];
    for (let i = 0; i < n; i++) spans.push([xL + bw * i - (i ? 0 : over), xL + bw * (i + 1) + (!side && i === n - 1 ? over : 0)]);
    if (side) spans.push([xS, xR + over]);
    const h = opt(p, 'cushionTop', H) - seatH + 0.8;
    spans.forEach(([b0, b1], k) => {
      const w = b1 - b0 - 0.4, dots = [];
      if (tufts) for (let c = 0; c < tufts[0]; c++) for (let r = 0; r < tufts[1]; r++) dots.push([w * ((c + 0.5) / tufts[0] - 0.5), h * ((r + 0.5) / tufts[1] - 0.5) * 0.9]);
      const m = plump(g, w, h, cushT, fab, (b0 + b1) / 2 + (k % 2 ? 0.1 : -0.1), seatH + h / 2 - 0.8, zSeat + cushT / 2 + (h / 2) * Math.sin(lean) * 0.45, {
        r: opt(p, 'cushionRound', 2.2), pipe: sewn('z'), seg: [tufts ? 26 : 10, tufts ? 16 : 8, 2], puff: [0.2, 0.35 * puff, 1.3 * puff],
        warp: (q, u, v, t) => {
          dots.forEach(([dx, dy]) => { if (t > 0) q.z -= 1.1 * Math.exp(-((q.x - dx) ** 2 + (q.y - dy) ** 2) / 3.2) * t; });
          q.z += 0.5 * puff * -v * (t > 0 ? 1 : 0); // heavier toward the seat
        }
      });
      m.rotation.x = -lean;
      dots.forEach(([dx, dy]) => {
        const b = new T.Mesh(new T.SphereGeometry(0.5, 12, 8), fab);
        b.scale.z = 0.5;
        b.position.set(dx, dy, cushT / 2 + 1.3 * puff * (1 - ((2 * dx) / w) ** 2) * (1 - ((2 * dy) / h) ** 2) - 0.95 - 0.5 * puff * ((2 * dy) / h));
        m.add(b);
      });
    });
  }

  // the slab that rolls out to make a bed, on a bent chrome tube
  if (opt(p, 'pullout', false)) {
    const w = xS - xL - 1;
    const xc = (xL + xS) / 2;
    if (spec.variant === 'open') {
      const d = D / 2 - zF - 1.5, metal = part(spec, 'metal', 'metal:chrome');
      plump(g, w, seatT - 0.5, d, fab, xc, seatH - seatT / 2 - 0.4, zF + d / 2 + 0.6, { r: 1.6, seg: [8, 2, 8], puff: [0.1, 0.4, 0.3] });
      const z = D / 2 - 3.5, yT = deck, yB = 0.7, x = w / 2 - 1.5, c = 2.2;
      const path = new T.CurvePath();
      path.add(new T.LineCurve3(V(-x, yT, z), V(-x, yB + c, z)));
      path.add(new T.QuadraticBezierCurve3(V(-x, yB + c, z), V(-x, yB, z), V(-x + c, yB, z)));
      path.add(new T.LineCurve3(V(-x + c, yB, z), V(x - c, yB, z)));
      path.add(new T.QuadraticBezierCurve3(V(x - c, yB, z), V(x, yB, z), V(x, yB + c, z)));
      path.add(new T.LineCurve3(V(x, yB + c, z), V(x, yT, z)));
      const tube = new T.Mesh(new T.TubeGeometry(path, 90, 0.6, 12), metal);
      tube.position.x = xc;
      g.add(tube);
    } else {
      // tucked away, its face shows as a panel under the seat
      plump(g, w, deck - y0 - 0.8, 1.4, fab, xc, y0 + (deck - y0) / 2, zF - 0.6, { r: 0.6, seg: [2, 1, 1] });
    }
  }

  // throw pillows
  (opt(p, 'pillows', []) || []).forEach((q) => {
    const s = q.size || 18, z = zSeat + (tight ? 1 : cushT * 0.9) + 3.2 + (q.forward || 0);
    throwPillow(g, part(spec, q.part || 'pillows', 'fabric:#e9e1cf:linen'), s, q.at * W, seatH + s * 0.46, z, { tilt: q.tilt || 0.38, turn: q.turn || 0, roll: q.roll || 0, h: q.h });
  });

  const lx = W / 2 - foot - 3, zb = zB + 3.5, zf = zF - inset - 3.5;
  const spots = [[-lx, zb], [lx, zb], [-lx, zf]];
  if (side) spots.push([chEnd - 3.5, D / 2 - inset - 3.5], [xS + 4, D / 2 - inset - 3.5]);
  else spots.push([lx, zf]);
  if (W > 100) spots.push([xS - 3, zb]);
  feet(g, legStyle, spots, legH, legMat);
  return side === 'left' ? mirrorX(g) : g;
}

/* A square ottoman on a wooden plinth, or an upholstered one on legs, to go with a couch. */
export function footstool(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const fab = part(spec, 'body', 'fabric:#d8d2c4:linen'), legMat = part(spec, 'legs', 'wood:walnut');
  const legH = opt(p, 'legHeight', 4), plinth = opt(p, 'plinth', 0), cush = opt(p, 'seatThick', 6);
  const y0 = legH + plinth;
  if (plinth) plump(g, W - 2.4, plinth + 0.1, D - 2.4, part(spec, 'base', (spec.finish && spec.finish.legs) || 'wood:walnut'), 0, legH + plinth / 2, 0, { r: 0.3, seg: [1, 1, 1], grain: 'x' });
  plump(g, W - 0.8, H - cush - y0 + 0.4, D - 0.8, fab, 0, y0 + (H - cush - y0) / 2, 0, { r: 0.9, seg: [2, 1, 2] });
  const [tx, tz] = opt(p, 'tufts', [0, 0]), dots = [];
  for (let i = 0; i < tx; i++) for (let k = 0; k < tz; k++) dots.push([W * ((i + 0.5) / tx - 0.5), D * ((k + 0.5) / tz - 0.5)]);
  plump(g, W, cush, D, fab, 0, H - cush / 2 - 0.4, 0, {
    r: 1.7, seg: tx ? [36, 2, 26] : [8, 2, 8], puff: [0.3, 0.6, 0.3],
    warp: (q, u, v) => dots.forEach(([dx, dz]) => { if (v > 0) q.y -= v * (0.9 * Math.exp(-((q.x - dx) ** 2 + (q.z - dz) ** 2) / 3.5)); })
  });
  dots.forEach(([dx, dz]) => {
    const b = new T.Mesh(new T.SphereGeometry(0.5, 12, 8), fab);
    b.scale.y = 0.5;
    b.position.set(dx, H - 0.95 + 0.6 * (1 - ((2 * dx) / W) ** 2) * (1 - ((2 * dz) / D) ** 2), dz);
    g.add(b);
  });
  const x = W / 2 - 4, z = D / 2 - 4;
  feet(g, opt(p, 'legs', 'taper'), [[-x, -z], [x, -z], [-x, z], [x, z]], legH, legMat);
  return g;
}

/*
  A two-piece bouclé sectional: a sofa with one low arm and a tight back with rounded shoulders,
  beside an armless, backless chaise. Two matching pillows lean on the wall over the chaise.
  params: side (the chaise end), chaise (its width), bodyDepth, seatHeight, armHeight.
*/
export function duo(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const side = spec.variant === 'left' || spec.variant === 'right' ? spec.variant : opt(p, 'side', 'left');
  const fab = part(spec, 'body', 'fabric:#2f4a44:boucle'), legMat = part(spec, 'legs', 'wood:mahogany');
  const chW = clamp(opt(p, 'chaise', 33), 24, W * 0.45), bodyD = clamp(opt(p, 'bodyDepth', 34), 28, D);
  const seatH = opt(p, 'seatHeight', 17), armH = opt(p, 'armHeight', 24), legH = 6;
  // drawn with the chaise on the right, then flipped if needed
  const zB = -D / 2, x0 = -W / 2, x1 = W / 2 - chW - 0.6;
  const block = (a0, a1, z0, z1) => {
    const w = a1 - a0, d = z1 - z0, x = (a0 + a1) / 2, z = (z0 + z1) / 2;
    plump(g, w, seatH - legH, d, fab, x, legH + (seatH - legH) / 2, z, { r: 1.5, seg: [10, 2, 10], puff: [0.1, 0.7, 0.2] });
    // piping around the top and bottom edges
    [seatH - 1.1, legH + 0.9].forEach((y) => {
      const hw = w / 2 + 0.02, hd = d / 2 + 0.02, c = 1.6, pts = [];
      [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sz, q]) => {
        for (let i = 0; i <= 5; i++) { const t = ((q + i / 5) * Math.PI) / 2; pts.push(V(sx * (hw - c) + Math.cos(t) * c, y, sz * (hd - c) + Math.sin(t) * c)); }
      });
      const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, 'catmullrom', 0.1), 120, 0.26, 6, true), fab);
      tube.position.set(x, 0, z);
      g.add(tube);
    });
    const lx = w / 2 - 4, lz = d / 2 - 4;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([fx, fz]) => rod(g, V(x + fx + Math.sign(fx) * 0.7, 0, z + fz + Math.sign(fz) * 0.7), V(x + fx, legH + 0.4, z + fz), 0.75, 1.25, legMat, 16));
  };
  block(x0, x1, zB, zB + bodyD);
  block(W / 2 - chW, W / 2, zB, D / 2);
  // the back, with shoulders that round down to the arm on one end and the chaise on the other
  const bx0 = x0 + 4.5, bw = x1 - bx0, bh = H - seatH + 2;
  const back = plump(g, bw, bh, 8, fab, (bx0 + x1) / 2, seatH + bh / 2 - 2, zB + 4.6, {
    r: 2.6, seg: [26, 8, 2], puff: [0, 0, 0.7],
    warp: (q, u, v) => {
      const up = (v + 1) / 2, out = Math.abs(u);
      q.x *= 1 - (u < 0 ? 0.13 : 0.06) * up ** 1.4;
      q.y -= 2.4 * up * smooth((out - 0.72) / 0.28);
    }
  });
  back.rotation.x = -0.14;
  // one low arm, set back from the front edge and leaning out a little
  const armLen = bodyD - 3.5;
  plump(g, 5, armH - seatH + 2, armLen, fab, x0 + 2.9, 0, zB + armLen / 2 + 0.6, {
    r: 1.7, seg: [2, 4, 12],
    warp: (q, u, v, t) => { q.y += (armH + seatH) / 2 - 1 - 2.2 * ((v + 1) / 2) * smooth((t + 1) / 2); q.x -= 0.5 * v; }
  });
  const px = W / 2 - chW;
  throwPillow(g, part(spec, 'pillows', 'fabric:#2f4a44:boucle'), 19, px + chW * 0.6, seatH + 7.4, zB + 7.4, { tilt: 0.62, turn: -0.12, thick: 7 });
  throwPillow(g, part(spec, 'pillows', 'fabric:#2f4a44:boucle'), 17, px + 0.5, seatH + 7.4, zB + 12, { tilt: 0.45, turn: -0.3, thick: 6.5 });
  return side === 'left' ? mirrorX(g) : g;
}

/* ---------- queen beds ---------- */

/** Mattress, sheet, folded duvet and pillows, resting on height y0 between z0 (head) and z1 (foot).
    The duvet stops above `rail`, the top of the side rails, so the frame stays in view. */
function dress(g, spec, y0, z0, z1, rail, w = 60) {
  const p = spec.params || {};
  const sheet = finish('fabric:#f4f2ed:linen');
  const duvet = part(spec, 'bedding', 'fabric:#ece8df:linen'), slip = part(spec, 'pillows', 'fabric:#f7f5f0:linen');
  const mT = opt(p, 'mattress', 10), len = Math.min(80, z1 - z0), top = y0 + mT;
  plump(g, w, mT, len, sheet, 0, y0 + mT / 2, z0 + len / 2, { r: 2, seg: [4, 2, 6], puff: [0, 0.3, 0] });
  // the duvet hangs over both sides and the foot, with a slightly uneven hem
  const d0 = z0 + len * 0.27, d1 = z0 + len + 1, dl = d1 - d0, hang = top - rail - 1.3, h = hang + 1.8;
  plump(g, w + 2.6, h, dl, duvet, 0, top + 1.8 - h / 2, (d0 + d1) / 2, {
    r: 1.8, seg: [22, 4, 26], puff: [0, 0, 0],
    warp: (q, u, v, t) => {
      const low = (1 - v) / 2;
      const wave = Math.sin(q.z * 0.42 + u * 2) * 0.5 + Math.sin(q.z * 0.17 + 1.3) * 0.5, wx = Math.sin(q.x * 0.36) * 0.5 + Math.sin(q.x * 0.15 + 2) * 0.4;
      if (Math.abs(u) > 0.93) q.x += Math.sign(u) * low * (0.5 + 0.5 * wave);
      if (t > 0.95) q.z += low * (0.5 + 0.5 * wx);
      q.y += low * 0.5 * (wave + wx) + (v > 0 ? 0.28 * Math.sin(q.x * 0.11 + q.z * 0.06) * Math.sin(q.z * 0.13) : 0);
    }
  });
  plump(g, w + 3.1, 3, 9, duvet, 0, top + 1.6, d0 + 3.4, { r: 1.4, seg: [10, 1, 4], puff: [0, 0.3, 0.3] });
  [-1, 1].forEach((s) => {
    throwPillow(g, slip, 27, s * 14.6, top + 5.2, z0 + 8.2, { tilt: 1.02, h: 17, thick: 7 });
    throwPillow(g, slip, 26, s * 14.4 + 0.5, top + 5.4, z0 + 13.6, { tilt: 1.16, h: 16.5, thick: 6.5, turn: s * 0.04 });
  });
}

const plank = (g, w, h, d, mat, x, y, z, grain = 'x', r = 0.25) => plump(g, w, h, d, mat, x, y, z, { r, seg: [1, 1, 1], corner: 1, grain });

/** Side and foot rails around a bed, from height y0 to y1. */
function rails(g, mat, W, z0, z1, y0, y1, t = 1.4) {
  const h = y1 - y0, y = (y0 + y1) / 2;
  [-1, 1].forEach((s) => plank(g, t, h, z1 - z0, mat, s * (W / 2 - t / 2), y, (z0 + z1) / 2, 'z'));
  plank(g, W - 2 * t, h, t, mat, 0, y, z1 - t / 2);
}

/** The slats a mattress lies on, so a bed looks right from below and at the edges. */
function slats(g, W, z0, z1, y) {
  const pine = finish('wood:pine');
  for (let z = z0 + 4; z < z1 - 3; z += 7) plank(g, W, 0.8, 2.8, pine, 0, y - 0.4, z, 'x', 0.1);
}

/*
  params.style:
    planked   leaning headboard of plain and reeded boards with staggered square openings
    haloed    a wide panel behind a smaller one, with light glowing out between them
    floating  three overlapping boards lit from behind, a top shelf, and light under the frame
    leaning   two wide boards on tilted steel posts, steel bar at the foot
    slab      one wide board, deep rails with black corner brackets
    pleated   a tall upholstered headboard with rounded corners, its cloth gathered in a fan of
              fine pleats, over a low padded base
*/
export function queenbed(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const wood = part(spec, 'frame', 'wood:walnut');
  const zB = -D / 2, zE = D / 2;
  const style = opt(p, 'style', 'slab');

  if (style === 'pleated') {
    const cloth = part(spec, 'headboard', 'fabric:#a3978a:velvet'), hbT = 4, zF = zB + hbT, bottom = 1, R = 11;
    const base = opt(p, 'railHeight', 12), w = W;
    plump(g, Math.min(W, 65), base - 1.5, D - hbT + 1, cloth, 0, 1.5 + (base - 1.5) / 2, zF + (D - hbT) / 2 - 0.5, { r: 1.2, seg: [3, 1, 4] });
    plump(g, Math.min(W, 65) - 5, 1.7, D - hbT - 6, finish('paint:#2a2522'), 0, 0.85, zF + (D - hbT) / 2, { r: 0.1, seg: [1, 1, 1], corner: 1 });
    // the headboard's outline, walked from the bottom left corner up, over and down the right side
    const pts = [], hw = w / 2;
    const line = (ax, ay, bx, by, n) => { for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]); };
    const bend = (cx, cy, a0, a1, n) => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); } };
    line(-hw, bottom, -hw, H - R, 60); bend(-hw + R, H - R, Math.PI, Math.PI / 2, 36);
    line(-hw + R, H, hw - R, H, 132); bend(hw - R, H - R, Math.PI / 2, 0, 36);
    line(hw, H - R, hw, bottom, 60); pts.push([hw, bottom]);
    // each pleat runs from a spot near the pillows out to the edge, deepening as it goes
    const rings = 9, pos = [], uv = [], idx = [], N = pts.length, heart = base + 6;
    for (let i = 0; i < N; i++) {
      const [ex, ey] = pts[i], sx = ex * 0.5, sy = heart + (ey - heart) * 0.04;
      for (let k = 0; k <= rings; k++) {
        const f = k / rings, x = sx + (ex - sx) * f, y = sy + (ey - sy) * f;
        const edge = Math.sqrt(Math.max(0, 1 - Math.max(0, (f - 0.86) / 0.14) ** 2));
        const wander = Math.sin(i * 0.37) * 0.35 + Math.sin(i * 1.7) * 0.2;
        const fold = (i % 3 === 0 ? 0 : i % 3 === 1 ? 0.62 : 0.5) + wander * 0.25;
        pos.push(x, y, zB + hbT - 1.1 + 0.9 * edge + fold * (0.25 + 0.75 * f) * (0.4 + 0.6 * edge));
        uv.push(i * 1.1, f * 24);
        if (i < N - 1 && k < rings) { const a = i * (rings + 1) + k, b = a + rings + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(new T.Mesh(geo, cloth));
    // the padded body behind the pleats
    const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x * 0.996, y - (y > H - 1 ? 0.15 : 0))));
    const body = new T.Mesh(new T.ExtrudeGeometry(s, { depth: hbT - 1.4, bevelEnabled: false }), cloth);
    body.position.z = zB;
    g.add(body);
    dress(g, spec, base - 1, zF + 0.6, zE - 2, base - 1, 60);
    return g;
  }

  if (style === 'planked') {
    // everything on the headboard leans back together: z runs from the top's back edge to the floor
    const lean = 5.2 / H, zAt = (y) => zB + 1.1 + (H - y) * lean;
    const tilt = -Math.atan(lean);
    const board = (w, h, d, x, y, off = 0) => { const m = plank(g, w, h, d, wood, x, y, zAt(y) + off, 'x', 0.18); m.rotation.x = tilt; return m; };
    const bottom = 14.5, cap = 4.6, rows = 5, rh = (H - cap - bottom) / rows;
    board(W, cap, 1.7, 0, H - cap / 2 - 0.1, 0.15);
    const holes = [[0.5, 0.86], [0.22, 0.66], [0.46, 0.82], [], []];
    for (let r = 0; r < rows; r++) {
      const yTop = H - cap - r * rh, cuts = holes[r];
      const spans = [];
      let from = -W / 2;
      cuts.forEach((c) => { const x = -W / 2 + c * W; spans.push([from, x - 2]); from = x + 2; });
      spans.push([from, W / 2]);
      const reeds = r % 2 === 0 ? 4 : 1;
      spans.forEach(([a0, a1]) => {
        for (let k = 0; k < reeds; k++) board(a1 - a0, rh / reeds - (reeds > 1 ? 0.12 : 0.06), reeds > 1 ? 1.15 : 1.3, (a0 + a1) / 2, yTop - (rh * (k + 0.5)) / reeds);
        // a thin backing makes the reeds read as grooves in one board
        if (reeds > 1) board(a1 - a0, rh, 0.6, (a0 + a1) / 2, yTop - rh / 2, -0.25);
      });
    }
    const post = (x) => { const m = plank(g, 3.6, H - 6, 1.7, wood, x, (H - 6) / 2, zAt((H - 6) / 2) - 1.2, 'y'); m.rotation.x = tilt; };
    post(-W / 2 + 3.4); post(W / 2 - 3.4);
    const top = 13, z0 = zAt(10);
    rails(g, wood, W - 2, z0, zE, top - 5.2, top, 1.5);
    [-1, 1].forEach((s) => plank(g, 3.4, top, 3.4, wood, s * (W / 2 - 2.7), top / 2, zE - 1.7, 'y'));
    slats(g, W - 5, z0, zE - 1.5, top - 2.2);
    dress(g, spec, top - 2.2, z0 + 2.2, zE - 1.8, top);
  } else if (style === 'haloed') {
    const outer = part(spec, 'headboard', 'wood:#8d8a86');
    const t = 1.6, zO = zB + t, cw = W * 0.79, cTop = H - 7.2, cBot = 9;
    // the outer panel is a wide top board over two uprights, with a fine seam between them
    plank(g, W, 11, t, outer, 0, H - 5.5, zB + t / 2, 'x', 0.12);
    [-1, 1].forEach((s) => plank(g, W * 0.2, H - 11.15, t, outer, s * (W / 2 - W * 0.1), (H - 11.15) / 2, zB + t / 2, 'y', 0.12));
    plank(g, W * 0.6, H - 13, t * 0.6, outer, 0, (H - 13) / 2 + 1, zB + t * 0.4, 'y', 0.05);
    plank(g, cw, cTop - cBot, 1.2, wood, 0, (cTop + cBot) / 2, zO + 2, 'x', 0.1);
    const lit = part(spec, 'light', 'paint:#fff6e2');
    const halo = glowMat(`halo|${lit.color.getHexString()}`, lit.color.clone(), 1, (u, v) => {
      // distance from the edge of the center panel, on the top and sides only
      const x = Math.abs(u - 0.5) * W - cw / 2, y = (1 - v) * H - cTop;
      const d = x > 0 && y > 0 ? Math.hypot(x, y) : Math.max(x, y);
      if (d < -1.5) return 0;
      return 1.05 * Math.exp(-Math.max(0, d) / 2.6) * smooth((3 + y + cTop) / 14);
    }, 256, 192);
    glow(g, W - 0.4, H - 0.4, halo, 0, H / 2, zO + 0.12);
    const strip = finish('paper:#fffaf0');
    const s1 = plank(g, cw - 1, 0.5, 0.5, strip, 0, cTop - 0.5, zO + 1.1);
    s1.userData.noShadow = true;
    [-1, 1].forEach((s) => { plank(g, 0.5, cTop - cBot - 1, 0.5, strip, s * (cw / 2 - 0.6), (cTop + cBot) / 2, zO + 1.1).userData.noShadow = true; });
    const y0 = 2.8, y1 = opt(p, 'railHeight', 13.5), rw = W - 3;
    rails(g, wood, rw, zO, zE, y0, y1, 1.3);
    [-1, 1].forEach((s) => {
      plank(g, 9, y0 + 0.2, 1.25, wood, s * (rw / 2 - 4.6), y0 / 2, zE - 0.65);
      plank(g, 1.25, y0 + 0.2, 9, wood, s * (rw / 2 - 0.65), y0 / 2, zE - 4.6, 'z');
      plank(g, 1.25, y0 + 0.2, 9, wood, s * (rw / 2 - 0.65), y0 / 2, zO + 4.6, 'z');
    });
    slats(g, rw - 3, zO, zE - 1.5, y1 - 4);
    dress(g, spec, y1 - 4, zO + 3, zE - 1.6, y1);
  } else if (style === 'floating') {
    const steel = part(spec, 'metal', 'metal:black');
    const lit = part(spec, 'light', 'paint:#ffd694'), warm = lit.color.clone(), tone = lit.color.getHexString();
    const y0 = 6.7, y1 = 11.5, zH = zB + 5.5;
    rails(g, wood, W, zH, zE, y0, y1, 1);
    [-1, 1].forEach((s) => plank(g, 1.6, H - 1.5, 1.6, steel, s * (W / 2 - 3), (H - 1.5) / 2, zB + 3.2, 'y'));
    // shelf along the top, then three boards that lean out over each other like shingles
    plank(g, W, 0.8, 4, wood, 0, H - 0.4, zB + 2);
    const low = y1 + 10, n = 3, bh = (H - low) / n;
    const line = glowMat(`shingle|${tone}`, warm, 0.95, (u, v) => Math.exp(-v * 3.6) * smooth(u / 0.03) * smooth((1 - u) / 0.03), 64, 32);
    for (let i = 0; i < n; i++) {
      const yT = H - i * bh, z = zB + 4.1 - i * 0.1;
      const b = plump(g, W, bh + 0.9, 0.9, wood, 0, yT - bh / 2 - 0.35, z + 0.6, { r: 0.3, seg: [1, 1, 1], grain: 'x' });
      b.rotation.x = -0.17;
      // light spilling down over the board below, from behind this one
      if (i) { const l = glow(g, W - 1.2, 4.6, line, 0, yT - 2.9, z + 1.0); l.rotation.x = -0.17; }
    }
    const under = glowMat(`under|${tone}|${W}|${D}`, warm, 0.85, (u, v) => {
      const fw = W + 26, fd = D + 20, x = Math.abs(u - 0.5) * fw - W / 2 + 3, z = Math.max((v - 0.5) * fd - D / 2 + 3, -(v - 0.5) * fd - D / 2 + 6);
      const d = x > 0 && z > 0 ? Math.hypot(x, z) : Math.max(x, z);
      const edge = Math.min(1, Math.min(u, 1 - u, v, 1 - v) / 0.06);
      return (d > 0 ? Math.exp(-d / 5) : Math.exp(d / 9)) * edge;
    }, 192, 192);
    glow(g, W + 26, D + 20, under, 0, 0.7, 0, true);
    [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].forEach(([sx, sz]) => plank(g, 1.6, y0 + 1, 1.6, steel, sx * (W / 2 - 12), (y0 + 1) / 2, sz * (D / 2 - 13) + 1, 'y'));
    plank(g, W - 2.4, 1.2, D - 9, steel, 0, y0 + 1.4, 2, 'x', 0.1);
    dress(g, spec, y1 - 3, zH + 0.6, zE - 1.2, y1, 58);
  } else if (style === 'leaning') {
    const steel = part(spec, 'metal', 'metal:black');
    const top = opt(p, 'footHeight', 15.75), lean = 0.17, zAt = (y) => zB + 0.9 + (H - y) * lean;
    const tilt = -Math.atan(lean);
    [-1, 1].forEach((s) => { const m = plank(g, 1.1, H, 1.6, steel, s * (W / 2 - 0.55), H / 2, zAt(H / 2), 'y', 0.1); m.rotation.x = tilt; });
    const gap = 2, bh = (H - top - 2 * gap) / 2;
    [H - bh / 2, H - bh * 1.5 - gap].forEach((y) => { const m = plank(g, W - 2.3, bh, 1, wood, 0, y - 0.2, zAt(y)); m.rotation.x = tilt; });
    // one thin upright behind the middle holds the boards apart
    const link = plank(g, 1, H - top, 0.6, steel, 0, (H + top) / 2 - 1, zAt((H + top) / 2) - 0.8, 'y', 0.1); link.rotation.x = tilt;
    const z0 = zAt(12), rh = 6.6;
    rails(g, wood, W, z0, zE, top - rh, top, 1.3);
    // a bent steel tube stands under the foot end
    const x = W / 2 - 1.6, z = zE - 1.6;
    plank(g, 2 * x + 1.4, 1.4, 1.4, steel, 0, 0.7, z, 'x', 0.1);
    [-1, 1].forEach((s) => plank(g, 1.4, top - rh, 1.4, steel, s * x, (top - rh) / 2, z, 'y', 0.1));
    slats(g, W - 2.6, z0, zE - 1.3, top - 3.6);
    dress(g, spec, top - 3.6, z0 + 0.8, zE - 1.5, top, 58.6);
  } else {
    const steel = part(spec, 'metal', 'metal:black');
    const legH = 4.5, y1 = legH + opt(p, 'railHeight', 8), t = 1.5, zH = zB + 2.7;
    plank(g, W, opt(p, 'boardHeight', 20), 1.5, wood, 0, H - opt(p, 'boardHeight', 20) / 2, zB + 1.95, 'x', 0.5);
    [-1, 1].forEach((s) => plank(g, 3, H - 4, 1.2, steel, s * (W / 2 - 8), (H - 4) / 2, zB + 0.6, 'y'));
    rails(g, wood, W, zH + 0.6, zE, legH, y1, t);
    // matte black brackets wrap the two foot corners
    [-1, 1].forEach((s) => {
      plank(g, 2.6, y1 - legH + 0.2, 0.25, steel, s * (W / 2 - 1.2), (legH + y1) / 2, zE + 0.05, 'y', 0.05);
      plank(g, 0.25, y1 - legH + 0.2, 2.6, steel, s * (W / 2 + 0.02), (legH + y1) / 2, zE - 1.2, 'y', 0.05);
      [zE - 5, zB + 6, 0].forEach((z) => plank(g, 2, legH + 0.5, 2, steel, s * (W / 2 - 4.5), legH / 2, z, 'y', 0.1));
    });
    slats(g, W - 3, zH, zE - 1.5, y1 - 3);
    dress(g, spec, y1 - 3, zH + 0.8, zE - 1.6, y1, 59);
  }
  return g;
}
