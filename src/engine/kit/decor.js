/* Generic decor: rugs, lamps, plants, wall art, mirrors, curtains and a figure for scale.
   Inches, origin at the center of the footprint on the floor, back toward -z. Wall pieces are
   built around spec.elev, the height of their center. */
import * as T from 'three';
import { kvartett, saucerlamp } from './finds.js';
import { finish, finishColor, part } from './finishes.js';
import { box, canvasTex, clamp, cyl, opt, rod, seeded, soft, V } from './parts.js';

const seedOf = (spec) => {
  let s = 17;
  for (const ch of (spec.id || '') + (spec.variant || '')) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  return s || 17;
};

const flat = new Map();
// A one-off textured material, cached by key so identical pieces share it.
function printed(key, w, h, draw, roughness = 0.95) {
  let m = flat.get(key);
  if (!m) {
    m = new T.MeshStandardMaterial({ map: canvasTex(w, h, draw), roughness, envMapIntensity: 0.45 });
    flat.set(key, m);
  }
  return m;
}

/*
  Rug. Lies flat, half an inch thick.
  params: shape (rect | round), pattern (solid | border | stripe | grid | medallion | diamond |
          atomic | scallop | waves). Diamond, atomic and scallop are mid-century: a lattice,
          scattered starbursts, and rows of overlapping arcs. Waves are carved lines that bend
          together, like raked sand.
  finishes: body, accent.
*/
export function rug(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d;
  const base = finishColor((spec.finish && spec.finish.body) || 'fabric:#d9d2c3');
  const accent = finishColor((spec.finish && spec.finish.accent) || 'fabric:#8d8576');
  const pattern = opt(p, 'pattern', 'solid');
  const round = opt(p, 'shape', 'rect') === 'round';
  const px = 512, py = Math.max(64, Math.round((px * D) / W));
  const mat = printed(['rug', pattern, base, accent, round, px, py].join('|'), px, py, (c, w, h) => {
    const r = seeded(seedOf(spec));
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = accent;
    c.fillStyle = accent;
    if (pattern === 'border') {
      c.lineWidth = w * 0.022;
      c.strokeRect(w * 0.06, w * 0.06, w - w * 0.12, h - w * 0.12);
      c.lineWidth = w * 0.006;
      c.strokeRect(w * 0.1, w * 0.1, w - w * 0.2, h - w * 0.2);
    } else if (pattern === 'stripe') {
      const n = 9;
      for (let i = 0; i < n; i += 2) c.fillRect((w * i) / n, 0, w / n, h);
    } else if (pattern === 'grid') {
      c.lineWidth = w * 0.008;
      const step = w / 8;
      for (let x = step / 2; x < w; x += step) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (let y = step / 2; y < h; y += step) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    } else if (pattern === 'diamond') {
      const n = 6, dw = w / n, dh = dw * 1.4;
      c.globalAlpha = 0.85;
      for (let y = -dh; y < h + dh; y += dh) {
        for (let k = 0; k <= n; k++) {
          const x = k * dw + ((Math.round(y / dh) % 2) ? dw / 2 : 0);
          c.beginPath();
          c.moveTo(x, y - dh * 0.42); c.lineTo(x + dw * 0.3, y); c.lineTo(x, y + dh * 0.42); c.lineTo(x - dw * 0.3, y);
          c.closePath();
          if ((k + Math.round(y / dh)) % 3 === 0) c.fill(); else { c.lineWidth = w * 0.004; c.stroke(); }
        }
      }
      c.globalAlpha = 1;
      c.lineWidth = w * 0.014;
      c.strokeRect(w * 0.04, w * 0.04, w - w * 0.08, h - w * 0.08);
    } else if (pattern === 'atomic') {
      // starbursts and boomerangs scattered over the field
      c.lineWidth = w * 0.004;
      for (let i = 0; i < Math.round(14 * (h / w) + 8); i++) {
        const x = r() * w, y = r() * h, s = w * (0.03 + r() * 0.04);
        if (r() > 0.45) {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + r() * 0.2;
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * s * (k % 2 ? 0.6 : 1), y + Math.sin(a) * s * (k % 2 ? 0.6 : 1)); c.stroke();
          }
          c.beginPath(); c.arc(x, y, s * 0.12, 0, Math.PI * 2); c.fill();
        } else {
          c.save(); c.translate(x, y); c.rotate(r() * Math.PI * 2);
          c.globalAlpha = 0.7;
          c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.9, s, 0); c.quadraticCurveTo(0, -s * 0.35, -s, 0); c.fill();
          c.restore(); c.globalAlpha = 1;
        }
      }
    } else if (pattern === 'scallop') {
      const n = 7, rr = w / n / 2;
      c.lineWidth = w * 0.006;
      for (let row = 0, y = rr; y < h + rr; row++, y += rr * 1.1) {
        for (let k = -1; k <= n; k++) {
          const x = k * rr * 2 + (row % 2 ? rr : 0) + rr;
          c.beginPath(); c.arc(x, y, rr * 0.95, Math.PI, 0); c.stroke();
          c.beginPath(); c.arc(x, y, rr * 0.55, Math.PI, 0); c.stroke();
        }
      }
    } else if (pattern === 'waves') {
      const S = Math.min(w, h);
      c.lineWidth = S * 0.0095;
      c.globalAlpha = 0.9;
      for (let y = -h * 0.5; y < h * 1.5; y += S * 0.026) {
        c.beginPath();
        for (let i = 0; i <= 60; i++) {
          const x = (i / 60) * w, f = i / 60;
          const yy = y + S * (0.2 * Math.sin(f * 5.2 + y / (h * 0.62)) + 0.09 * Math.sin(f * 9 - y / (h * 0.4)));
          if (i) c.lineTo(x, yy); else c.moveTo(x, yy);
        }
        c.stroke();
      }
      c.globalAlpha = 1;
    } else if (pattern === 'medallion') {
      c.lineWidth = w * 0.012;
      c.strokeRect(w * 0.05, w * 0.05, w - w * 0.1, h - w * 0.1);
      for (let k = 3; k >= 1; k--) {
        c.globalAlpha = 0.25 + 0.2 * (3 - k);
        c.beginPath();
        c.ellipse(w / 2, h / 2, (w * 0.14 * k), (h * 0.14 * k), 0, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    // woven texture over everything
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)';
      c.fillRect(r() * w, r() * h, 2, 1);
    }
  });
  const edge = finish('paint:' + base);
  let top;
  if (round) {
    const r = Math.min(W, D) / 2;
    top = new T.Mesh(new T.CircleGeometry(r, 64), mat);
    top.scale.set(W / (2 * r), D / (2 * r), 1);
    const rim = cyl(g, r, r, 0.45, edge, 0, 0, 0, 64);
    rim.scale.set(W / (2 * r), 1, D / (2 * r));
  } else {
    top = new T.Mesh(new T.PlaneGeometry(W, D), mat);
    box(g, W, 0.45, D, edge, 0, 0.225, 0);
  }
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.47;
  g.add(top);
  g.traverse((o) => { if (o.isMesh) o.userData.noCast = true; });
  return g;
}

