/* Building blocks shared by every furniture model. Everything here works in inches with y up. */
import * as T from 'three';

export const V = (x, y, z) => new T.Vector3(x, y, z);

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** A sharp-edged box centered at (x, y, z). */
export function box(parent, w, h, d, mat, x, y, z) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** A box with rounded edges, centered at (x, y, z). Its texture coordinates are in inches. */
export function soft(parent, w, h, d, r, mat, x, y, z) {
  r = Math.max(0.01, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
  const s = new T.Shape();
  const hw = w / 2 - r, hh = h / 2 - r;
  s.moveTo(-hw, -hh - r);
  s.lineTo(hw, -hh - r);
  s.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  s.lineTo(hw + r, hh);
  s.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  s.lineTo(-hw, hh + r);
  s.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  s.lineTo(-hw - r, -hh);
  s.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.01, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.9, bevelSegments: 3, curveSegments: 6 });
  g.center();
  const m = new T.Mesh(g, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** A straight member of the given cross-section running from p0 to p1. */
export function beam(parent, p0, p1, sx, sz, mat) {
  const dir = new T.Vector3().subVectors(p1, p0);
  const m = new T.Mesh(new T.BoxGeometry(sx, dir.length(), sz), mat);
  m.position.addVectors(p0, p1).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
  return m;
}

/** Multiplies a geometry's texture coordinates, so a 0..1 mapping becomes one in inches. */
export function scaleUV(geo, su, sv, from = 0, to = Infinity) {
  const uv = geo.attributes.uv;
  for (let i = from; i < Math.min(to, uv.count); i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}

// A cylinder whose texture coordinates are in inches: around the side, and across the caps.
function inchCylinder(rTop, rBottom, h, seg) {
  const geo = new T.CylinderGeometry(rTop, rBottom, h, seg);
  const side = (seg + 1) * 2, r = Math.max(rTop, rBottom);
  scaleUV(geo, 2 * Math.PI * r, h, 0, side);
  scaleUV(geo, 2 * r, 2 * r, side);
  return geo;
}

/** An upright cylinder (or cone, when the radii differ) standing on height y0. */
export function cyl(parent, rTop, rBottom, h, mat, x, y0, z, seg = 24) {
  const m = new T.Mesh(inchCylinder(rTop, rBottom, h, seg), mat);
  m.position.set(x, y0 + h / 2, z);
  parent.add(m);
  return m;
}

/** A round member from p0 to p1, optionally tapering. */
export function rod(parent, p0, p1, r0, r1, mat, seg = 12) {
  const dir = new T.Vector3().subVectors(p1, p0);
  const m = new T.Mesh(inchCylinder(r1, r0, dir.length(), seg), mat);
  m.position.addVectors(p0, p1).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
  return m;
}

/** A flat slab with a rectangular, round or oval outline and softened edges, its top at height `top`. */
export function slab(parent, shape, w, d, t, mat, top, x = 0, z = 0) {
  if (shape === 'rect') return soft(parent, w, t, d, Math.min(0.35, t / 2.5), mat, x, top - t / 2, z);
  const bevel = Math.min(0.15, t / 4);
  const s = new T.Shape();
  s.absellipse(0, 0, w / 2 - bevel, d / 2 - bevel, 0, Math.PI * 2, false, 0);
  const g = new T.ExtrudeGeometry(s, { depth: t - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 64 });
  g.rotateX(-Math.PI / 2);
  const m = new T.Mesh(g, mat);
  m.position.set(x, top - t + bevel, z);
  parent.add(m);
  return m;
}

// Sweeps a closed 2D profile [u, v] (u = inches toward the arc center, v = height)
// along a horizontal arc of radius R centered at (0, zc), from angle a0 to a1.
export function sweepArc(profile, R, zc, a0, a1, segs) {
  const pos = [], uv = [], idx = [];
  const n = profile.length;
  const per = [0];
  for (let i = 1; i <= n; i++) {
    const p = profile[i % n], q = profile[i - 1];
    per.push(per[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]));
  }
  for (let s = 0; s <= segs; s++) {
    const a = a0 + (a1 - a0) * (s / segs);
    const sa = Math.sin(a), ca = Math.cos(a);
    for (let i = 0; i <= n; i++) {
      const [u, v] = profile[i % n];
      const rr = R - u;
      pos.push(rr * sa, v, zc - rr * ca);
      uv.push(R * a, per[i]);
    }
  }
  for (let s = 0; s < segs; s++) {
    for (let i = 0; i < n; i++) {
      const a = s * (n + 1) + i, b = a + n + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Rounded-rectangle profile, counter-clockwise in (u, v).
export function roundRect(u0, u1, v0, v1, r, steps = 6) {
  r = Math.min(r, (u1 - u0) / 2, (v1 - v0) / 2);
  const pts = [];
  const corner = (cu, cv, start) => {
    for (let i = 0; i <= steps; i++) {
      const t = start + (i / steps) * (Math.PI / 2);
      pts.push([cu + Math.cos(t) * r, cv + Math.sin(t) * r]);
    }
  };
  corner(u1 - r, v0 + r, -Math.PI / 2);
  corner(u1 - r, v1 - r, 0);
  corner(u0 + r, v1 - r, Math.PI / 2);
  corner(u0 + r, v0 + r, Math.PI);
  return pts;
}

/** Reads an option with a fallback, so builders tolerate missing params. */
export const opt = (params, key, fallback) => (params && params[key] != null ? params[key] : fallback);

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
