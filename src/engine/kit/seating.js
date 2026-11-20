/* Generic seating. Each builder works in inches, origin at the center of the footprint on the
   floor, back toward -z, and sizes itself from the spec's overall width, depth and height. */
import * as T from 'three';
import { part } from './finishes.js';
import { box, clamp, cyl, opt, rod, scaleUV, soft, V } from './parts.js';

/**
 * Legs at the given [x, z] spots, from the floor up to height h. 'splay' is the mid-century
 * leg: round, tapering toward the floor and angled out from the middle of the piece.
 */
export function legs(g, style, spots, h, mat) {
  if (style === 'none' || h <= 0.2) return;
  spots.forEach(([x, z]) => {
    if (style === 'block') box(g, 2.4, h, 2.4, mat, x, h / 2, z);
    else if (style === 'metal') cyl(g, 0.45, 0.45, h, mat, x, 0, z, 10);
    else if (style === 'splay') {
      const out = clamp(h * 0.22, 0.8, 2.6);
      rod(g, V(x + Math.sign(x) * out, 0, z + Math.sign(z) * out * 0.7), V(x, h + 0.3, z), 0.45, 0.95, mat, 14);
    } else cyl(g, 1.0, 0.6, h, mat, x, 0, z, 14);
  });
}

/** Buttons pressed into a cushion face: rows × cols across a w × h face centered at (x, y, z). */
function buttons(g, mat, x, y, z, w, h, cols, rows, tilt = 0) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bx = x - w / 2 + (w * (c + 0.5)) / cols + (r % 2 ? (w / cols) * 0.25 : -(w / cols) * 0.25) * (cols > 1 ? 1 : 0);
      const by = y - h / 2 + (h * (r + 0.5)) / rows;
      const b = new T.Mesh(new T.SphereGeometry(0.42, 10, 6), mat);
      b.scale.set(1, 1, 0.55);
      b.position.set(bx, by, z - Math.sin(tilt) * (by - y));
      g.add(b);
    }
  }
}

/*
  Sofa, loveseat, armchair or sectional.
  params: seats, arms (track | round | slim | wood | none), legs (taper | splay | block | metal | none),
          back (cushions | tight), seatHeight, armHeight, legHeight, tufted (buttons in the
          back), bench (one long seat cushion), chaise (left | right, as you face it) with
          bodyDepth for an L-shaped piece.
  'wood' arms are the Danish kind: a slim wooden rail on posts, open underneath, in the legs' finish.
*/
export function sofa(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const fabric = part(spec, 'body', 'fabric:#d8d2c4:linen');
  const legMat = part(spec, 'legs', 'wood:walnut');
  const arms = opt(p, 'arms', 'track');
  const legStyle = opt(p, 'legs', 'taper');
  const tight = opt(p, 'back', 'cushions') === 'tight';
  const chaise = opt(p, 'chaise', null);
  const side = chaise === 'left' ? -1 : 1;
  const bodyD = chaise ? clamp(opt(p, 'bodyDepth', 38), 24, D) : D;
  const legH = legStyle === 'none' ? 0.6 : clamp(opt(p, 'legHeight', 5), 1, 9);
  const seatH = clamp(opt(p, 'seatHeight', 18), legH + 7, H - 5);
  const tufted = !!opt(p, 'tufted', false);
  const bench = !!opt(p, 'bench', false);
  const woodArms = arms === 'wood';
  const armW = arms === 'none' ? 0 : arms === 'slim' ? 4 : arms === 'round' ? 9 : woodArms ? 2.6 : 7;
  const armH = clamp(opt(p, 'armHeight', seatH + 7), seatH + 2, H);
  const backT = clamp(bodyD * 0.2, 5, 9);
  const innerW = W - 2 * armW;
  const seats = clamp(Math.round(opt(p, 'seats', Math.max(1, Math.round(innerW / 27)))), 1, 6);
  const cw = innerW / seats;
  const cushionT = 5.5;
  const baseH = seatH - legH - cushionT + 1;
  const zBack = -D / 2, zBodyMid = zBack + bodyD / 2, zFront = zBack + bodyD;
  const seatD = bodyD - backT - 0.4;

  // frame, back and arms
  soft(g, W, baseH, bodyD, 1.2, fabric, 0, legH + baseH / 2, zBodyMid);
  soft(g, W, H - legH - 1, backT, 2, fabric, 0, legH + (H - legH - 1) / 2 + 1, zBack + backT / 2);
  if (woodArms) {
    [-1, 1].forEach((sx) => {
      const x = sx * (W / 2 - armW / 2);
      soft(g, armW, 1.4, bodyD - 2, 0.6, legMat, x, armH - 0.7, zBodyMid + 0.6);
      rod(g, V(x, legH + baseH - 0.5, zFront - 3), V(x, armH - 1.2, zFront - 2.2), 0.65, 0.65, legMat, 12);
      box(g, armW * 0.6, armH - legH - baseH, 2.2, legMat, x, legH + baseH + (armH - legH - baseH) / 2 - 0.6, zBack + backT + 1);
    });
  } else if (armW) {
    [-1, 1].forEach((sx) => {
      soft(g, armW, armH - legH, bodyD, arms === 'round' ? armW / 2 - 0.3 : 1.6, fabric, sx * (W / 2 - armW / 2), legH + (armH - legH) / 2, zBodyMid);
    });
  }

  // seat and back cushions; a chaise replaces the cushion at its end with one long cushion
  if (bench && !chaise) soft(g, innerW - 0.5, cushionT, seatD, 2, fabric, 0, seatH - cushionT / 2, zBack + backT + 0.2 + seatD / 2);
  for (let i = 0; i < seats; i++) {
    const x = -innerW / 2 + cw * (i + 0.5);
    const isChaise = chaise && ((side === 1 && i === seats - 1) || (side === -1 && i === 0));
    const len = isChaise ? D - backT - 0.4 : seatD;
    if (!bench || chaise) soft(g, cw - 0.5, cushionT, len, 2, fabric, x, seatH - cushionT / 2, zBack + backT + 0.2 + len / 2);
    if (!tight) {
      const bh = clamp(H - seatH - 1.5, 6, 22);
      const cushion = soft(g, cw - 1.2, bh, 6, 2.6, fabric, x, seatH + bh / 2 + 0.3, zBack + backT + 2.4);
      cushion.rotation.x = -0.13;
      if (tufted) buttons(g, fabric, x, seatH + bh / 2 + 0.3, zBack + backT + 5.45, cw - 6, bh - 5, 2, 2, -0.13);
    }
  }
  if (tight && tufted) {
    const bh = H - seatH - 2;
    const cols = Math.max(2, Math.round(innerW / 11));
    buttons(g, fabric, 0, seatH + bh / 2 + 0.5, zBack + backT + 0.1, innerW - 6, bh - 3, cols, 2);
  }

  // the chaise's own base, flush with the outer edge
  if (chaise) {
    const chW = cw + armW;
    soft(g, chW, baseH, D - bodyD + 1.2, 1.2, fabric, side * (W / 2 - chW / 2), legH + baseH / 2, zFront + (D - bodyD) / 2 - 0.6);
  }

  const lx = W / 2 - 3, back = zBack + 3, front = zFront - 3;
  const spots = [[-lx, back], [lx, back], [-lx, front], [lx, front]];
  if (W > 84) spots.push([0, back], [0, front]);
  if (chaise) {
    const chW = cw + armW, end = D / 2 - 3;
    spots.push([side * (W / 2 - 3), end], [side * (W / 2 - chW + 3), end]);
  }
  legs(g, legStyle, spots, legH, legMat);
  return g;
}

