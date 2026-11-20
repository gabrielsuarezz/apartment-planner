/* Mid-century seating that the plain builders cannot make: molded shell chairs and a plywood
   lounge chair. Generic shapes of the period, not copies of any one design. Inches, origin at
   the center of the footprint on the floor, back toward -z. */
import * as T from 'three';
import { part } from './finishes.js';
import { clamp, cyl, opt, rod, soft, V } from './parts.js';

const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const twoSided = new Map();
// The same finish, seen from both sides: a shell is one thin surface.
function both(mat) {
  let m = twoSided.get(mat);
  if (!m) {
    m = mat.clone();
    m.side = T.DoubleSide;
    twoSided.set(mat, m);
  }
  return m;
}

/**
 * A molded seat-and-back shell. The profile runs from the front lip, across a dished seat and up
 * the back. Across it, the surface curls toward the sitter: each edge is pushed along the
 * profile's own normal, which points up on the seat and forward on the back, so the two blend
 * into one bucket without folds. An armchair's edges rise into arms that sweep down to the front.
 * Returns the surface and the outline of its rim.
 */
function moldedShell(W, D, H, seatH, arms) {
  const prof = new T.CatmullRomCurve3([
    V(0, seatH - 1.4, D / 2 - 0.5),
    V(0, seatH - 0.2, D / 2 - 3),
    V(0, seatH - 0.9, 0),
    V(0, seatH - 0.4, -D / 2 + 5.5),
    V(0, seatH + 3, -D / 2 + 2.8),
    V(0, seatH + (H - seatH) * 0.55, -D / 2 + 1.3),
    V(0, H - 0.4, -D / 2 + 0.5)
  ]);
  const NV = 48, NU = 32;
  const armRise = arms ? clamp(H - seatH - 9, 4, 8) : 0;
  const n = arms ? 2.2 : 3.2;
  const tan = new T.Vector3(), nor = new T.Vector3();
  const pos = [], uv = [], idx = [], rimL = [], rimR = [], rimF = [], rimB = [];
  for (let i = 0; i <= NV; i++) {
    const v = i / NV;
    const c = prof.getPoint(v);
    prof.getTangent(v, tan);
    // the normal toward the sitter, in the side view: up on the seat, forward on the back
    nor.set(0, tan.z, -tan.y).normalize();
    if (nor.y < -0.2 || (nor.z < 0 && v > 0.5)) nor.negate();
    // rounded front corners, a back a little wider than the seat
    const hw = (W / 2 - 0.8) * (0.8 + 0.2 * smooth(0, 0.14, v)) * (0.96 + 0.04 * smooth(0.5, 1, v));
    const rise = arms
      ? 1.4 + armRise * smooth(0.04, 0.42, v) * (1 - 0.55 * smooth(0.7, 1, v))
      : 2.0 + 0.8 * smooth(0.45, 0.8, v);
    for (let j = 0; j <= NU; j++) {
      const u = (j / NU) * 2 - 1;
      const k = Math.abs(u) ** n;
      // edges also tuck in a little as they rise, like a pressed shell
      const p = V(u * hw * (1 - 0.06 * k), c.y + nor.y * rise * k, c.z + nor.z * rise * k);
      pos.push(p.x, p.y, p.z);
      uv.push(u * hw, v * 40);
      if (j === 0) rimL.push(p);
      if (j === NU) rimR.push(p);
      if (i === 0) rimF.push(p);
      if (i === NV) rimB.push(p);
    }
  }
  for (let i = 0; i < NV; i++) {
    for (let j = 0; j < NU; j++) {
      const a = i * (NU + 1) + j, b = a + NU + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // the rim, once round: up the right side, across the top, down the left, across the front
  const rim = [...rimR, ...rimB.slice().reverse(), ...rimL.slice().reverse(), ...rimF];
  return { geo, rim };
}

/*
  Molded shell chair.
  params: arms (true for the armchair), base (dowel | wire | pedestal | rocker), seatHeight,
          pad (a thin seat cushion).
  finishes: shell (paint:#hex:gloss reads as molded fiberglass or plastic, wood:* as plywood),
            legs (the dowels or runners), metal (the wire frame), seat (the pad).
*/
export function shellchair(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const base = opt(p, 'base', 'dowel');
  const arms = !!opt(p, 'arms', false);
  const seatH = clamp(opt(p, 'seatHeight', base === 'rocker' ? 16 : 17.5), 10, H - 10);
  const shellMat = both(part(spec, 'shell', 'paint:#ece6d9:gloss'));
  const wood = part(spec, 'legs', 'wood:walnut');
  const metal = part(spec, 'metal', 'metal:black');
  const shell = moldedShell(W, D, H, seatH, arms);
  g.add(new T.Mesh(shell.geo, shellMat));
  // a rolled edge gives the shell its thickness
  const pts = shell.rim.filter((q, i, all) => i === 0 || q.distanceTo(all[i - 1]) > 0.05);
  g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 220, 0.32, 8, true), shellMat));
  if (opt(p, 'pad', false)) {
    const pad = soft(g, W * 0.56, 1.1, D * 0.44, 0.5, part(spec, 'seat', 'fabric:#d8d0c0:linen'), 0, seatH - 0.25, 0);
    pad.rotation.x = 0.04;
  }

  // where the base meets the underside of the seat
  const mx = W * 0.26, mz = D * 0.24, my = seatH - 1.6;
  const mounts = [[-mx, -mz], [mx, -mz], [-mx, mz], [mx, mz]];
  if (base === 'pedestal') {
    const foot = Math.min(W, D) * 0.4;
    const prof = [[foot, 0], [foot, 0.4], [foot * 0.75, 1], [foot * 0.3, 2.6], [1.3, my * 0.4], [1.2, my * 0.7], [3, my - 0.4], [4, my]];
    const lathe = new T.LatheGeometry(new T.SplineCurve(prof.map(([x, y]) => new T.Vector2(x, y))).getSpacedPoints(36), 40);
    g.add(new T.Mesh(lathe, both(part(spec, 'metal', 'metal:white'))));
    return g;
  }
  if (base === 'wire') {
    const feet = mounts.map(([x, z]) => V(Math.sign(x) * (W / 2 - 2), 0, Math.sign(z) * (D / 2 - 2.5)));
    mounts.forEach(([x, z], i) => rod(g, feet[i], V(x, my, z), 0.32, 0.32, metal, 8));
    const mid = feet.map((f, i) => V((f.x + mounts[i][0]) / 2, my * 0.45, (f.z + mounts[i][1]) / 2));
    rod(g, mid[0], mid[3], 0.18, 0.18, metal, 6);
    rod(g, mid[1], mid[2], 0.18, 0.18, metal, 6);
    rod(g, mid[0], mid[1], 0.18, 0.18, metal, 6);
    rod(g, mid[2], mid[3], 0.18, 0.18, metal, 6);
    return g;
  }
  // dowel legs on a wire frame, the rocker with runners under them
  const rocker = base === 'rocker';
  const lift = rocker ? 3 : 0;
  const feet = mounts.map(([x, z]) => V(Math.sign(x) * (W / 2 - (rocker ? 3 : 2)), lift, Math.sign(z) * (D / 2 - (rocker ? 4 : 2.5))));
  const knee = feet.map((f, i) => V(f.x + (mounts[i][0] - f.x) * 0.45, lift + (my - lift) * 0.45, f.z + (mounts[i][1] - f.z) * 0.45));
  mounts.forEach(([x, z], i) => {
    rod(g, knee[i], V(x, my, z), 0.3, 0.3, metal, 8);
    rod(g, feet[i], knee[i], 0.55, 0.62, wood, 12);
    const cap = new T.Mesh(new T.SphereGeometry(0.62, 10, 6), metal);
    cap.position.copy(knee[i]);
    g.add(cap);
  });
  rod(g, knee[0], knee[3], 0.16, 0.16, metal, 6);
  rod(g, knee[1], knee[2], 0.16, 0.16, metal, 6);
  if (rocker) {
    // a curved runner along each side, meeting the feet
    [-1, 1].forEach((sx) => {
      const x = sx * (W / 2 - 3);
      const len = D + 4, sag = 2.6;
      const pts = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, z = -len / 2 + len * t;
        pts.push(V(x, 0.6 + sag * (2 * t - 1) ** 2, z));
      }
      g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, 0.6, 8, false), wood));
      [-1, 1].forEach((sz) => rod(g, V(x, 0.8 + sag * 0.35, sz * (D / 2 - 4)), V(x, lift + 0.4, sz * (D / 2 - 4)), 0.3, 0.3, metal, 6));
    });
  }
  return g;
}