/*
  Lamp. params: style (floor | arc | tripod | table | mushroom, or lobster | kvartett, two real
  lamps modeled in finds.js), shade (drum | cone | globe).
  A mushroom lamp is a table lamp with a domed shade on a slim stem; its shade is often glass
  or glazed ceramic.
  finishes: base, shade, and stem for an arc lamp (it follows a metal shade, or is black).
*/
export function lamp(spec) {
  const p = spec.params || {};
  if (p.style === 'lobster') return saucerlamp(spec);
  if (p.style === 'kvartett') return kvartett(spec);
  const g = new T.Group();
  const W = spec.w, D = spec.d, H = spec.h;
  const style = opt(p, 'style', H > 40 ? 'floor' : 'table');
  const shadeStyle = opt(p, 'shade', 'drum');
  const metal = part(spec, 'base', 'metal:black');
  const shadeMat = part(spec, 'shade', 'paper:#f4ead8');
  const r = Math.min(W, D) / 2;
  const bulb = new T.MeshBasicMaterial({ color: 0xfff1d6 });

  function shade(x, yTop, z, radius, height) {
    if (shadeStyle === 'globe') {
      const s = new T.Mesh(new T.SphereGeometry(radius, 28, 18), shadeMat);
      s.position.set(x, yTop - radius, z);
      g.add(s);
      return;
    }
    const top = shadeStyle === 'cone' ? radius * 0.45 : radius * 0.92;
    const s = new T.Mesh(new T.CylinderGeometry(top, radius, height, 36, 1, true), shadeMat);
    s.position.set(x, yTop - height / 2, z);
    g.add(s);
    const glow = new T.Mesh(new T.SphereGeometry(Math.min(1.6, radius * 0.3), 12, 8), bulb);
    glow.position.set(x, yTop - height * 0.55, z);
    glow.userData.noShadow = true;
    g.add(glow);
  }

  if (style === 'mushroom') {
    const sh = clamp(H * 0.38, 5, 14);
    const base = part(spec, 'base', 'metal:brass');
    cyl(g, r * 0.42, r * 0.48, 0.9, base, 0, 0, 0, 32);
    cyl(g, 0.45, 0.6, H - sh * 0.5, base, 0, 0.9, 0, 14);
    const prof = [[r, 0], [r * 0.98, sh * 0.15], [r * 0.85, sh * 0.5], [r * 0.55, sh * 0.85], [r * 0.15, sh], [0.01, sh]];
    const dome = new T.Mesh(new T.LatheGeometry(new T.SplineCurve(prof.map(([x, y]) => new T.Vector2(x, y))).getSpacedPoints(30), 48), shadeMat);
    dome.position.y = H - sh;
    g.add(dome);
    const inside = new T.Mesh(new T.CircleGeometry(r * 0.96, 40), bulb);
    inside.rotation.x = Math.PI / 2;
    inside.position.y = H - sh + 0.15;
    inside.userData.noShadow = true;
    g.add(inside);
  } else if (style === 'table') {
    const sh = clamp(H * 0.38, 5, 14);
    cyl(g, r * 0.34, r * 0.5, H - sh - 1, part(spec, 'base', 'ceramic:#e9e4da'), 0, 0, 0, 28);
    cyl(g, 0.35, 0.35, 2.5, metal, 0, H - sh - 1.5, 0, 8);
    shade(0, H, 0, r, sh);
  } else if (style === 'arc') {
    // A heavy base at one end, a stem that rises and sweeps over to a shade at the other.
    const br = Math.min(7, r * 0.9), sr = Math.min(8, D / 2), sh = 7;
    const x0 = -W / 2 + br, x1 = W / 2 - sr, span = x1 - x0;
    cyl(g, br, br, 1.4, part(spec, 'base', 'stone:marble'), x0, 0, 0, 32);
    const pts = [
      V(x0, 1.4, 0), V(x0, H * 0.5, 0), V(x0 + span * 0.14, H * 0.86, 0),
      V(x0 + span * 0.48, H - 0.5, 0), V(x0 + span * 0.82, H * 0.96, 0), V(x1, H * 0.87, 0)
    ];
    // the stem matches a metal shade, or is black; the base finish is the heavy foot
    const shadeDesc = (spec.finish && spec.finish.shade) || '';
    const stem = part(spec, 'stem', shadeDesc.startsWith('metal:') ? shadeDesc : 'metal:black');
    g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 48, 0.45, 8, false), stem));
    shade(x1, H * 0.87, 0, sr, sh);
  } else if (style === 'tripod') {
    const sh = clamp(H * 0.2, 8, 14), top = H - sh;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      rod(g, V(Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9), V(0, top, 0), 0.5, 0.4, part(spec, 'base', 'wood:oak'), 8);
    }
    shade(0, H, 0, r * 0.8, sh);
  } else {
    const sh = clamp(H * 0.17, 8, 13);
    cyl(g, r * 0.55, r * 0.6, 1, metal, 0, 0, 0, 32);
    cyl(g, 0.4, 0.4, H - sh, metal, 0, 1, 0, 10);
    shade(0, H, 0, r * 0.9, sh);
  }
  return g;
}