/* Ottoman or pouf. params: shape (rect | round), legs, tufted. */
export function ottoman(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const fabric = part(spec, 'body', 'fabric:#d8d2c4:linen');
  const legStyle = opt(p, 'legs', 'taper');
  const legH = legStyle === 'none' ? 0 : clamp(opt(p, 'legHeight', 4), 1, H - 4);
  if (opt(p, 'shape', 'rect') === 'round') {
    const r = Math.min(W, D) / 2;
    const body = cyl(g, r, r * 0.94, H - legH - 2, fabric, 0, legH, 0, 40);
    body.scale.set(W / (2 * r), 1, D / (2 * r));
    const top = new T.Mesh(scaleUV(new T.SphereGeometry(r, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), 2 * Math.PI * r, r * 1.6), fabric);
    top.scale.set(W / (2 * r), 2.2 / r, D / (2 * r));
    top.position.y = H - 2.2;
    g.add(top);
    const lr = r * 0.62;
    legs(g, legStyle, [[-lr, -lr], [lr, -lr], [-lr, lr], [lr, lr]].map(([x, z]) => [x * (W / (2 * r)) * 0.9, z * (D / (2 * r)) * 0.9]), legH, part(spec, 'legs', 'wood:walnut'));
  } else {
    soft(g, W, H - legH, D, 2.2, fabric, 0, legH + (H - legH) / 2, 0);
    legs(g, legStyle, [[-W / 2 + 3, -D / 2 + 3], [W / 2 - 3, -D / 2 + 3], [-W / 2 + 3, D / 2 - 3], [W / 2 - 3, D / 2 - 3]], legH, part(spec, 'legs', 'wood:walnut'));
  }
  return g;
}