/*
  Lounge chair, or its ottoman: molded plywood shells holding thick leather cushions, on a low
  swivel base. The overall height is to the top of the headrest.
  params: ottoman (true for the footstool).
  finishes: shell (plywood), body (the cushions), base (the swivel base).
*/
export function lounge(spec) {
  const g = new T.Group();
  const p = spec.params || {};
  const W = spec.w, D = spec.d, H = spec.h;
  const shellMat = part(spec, 'shell', 'wood:walnut');
  const leather = part(spec, 'body', 'leather:#2b211c');
  const metal = part(spec, 'base', 'metal:black');
  const button = (x, y, z, parent) => {
    const b = new T.Mesh(new T.SphereGeometry(0.4, 8, 6), leather);
    b.scale.set(1, 1, 0.5);
    b.position.set(x, y, z);
    parent.add(b);
  };

  // swivel base: arms out to the feet, a column up to the seat
  const legsN = opt(p, 'ottoman', false) ? 4 : 5;
  const reach = Math.min(W, D) / 2 - 1.5;
  for (let i = 0; i < legsN; i++) {
    const a = (i / legsN) * Math.PI * 2 + Math.PI / 2;
    rod(g, V(0, 3.4, 0), V(Math.cos(a) * reach, 1.0, Math.sin(a) * reach), 0.9, 0.55, metal, 8);
    cyl(g, 0.8, 0.9, 1.0, metal, Math.cos(a) * reach, 0, Math.sin(a) * reach, 10);
  }
  cyl(g, 2, 2.6, 2.2, metal, 0, 2.6, 0, 20);

  if (opt(p, 'ottoman', false)) {
    const top = H;
    cyl(g, 1.3, 1.3, top - 9, metal, 0, 4.8, 0, 12);
    const tray = new T.Group();
    soft(tray, W - 1, 1.1, D - 1, 0.5, shellMat, 0, 0, 0);
    soft(tray, W - 2.4, 4.8, D - 2.4, 2.2, leather, 0, 2.9, 0);
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => button(sx * (W / 5), 5.3, sz * (D / 5), tray)));
    tray.position.set(0, top - 5.6, 0);
    tray.rotation.x = -0.12;
    g.add(tray);
    return g;
  }

  const seatY = clamp(H * 0.42, 13, 17);
  cyl(g, 1.3, 1.3, seatY - 8, metal, 0, 4.8, 0, 12);
  // seat: tilted back, front a little higher
  const seat = new T.Group();
  const sd = D * 0.56;
  soft(seat, W - 6, 1.2, sd, 0.6, shellMat, 0, 0, 0);
  soft(seat, W - 7.5, 5, sd - 1.5, 2.3, leather, 0, 3.1, 0.4);
  [-1, 0, 1].forEach((k) => button(k * (W - 7.5) / 4, 5.6, 0.6, seat));
  seat.position.set(0, seatY, D * 0.12);
  seat.rotation.x = -0.16;
  g.add(seat);

  // back and headrest: two reclined shells with their own cushions
  const recline = -0.42;
  const backH = (H - seatY) * 0.62, headH = (H - seatY) * 0.3;
  const back = new T.Group();
  soft(back, W - 4, backH, 1.2, 0.6, shellMat, 0, backH / 2, 0);
  soft(back, W - 5.5, backH - 1.2, 5, 2.3, leather, 0, backH / 2, 3);
  [-1, 1].forEach((k) => button(k * (W - 5.5) / 5, backH / 2, 5.5, back));
  back.position.set(0, seatY + 3.2, -D / 2 + 9);
  back.rotation.x = recline;
  g.add(back);
  const head = new T.Group();
  soft(head, W - 7, headH, 1.2, 0.6, shellMat, 0, headH / 2, 0);
  soft(head, W - 8.5, headH - 1, 4.4, 2.1, leather, 0, headH / 2, 2.8);
  const gap = 1.2;
  head.position.set(0, seatY + 3.2 + Math.cos(recline) * (backH + gap), -D / 2 + 9 + Math.sin(recline) * (backH + gap));
  head.rotation.x = recline;
  g.add(head);

  // arms: plywood shells with a leather pad, running forward from the back
  [-1, 1].forEach((sx) => {
    const arm = new T.Group();
    const len = D * 0.62;
    soft(arm, 2.6, 1.1, len, 0.5, shellMat, 0, 0, 0);
    soft(arm, 3.2, 2.2, len - 4, 1, leather, 0, 1.5, 1);
    arm.position.set(sx * (W / 2 - 1.6), seatY + 8.5, -D * 0.05);
    arm.rotation.x = -0.1;
    g.add(arm);
    rod(g, V(sx * (W / 2 - 1.6), seatY + 1.5, D * 0.1), V(sx * (W / 2 - 1.6), seatY + 8, D * 0.02), 0.6, 0.6, metal, 8);
  });
  return g;
}