/*
  Potted plant. params: style (fiddle | snake | bush | palm | small), pot finish via finishes.pot.
*/
export function plant(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const style = opt(p, 'style', H > 40 ? 'fiddle' : 'bush');
  const leaf = part(spec, 'leaves', 'leaf:#3f6b3a');
  const leaf2 = finish('leaf:#55834a');
  const potMat = part(spec, 'pot', 'ceramic:#e9e4da');
  const r = seeded(seedOf(spec));
  const R = Math.min(W, D) / 2;
  const potH = clamp(H * 0.24, 4, 16), potR = clamp(R * 0.5, 2.5, 9);
  cyl(g, potR, potR * 0.78, potH, potMat, 0, 0, 0, 28);
  cyl(g, potR * 0.92, potR * 0.92, 0.3, finish('paint:#3b2f26'), 0, potH - 0.6, 0, 24);

  const blade = (x, z, h, w, lean, yaw, mat) => {
    const geo = new T.SphereGeometry(1, 10, 8);
    const m = new T.Mesh(geo, mat);
    m.scale.set(w, h / 2, 0.25);
    const holder = new T.Group();
    holder.position.set(x, potH - 0.5, z);
    holder.rotation.y = yaw;
    m.position.y = h / 2;
    const tilt = new T.Group();
    tilt.rotation.z = lean;
    tilt.add(m);
    holder.add(tilt);
    g.add(holder);
  };
  const oval = (pos, sx, sy, yaw, pitch, mat) => {
    const m = new T.Mesh(new T.SphereGeometry(1, 10, 8), mat);
    m.scale.set(sx, sy, 0.22);
    m.position.copy(pos);
    m.rotation.set(pitch, yaw, 0, 'YXZ');
    g.add(m);
  };

  if (style === 'snake') {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = r() * potR * 0.55;
      blade(Math.cos(a) * d, Math.sin(a) * d, (H - potH) * (0.6 + r() * 0.4), 1.2 + r() * 0.8, (r() - 0.5) * 0.3, r() * Math.PI, i % 3 ? leaf : leaf2);
    }
  } else if (style === 'fiddle' || style === 'palm') {
    const trunkH = (H - potH) * (style === 'palm' ? 0.45 : 0.55);
    rod(g, V(0, potH - 1, 0), V(0.8, potH + trunkH, 0.4), 0.7, 0.45, finish('paint:#5b4a3a'), 8);
    const n = style === 'palm' ? 12 : 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r(), k = r();
      const y = potH + trunkH * (0.55 + k * 0.45) + (H - potH - trunkH) * k * 0.75;
      const reach = R * (0.35 + r() * 0.5);
      if (style === 'palm') blade(0.8, 0.4, (H - potH) * 0.5, 2.2, 0.5 + r() * 0.7, a, i % 2 ? leaf : leaf2);
      else oval(V(Math.cos(a) * reach, y, Math.sin(a) * reach), 3.2 + r() * 1.6, 4.5 + r() * 2, -a + Math.PI / 2, -0.5 - r() * 0.5, i % 3 ? leaf : leaf2);
    }
  } else {
    const n = style === 'small' ? 10 : 22;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, k = Math.sqrt(r());
      const y = potH + (H - potH) * (0.25 + r() * 0.7);
      const s = (style === 'small' ? 1.2 : 2.4) + r() * 1.8;
      oval(V(Math.cos(a) * R * 0.75 * k, y, Math.sin(a) * R * 0.75 * k), s, s * 1.2, -a + Math.PI / 2, -0.4 - r() * 0.7, i % 3 ? leaf : leaf2);
    }
    rod(g, V(0, potH - 1, 0), V(0, potH + (H - potH) * 0.5, 0), 0.4, 0.25, finish('paint:#4a5a3a'), 6);
  }
  return g;
}