/*
  Dining chair, stool, bench or simple desk chair.
  params: style (dining | stool | bench | office), back (solid | slat | curve | none), seatHeight,
          seat (rect | round), pad (true for an upholstered seat), legs (taper | block | metal).
  For a stool or bench with no back, the overall height is the seat height.
*/
export function chair(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const style = opt(p, 'style', 'dining');
  const frame = part(spec, 'frame', 'wood:oak');
  const padMat = part(spec, 'seat', 'fabric:#cfc8ba:linen');
  const back = opt(p, 'back', style === 'dining' ? 'solid' : style === 'office' ? 'solid' : 'none');
  const hasBack = back !== 'none';
  const seatH = clamp(opt(p, 'seatHeight', hasBack ? Math.min(18, H * 0.55) : H), 8, H);
  const round = opt(p, 'seat', 'rect') === 'round';
  const pad = !!opt(p, 'pad', style === 'office');
  const legStyle = opt(p, 'legs', 'taper');
  const seatT = pad ? 3 : 1.6;

  if (style === 'office') {
    const metal = part(spec, 'frame', 'metal:black');
    const r = Math.min(W, D) / 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      rod(g, V(0, 3.2, 0), V(Math.cos(a) * (r - 1.5), 2.2, Math.sin(a) * (r - 1.5)), 0.8, 0.6, metal, 8);
      const wheel = new T.Mesh(new T.SphereGeometry(1.1, 10, 8), metal);
      wheel.position.set(Math.cos(a) * (r - 1.3), 1.1, Math.sin(a) * (r - 1.3));
      g.add(wheel);
    }
    cyl(g, 1, 1, seatH - seatT - 3, metal, 0, 3, 0, 12);
    soft(g, W - 5, seatT, D - 5, 1.3, padMat, 0, seatH - seatT / 2, 0.5);
    const bh = H - seatH - 2;
    const b = soft(g, W - 7, bh, 2.6, 1.2, padMat, 0, seatH + 2 + bh / 2, -D / 2 + 4);
    b.rotation.x = -0.12;
    box(g, 1.4, 6, 1.4, metal, 0, seatH + 1, -D / 2 + 4.6);
    return g;
  }

  // seat
  if (round) {
    const r = Math.min(W, D) / 2;
    const seat = cyl(g, r, r, seatT, pad ? padMat : frame, 0, seatH - seatT, 0, 36);
    seat.scale.set(W / (2 * r), 1, D / (2 * r));
  } else if (pad) {
    soft(g, W, 1.4, D, 0.4, frame, 0, seatH - seatT - 0.2, 0);
    soft(g, W - 0.8, seatT, D - 0.8, 1.1, padMat, 0, seatH - seatT / 2 + 0.3, 0);
  } else {
    soft(g, W, seatT, D, 0.4, frame, 0, seatH - seatT / 2, 0);
  }

  // legs, splayed a touch for tapered ones
  const under = seatH - seatT;
  const ix = W / 2 - (round ? W * 0.18 : 1.6), iz = D / 2 - (round ? D * 0.18 : 1.6);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const top = V(sx * ix, under, sz * iz);
    if (legStyle === 'block') box(g, 1.6, under, 1.6, frame, top.x, under / 2, top.z);
    else if (legStyle === 'metal') rod(g, V(top.x, 0, top.z), top, 0.4, 0.4, part(spec, 'frame', 'metal:black'), 8);
    else rod(g, V(top.x + sx * 0.8, 0, top.z + sz * 0.8), top, 0.55, 0.9, frame, 10);
  });
  // a footrest ring for tall stools
  if (!hasBack && seatH > 22 && style !== 'bench') {
    const y = seatH - 14;
    [[-1, 1], [1, 1]].forEach(([sx, sz]) => rod(g, V(sx * ix, y, sz * iz), V(sx * ix, y, -sz * iz), 0.4, 0.4, frame, 8));
    rod(g, V(-ix, y, iz), V(ix, y, iz), 0.4, 0.4, frame, 8);
  }

  if (hasBack) {
    const bh = H - seatH;
    const z = -D / 2 + 0.9;
    [-1, 1].forEach((sx) => rod(g, V(sx * (W / 2 - 1.4), seatH - 1, z), V(sx * (W / 2 - 1.4), H, z - 1.6), 0.8, 0.7, frame, 10));
    if (back === 'curve') {
      // A bent rail that wraps around the sitter, on a wide center splat: the mid-century
      // dining chair.
      const R = W * 0.62, span = 1.5;
      const rail = new T.Mesh(new T.TorusGeometry(R, 1.0, 10, 40, span), frame);
      rail.rotation.set(Math.PI / 2, 0, -Math.PI / 2 - span / 2);
      rail.scale.set(1, 1, 1.6);
      rail.position.set(0, H - 1.6, z - 1.4 + R);
      g.add(rail);
      soft(g, W * 0.36, bh - 4.5, 0.8, 0.35, frame, 0, seatH + (bh - 4.5) / 2 + 0.5, z - 1);
    } else if (back === 'slat') {
      const n = Math.max(3, Math.round(W / 4.5));
      for (let i = 1; i < n; i++) {
        const x = -W / 2 + 1.4 + ((W - 2.8) * i) / n;
        rod(g, V(x, seatH + 2, z - 0.2), V(x, H - 2, z - 1.4), 0.35, 0.35, frame, 8);
      }
      rod(g, V(-W / 2 + 1.4, H - 1, z - 1.5), V(W / 2 - 1.4, H - 1, z - 1.5), 0.7, 0.7, frame, 10);
    } else {
      const panel = soft(g, W - 3.6, bh * 0.52, 1.1, 0.5, pad ? padMat : frame, 0, H - bh * 0.3, z - 1.1);
      panel.rotation.x = -0.1;
    }
  }
  return g;
}
