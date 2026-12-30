/* A rounded, bendable box: the building block for cushions, padded arms and planks. Where parts.soft
   is an extruded box, this one is a grid of points that can swell in the middle, lean, taper or
   dimple, with smooth normals. Works in inches with y up. */
import * as T from 'three';

// Grid stops along one axis: close together over the rounded edges, `n` even steps in between.
function stops(size, r, n, corner) {
  const half = size / 2, out = [];
  for (let i = 0; i < corner; i++) out.push(-half + r - r * Math.tan(((1 - i / corner) * Math.PI) / 4));
  for (let i = 0; i <= n; i++) out.push(-half + r + ((size - 2 * r) * i) / n);
  for (let i = corner - 1; i >= 0; i--) out.push(half - r + r * Math.tan(((1 - i / corner) * Math.PI) / 4));
  return out;
}

// Points shared by two faces of the box get one averaged normal, so no seam shows at the edges.
function weldNormals(geo) {
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
    const at = seen.get(key);
    if (at) at.push(i); else seen.set(key, [i]);
  }
  seen.forEach((ids) => {
    if (ids.length < 2) return;
    let x = 0, y = 0, z = 0;
    ids.forEach((i) => { x += n.getX(i); y += n.getY(i); z += n.getZ(i); });
    const len = Math.hypot(x, y, z) || 1;
    ids.forEach((i) => n.setXYZ(i, x / len, y / len, z / len));
  });
}

/**
 * A w × h × d box centered at (x, y, z).
 * r: edge radius. puff: how far each pair of faces swells in the middle, [x, y, z].
 * seg: grid steps along each axis between the rounded edges; corner: steps around half an edge.
 * warp(p, u, v, t): moves a point; u, v, t are its place in the box from -1 to 1.
 * grain: the axis wood grain runs along ('x', 'y' or 'z').
 * pipe: { r, axis }: a cord sewn around the edges of the two faces across that axis.
 */
export function plump(parent, w, h, d, mat, x, y, z, { r = 1.6, puff, seg = [6, 2, 6], corner = 3, warp, grain, pipe } = {}) {
  r = Math.max(0.02, Math.min(r, w / 2 - 0.02, h / 2 - 0.02, d / 2 - 0.02));
  const n = seg.map((s) => s + corner * 2);
  const sx = stops(w, r, seg[0], corner), sy = stops(h, r, seg[1], corner), sz = stops(d, r, seg[2], corner);
  const geo = new T.BoxGeometry(1, 1, 1, n[0], n[1], n[2]);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const xFaces = 2 * (n[1] + 1) * (n[2] + 1), yFaces = xFaces + 2 * (n[0] + 1) * (n[2] + 1);
  const inner = [w / 2 - r, h / 2 - r, d / 2 - r];
  const p = new T.Vector3(), core = new T.Vector3();
  const lim = (v, m) => Math.max(-m, Math.min(m, v));
  // rounds a point of the plain box, then swells and bends it
  const shape = () => {
    core.set(lim(p.x, inner[0]), lim(p.y, inner[1]), lim(p.z, inner[2]));
    p.sub(core).setLength(r).add(core);
    const u = (2 * p.x) / w, v = (2 * p.y) / h, t = (2 * p.z) / d;
    if (puff) {
      p.x += u * puff[0] * (1 - v * v) * (1 - t * t);
      p.y += v * puff[1] * (1 - u * u) * (1 - t * t);
      p.z += t * puff[2] * (1 - u * u) * (1 - v * v);
    }
    if (warp) warp(p, u, v, t);
  };
  for (let i = 0; i < pos.count; i++) {
    p.set(sx[Math.round((pos.getX(i) + 0.5) * n[0])], sy[Math.round((pos.getY(i) + 0.5) * n[1])], sz[Math.round((pos.getZ(i) + 0.5) * n[2])]);
    shape();
    pos.setXYZ(i, p.x, p.y, p.z);
    const face = i < xFaces ? 'x' : i < yFaces ? 'y' : 'z';
    if (grain) {
      const along = p[grain], across = face === 'y' ? (grain === 'x' ? p.z : p.x) : grain === 'y' ? (face === 'x' ? p.z : p.x) : p.y;
      uv.setXY(i, along + x * 3 + y * 7, across + y * 5 + z * 0.7);
    } else if (face === 'x') uv.setXY(i, p.z, p.y);
    else if (face === 'y') uv.setXY(i, p.x, p.z);
    else uv.setXY(i, p.x, p.y);
  }
  geo.clearGroups();
  weldNormals(geo);
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  if (pipe) {
    // a loop at 45 degrees over each edge, passed through the same bends as the box
    const [a, b, c] = pipe.axis === 'z' ? ['x', 'y', 'z'] : pipe.axis === 'x' ? ['y', 'z', 'x'] : ['x', 'z', 'y'];
    const half = { x: w / 2, y: h / 2, z: d / 2 }, ha = half[a], hb = half[b], n1 = pipe.steps || 14;
    [-1, 1].forEach((s) => {
      const pts = [];
      [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([qa, qb], k) => {
        const [na, nb] = [[-1, 1], [-1, -1], [1, -1], [1, 1]][k];
        for (let i = 0; i < n1; i++) {
          const f = i / n1;
          p[a] = ha * (qa + (na - qa) * f);
          p[b] = hb * (qb + (nb - qb) * f);
          p[c] = s * half[c];
          shape();
          pts.push(p.clone());
        }
      });
      m.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, 'catmullrom', 0.3), n1 * 8, pipe.r || 0.2, 5, true), pipe.mat || mat));
    });
  }
  return m;
}

/** Turns a finished piece into its left-right mirror image, in place. */
export function mirrorX(group) {
  group.traverse((o) => {
    if (o === group) return;
    o.position.x *= -1;
    o.quaternion.set(o.quaternion.x, -o.quaternion.y, -o.quaternion.z, o.quaternion.w);
    if (!o.isMesh) return;
    const geo = o.geometry, pos = geo.attributes.position, nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) { pos.setX(i, -pos.getX(i)); nor.setX(i, -nor.getX(i)); }
    // mirroring turns every triangle inside out, so swap two corners of each
    if (geo.index) {
      const idx = geo.index;
      for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
    } else {
      for (const at of Object.values(geo.attributes)) {
        for (let i = 0; i < at.count; i += 3) {
          for (let k = 0; k < at.itemSize; k++) { const a = at.getComponent(i + 1, k); at.setComponent(i + 1, k, at.getComponent(i + 2, k)); at.setComponent(i + 2, k, a); }
        }
      }
    }
  });
  return group;
}