/*
  Framed wall art. spec.elev is the height of its center.
  params: frame (thin | wide | none), mat (white border inside the frame),
          style (abstract | lines | landscape | shapes). 'shapes' is a mid-century composition of
          circles, half moons and bars.
  finishes: frame; finishes.a / b / c are the picture's colors.
*/
export function art(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, H = spec.h, D = spec.d;
  const cy = spec.elev != null ? spec.elev : 57;
  const frameStyle = opt(p, 'frame', 'thin');
  const fw = frameStyle === 'none' ? 0 : frameStyle === 'wide' ? 2.2 : 0.9;
  const frame = part(spec, 'frame', 'wood:black');
  const f = spec.finish || {};
  const cols = [f.a || 'paint:#d9c8a9', f.b || 'paint:#2f4858', f.c || 'paint:#b86b4b'].map(finishColor);
  const style = opt(p, 'style', 'abstract');
  const px = 384, py = Math.max(64, Math.round((px * H) / W));
  const mat = printed(['art', style, cols.join(','), seedOf(spec), px, py, !!opt(p, 'mat', true)].join('|'), px, py, (c, w, h) => {
    const r = seeded(seedOf(spec));
    c.fillStyle = '#f4f1ea';
    c.fillRect(0, 0, w, h);
    const m = opt(p, 'mat', true) ? Math.min(w, h) * 0.11 : 0;
    c.save();
    c.beginPath();
    c.rect(m, m, w - 2 * m, h - 2 * m);
    c.clip();
    c.fillStyle = cols[0];
    c.fillRect(0, 0, w, h);
    if (style === 'landscape') {
      c.fillStyle = cols[1];
      c.fillRect(0, h * 0.55, w, h);
      c.fillStyle = cols[2];
      c.beginPath();
      c.arc(w * (0.3 + r() * 0.4), h * 0.4, Math.min(w, h) * 0.12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(0,0,0,0.18)';
      c.beginPath();
      c.moveTo(0, h * 0.58);
      for (let x = 0; x <= w; x += w / 8) c.lineTo(x, h * (0.5 + r() * 0.1));
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.fill();
    } else if (style === 'shapes') {
      const S = Math.min(w, h);
      c.fillStyle = cols[1];
      c.beginPath(); c.arc(w * (0.3 + r() * 0.15), h * (0.3 + r() * 0.15), S * 0.24, 0, Math.PI * 2); c.fill();
      c.fillStyle = cols[2];
      c.beginPath(); c.arc(w * (0.62 + r() * 0.1), h * 0.62, S * 0.22, Math.PI, 0); c.fill();
      c.fillRect(w * 0.1, h * (0.78 + r() * 0.05), w * 0.55, S * 0.05);
      c.strokeStyle = cols[1];
      c.lineWidth = S * 0.02;
      c.beginPath(); c.arc(w * 0.72, h * 0.3, S * 0.13, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 0.85;
      c.fillStyle = '#f4f1ea';
      c.beginPath(); c.arc(w * (0.45 + r() * 0.1), h * 0.5, S * 0.07, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    } else if (style === 'lines') {
      c.strokeStyle = cols[1];
      c.lineWidth = Math.max(1.5, w * 0.008);
      for (let i = 0; i < 14; i++) {
        c.beginPath();
        c.moveTo(-10, h * r());
        c.bezierCurveTo(w * 0.3, h * r(), w * 0.7, h * r(), w + 10, h * r());
        c.stroke();
      }
    } else {
      for (let i = 0; i < 6; i++) {
        c.fillStyle = cols[1 + (i % 2)];
        c.globalAlpha = 0.55 + r() * 0.4;
        c.beginPath();
        if (r() > 0.5) c.ellipse(w * r(), h * r(), w * (0.1 + r() * 0.2), h * (0.1 + r() * 0.2), r() * 3, 0, Math.PI * 2);
        else c.rect(w * r() * 0.8, h * r() * 0.8, w * (0.15 + r() * 0.3), h * (0.15 + r() * 0.3));
        c.fill();
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }, 0.8);
  if (fw) {
    box(g, W, fw, D, frame, 0, cy + H / 2 - fw / 2, 0);
    box(g, W, fw, D, frame, 0, cy - H / 2 + fw / 2, 0);
    box(g, fw, H - 2 * fw, D, frame, -W / 2 + fw / 2, cy, 0);
    box(g, fw, H - 2 * fw, D, frame, W / 2 - fw / 2, cy, 0);
  }
  box(g, W - fw, H - fw, Math.max(0.2, D * 0.4), finish('paint:#f4f1ea'), 0, cy, -D / 2 + Math.max(0.2, D * 0.4) / 2);
  const pic = new T.Mesh(new T.PlaneGeometry(W - 2 * fw, H - 2 * fw), mat);
  pic.position.set(0, cy, -D / 2 + Math.max(0.2, D * 0.4) + 0.05);
  g.add(pic);
  return g;
}

/*
  Mirror. On a wall (spec.elev is the center height) or leaning on the floor.
  params: shape (rect | round | arch | sunburst), lean (true for a floor mirror), stand (a black strut
  behind it, for one that stands away from the wall).
  A sunburst is a small round mirror ringed with metal rays, the overall size taken to the ray tips.
*/
export function mirror(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, H = spec.h, D = spec.d;
  const lean = !!opt(p, 'lean', false);
  const shape = opt(p, 'shape', 'rect');
  const frame = part(spec, 'frame', 'metal:black');
  const glass = finish('mirror');
  const inner = new T.Group();
  const fw = clamp(Math.min(W, H) * 0.035, 0.6, 1.6);
  if (shape === 'sunburst') {
    const R = Math.min(W, H) / 2, r = R * 0.36;
    const ring = new T.Mesh(new T.CylinderGeometry(r, r, 1, 48), frame);
    ring.rotation.x = Math.PI / 2;
    inner.add(ring);
    const m = new T.Mesh(new T.CircleGeometry(r - fw, 48), glass);
    m.position.z = 0.52;
    inner.add(m);
    const n = 32;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const len = k % 2 ? R * 0.78 : R - 0.5;
      rod(inner, V(Math.cos(a) * r, Math.sin(a) * r, 0), V(Math.cos(a) * len, Math.sin(a) * len, 0), 0.32, k % 2 ? 0.18 : 0.12, frame, 6);
      if (!(k % 2)) {
        const tip = new T.Mesh(new T.SphereGeometry(0.45, 8, 6), frame);
        tip.position.set(Math.cos(a) * len, Math.sin(a) * len, 0);
        inner.add(tip);
      }
    }
  } else if (shape === 'round') {
    const r = Math.min(W, H) / 2;
    const ring = new T.Mesh(new T.CylinderGeometry(r, r, 0.8, 64), frame);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(W / (2 * r), 1, H / (2 * r));
    inner.add(ring);
    const m = new T.Mesh(new T.CircleGeometry(r - fw, 64), glass);
    m.scale.set(W / (2 * r), H / (2 * r), 1);
    m.position.z = 0.42;
    inner.add(m);
  } else {
    const s = new T.Shape();
    const hw = W / 2, hh = H / 2;
    if (shape === 'arch') {
      s.moveTo(-hw, -hh);
      s.lineTo(hw, -hh);
      s.lineTo(hw, hh - hw);
      s.absarc(0, hh - hw, hw, 0, Math.PI, false);
      s.lineTo(-hw, -hh);
    } else {
      s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh); s.lineTo(-hw, -hh);
    }
    const body = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false, curveSegments: 32 }), frame);
    body.position.z = -0.4;
    inner.add(body);
    const face = new T.Mesh(new T.ShapeGeometry(s, 32), glass);
    face.scale.set((W - 2 * fw) / W, (H - 2 * fw) / H, 1);
    face.position.z = 0.42;
    inner.add(face);
  }
  if (lean) {
    const tilt = Math.asin(clamp((D - 1) / H, 0, 0.3));
    inner.position.set(0, (H / 2) * Math.cos(tilt), -D / 2 + 0.5 + (H / 2) * Math.sin(tilt));
    inner.rotation.x = -tilt;
    if (opt(p, 'stand', false)) {
      // a U-shaped strut hinged two thirds of the way up the back
      const up = H * 0.62, zAt = -D / 2 + 0.5 + (H - up) * Math.sin(tilt) - 0.6, w = W * 0.3, steel = finish('metal:black');
      [-1, 1].forEach((s) => rod(g, V(s * w, up * Math.cos(tilt), zAt), V(s * w, 0.4, -D / 2 + 0.4), 0.35, 0.35, steel, 8));
      rod(g, V(-w, 0.4, -D / 2 + 0.4), V(w, 0.4, -D / 2 + 0.4), 0.35, 0.35, steel, 8);
    }
  } else {
    inner.position.set(0, spec.elev != null ? spec.elev : 60, -D / 2 + 0.4);
  }
  g.add(inner);
  return g;
}

