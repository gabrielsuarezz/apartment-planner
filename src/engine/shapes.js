/* Small mesh helpers shared by the apartment builder and the built-ins. Everything is in plan
   feet: plan x -> world x, plan y -> world z, height -> world y. */
import * as T from 'three';

export const FACING = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export function mesh(geo, mat, cast = true, receive = true) {
  const m = new T.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// Box UVs in feet, so tiled textures (granite) keep their true scale on any size of box.
export function feetUV(geo, w, h, d) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [su, sv] = dims[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  return geo;
}

export function boxRect(parent, x0, y0, x1, y1, z0, z1, mat, cast = true) {
  const w = Math.abs(x1 - x0), d = Math.abs(y1 - y0), h = z1 - z0;
  if (w <= 0.001 || d <= 0.001 || h <= 0.001) return null;
  const geo = new T.BoxGeometry(w, h, d);
  if (mat && mat.map && mat.map.repeat.x !== 1) feetUV(geo, w, h, d);
  const m = mesh(geo, mat, cast);
  m.position.set((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2);
  parent.add(m);
  return m;
}

export function cyl(parent, r, h, x, y, z0, mat, seg = 32, sx = 1, sz = 1) {
  const m = mesh(new T.CylinderGeometry(r, r, h, seg), mat);
  m.scale.set(sx, 1, sz);
  m.position.set(x, z0 + h / 2, y);
  parent.add(m);
  return m;
}

export function shapeFrom(points, flipY) {
  const s = new T.Shape();
  points.forEach((p, i) => (i ? s.lineTo(p[0], flipY ? -p[1] : p[1]) : s.moveTo(p[0], flipY ? -p[1] : p[1])));
  return s;
}

// Face helper: a thin panel on the front face of a rect, positioned by fractions along the face.
export function frontPanel(parent, r, facing, f0, f1, z0, z1, mat, proud = 0.02, depth = 0.03) {
  const [x0, y0, x1, y1] = r;
  if (facing === 'n' || facing === 's') {
    const ax = x0 + (x1 - x0) * f0, bx = x0 + (x1 - x0) * f1;
    const y = facing === 'n' ? y0 - proud : y1 + proud;
    return boxRect(parent, ax, y - depth / 2, bx, y + depth / 2, z0, z1, mat, false);
  }
  const ay = y0 + (y1 - y0) * f0, by = y0 + (y1 - y0) * f1;
  const x = facing === 'w' ? x0 - proud : x1 + proud;
  return boxRect(parent, x - depth / 2, ay, x + depth / 2, by, z0, z1, mat, false);
}

/**
 * A group that faces the way a built-in does. Inside it x runs along the front from the
 * viewer's left to right (0 = center), z is distance out from the front face (negative goes
 * back into the piece) and y is height, so cabinet fronts are drawn once for all directions.
 */
export function faceGroup(parent, r, facing) {
  const [x0, y0, x1, y1] = r, d = FACING[facing];
  const along = d[0] ? y1 - y0 : x1 - x0;
  const deep = d[0] ? x1 - x0 : y1 - y0;
  const g = new T.Group();
  g.position.set((x0 + x1) / 2 + d[0] * deep / 2, 0, (y0 + y1) / 2 + d[1] * deep / 2);
  g.rotation.y = Math.atan2(d[0], d[1]);
  parent.add(g);
  const box = (a, b, z0, z1, d0, d1, mat, cast = false) => {
    if (b - a <= 0.001 || z1 - z0 <= 0.001 || d1 - d0 <= 0.001) return null;
    const geo = new T.BoxGeometry(b - a, z1 - z0, d1 - d0);
    if (mat.map && mat.map.repeat.x !== 1) feetUV(geo, b - a, z1 - z0, d1 - d0);
    const m = mesh(geo, mat, cast);
    m.position.set((a + b) / 2, (z0 + z1) / 2, (d0 + d1) / 2);
    g.add(m);
    return m;
  };
  // Where an absolute plan coordinate along the face lands in the group.
  const local = (v) => d[0] ? (v - (y0 + y1) / 2) * -Math.sin(g.rotation.y) : (v - (x0 + x1) / 2) * Math.cos(g.rotation.y);
  return { g, w: along, d: deep, box, local };
}