/* A pair of curtain panels on a rod. spec.elev is the height of the center; the width is rod to rod. */
export function curtains(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, H = spec.h, D = spec.d;
  const cy = spec.elev != null ? spec.elev : H / 2 + 1;
  const cloth = part(spec, 'body', 'fabric:#e9e4d8:linen');
  const rodMat = part(spec, 'rod', 'metal:black');
  const top = cy + H / 2;
  rod(g, V(-W / 2, top - 0.6, 0), V(W / 2, top - 0.6, 0), 0.45, 0.45, rodMat, 10);
  [-1, 1].forEach((sx) => {
    const k = new T.Mesh(new T.SphereGeometry(0.9, 12, 8), rodMat);
    k.position.set(sx * W / 2, top - 0.6, 0);
    g.add(k);
  });
  const open = clamp(opt(p, 'open', 0.55), 0, 0.9);
  const panelW = (W / 2) * (1 - open);
  const folds = Math.max(4, Math.round(panelW / 3));
  const pts = [];
  for (let i = 0; i <= folds * 6; i++) {
    const t = i / (folds * 6);
    pts.push(new T.Vector2(t * panelW, Math.sin(t * folds * Math.PI * 2) * Math.min(1.2, D / 3)));
  }
  const s = new T.Shape();
  pts.forEach((v, i) => (i ? s.lineTo(v.x, v.y) : s.moveTo(v.x, v.y)));
  for (let i = pts.length - 1; i >= 0; i--) s.lineTo(pts[i].x, pts[i].y + 0.25);
  const geo = new T.ExtrudeGeometry(s, { depth: H - 1.6, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  [-1, 1].forEach((sx) => {
    const m = new T.Mesh(geo, cloth);
    m.position.set(sx === -1 ? -W / 2 : W / 2 - panelW, top - 1.2, 0);
    g.add(m);
  });
  return g;
}

/* A simple standing figure, to judge scale. The overall height is the person's height. */
export function person(spec) {
  const g = new T.Group();
  const H = spec.h, k = H / 68;
  const skin = part(spec, 'body', 'paint:#9fb0bd');
  const cap = (r, len, x, y, z, rx = 0, rz = 0) => {
    const m = new T.Mesh(new T.CapsuleGeometry(r, len, 6, 14), skin);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    g.add(m);
    return m;
  };
  [-1, 1].forEach((sx) => {
    cap(2.6 * k, 27 * k, sx * 3.6 * k, 16.5 * k, 0);
    cap(1.9 * k, 21 * k, sx * 8.4 * k, 43 * k, 0, 0, sx * 0.1);
  });
  const torso = cap(5.2 * k, 14 * k, 0, 45 * k, 0);
  torso.scale.z = 0.62;
  const head = new T.Mesh(new T.SphereGeometry(4.2 * k, 20, 14), skin);
  head.position.set(0, H - 4.2 * k, 0);
  head.scale.set(0.86, 1, 0.94);
  g.add(head);
  cyl(g, 1.7 * k, 1.9 * k, 3 * k, skin, 0, H - 11 * k, 0, 12);
  return g;
}
