/* The built-ins that come with an apartment: cabinets, appliances, bath fittings, closet
   shelving, and what hangs from the ceiling. builder.js calls buildBuiltin for each fixture in a
   plan and draws the older, simpler types itself when this returns false. */
import * as T from 'three';
import { boxRect, cyl, faceGroup, FACING, mesh, shapeFrom } from './shapes';

const COUNTER = 3.0;
const TOP = 0.1;
const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };

/** A long square bar pull on two posts, as on slab cabinet fronts. Upright unless `flat`. */
function pull(f, M, x, z, len, flat) {
  const h = len / 2;
  if (flat) {
    f.box(x - h, x + h, z - 0.018, z + 0.018, 0.13, 0.165, M.pull);
    [-h + 0.06, h - 0.06].forEach((k) => f.box(x + k - 0.015, x + k + 0.015, z - 0.015, z + 0.015, 0.05, 0.13, M.pull));
  } else {
    f.box(x - 0.018, x + 0.018, z - h, z + h, 0.13, 0.165, M.pull);
    [-h + 0.06, h - 0.06].forEach((k) => f.box(x - 0.015, x + 0.015, z + k - 0.015, z + k + 0.015, 0.05, 0.13, M.pull));
  }
}

/** Slab doors in a row from a to b. Neighbors open away from each other, so their pulls meet. */
function slabDoors(f, M, a, b, z0, z1, bays, mat, pullAt, len) {
  const w = (b - a) / bays, gap = 0.016;
  for (let i = 0; i < bays; i++) {
    const p = a + i * w, q = p + w;
    f.box(p + gap, q - gap, z0 + gap, z1 - gap, 0, 0.06, mat, true);
    const right = bays === 1 ? true : i % 2 === 0;
    pull(f, M, right ? q - 0.16 : p + 0.16, pullAt, len, false);
  }
}

/** A faucet: a post and a spout that arcs over in direction `dir`. */
function faucet(parent, M, x, y, z, dir, scale = 1, sprayer = false) {
  const g = new T.Group();
  const post = mesh(new T.CylinderGeometry(0.045 * scale, 0.06 * scale, 1.0 * scale, 12), M.chrome);
  post.position.y = 0.5 * scale;
  g.add(post);
  const spout = mesh(new T.TorusGeometry(0.28 * scale, 0.036 * scale, 8, 20, Math.PI), M.chrome);
  spout.position.set(0.28 * scale, 1.0 * scale, 0);
  g.add(spout);
  const tip = mesh(new T.CylinderGeometry(0.045 * scale, 0.045 * scale, (sprayer ? 0.45 : 0.16) * scale, 12), M.chrome);
  tip.position.set(0.56 * scale, (sprayer ? 0.78 : 0.93) * scale, 0);
  g.add(tip);
  const lever = mesh(new T.BoxGeometry(0.05 * scale, 0.05 * scale, 0.34 * scale), M.chrome, false);
  lever.position.set(0, 0.3 * scale, 0.2 * scale);
  g.add(lever);
  g.position.set(x, z, y);
  g.rotation.y = -Math.atan2(dir[1], dir[0]);
  parent.add(g);
}

/** The outline of a rounded rectangle centered on the origin. */
function roundRect(w, h, r, Kind = T.Shape) {
  const s = new Kind(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** A flat slab lying at height z with rounded-rectangle holes in it, given as [cx, cy, w, d, r]. */
function slabWithHoles(parent, r, z0, z1, holes, mat) {
  const [x0, y0, x1, y1] = r;
  const s = shapeFrom([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], false);
  holes.forEach(([cx, cy, w, d, rad]) => {
    const p = new T.Path(roundRect(w, d, rad).getPoints(8).map((v) => new T.Vector2(v.x + cx, v.y + cy)));
    s.holes.push(p);
  });
  const m = mesh(new T.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false, curveSegments: 8 }), mat);
  m.rotation.x = Math.PI / 2;
  m.position.y = z1;
  parent.add(m);
  return m;
}

/** The inside of a basin or tub seen through a hole: walls and a floor. */
function basin(parent, cx, cy, w, d, r, zTop, zFloor, mat) {
  const outer = roundRect(w + 0.04, d + 0.04, r + 0.02), inner = roundRect(w - 0.02, d - 0.02, Math.max(r - 0.01, 0.01), T.Path);
  outer.holes.push(new T.Path(inner.getPoints(8)));
  const wall = mesh(new T.ExtrudeGeometry(outer, { depth: zTop - zFloor, bevelEnabled: false, curveSegments: 8 }), mat, false);
  wall.rotation.x = Math.PI / 2;
  wall.position.set(cx, zTop, cy);
  parent.add(wall);
  const floor = mesh(new T.ShapeGeometry(roundRect(w, d, r), 8), mat, false);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, zFloor, cy);
  parent.add(floor);
}

const HANDLERS = {
  /* A run of base cabinets: `units` doors with a drawer over each, or one wide drawer over each
     pair with `wide`, under a granite top. */
  base(f, k) {
    const { M, fx, r } = k;
    const p = faceGroup(fx, r, f.facing);
    const h = f.h || COUNTER, body = h - TOP;
    const hw = p.w / 2;
    p.box(-hw, hw, 0.33, body, -p.d, 0, M.cabinet, true);
    p.box(-hw, hw, 0, 0.33, -p.d, -0.25, M.cabinetGap);
    p.box(-hw, hw, body, h, -p.d, 0.09, M.granite, true);
    let a = -hw, b = hw;
    if (f.front) [a, b] = [p.local(f.front[0]), p.local(f.front[1])].sort((m, n) => m - n);
    const bays = f.units || 1, w = (b - a) / bays;
    if (f.drawers) {
      const dh = (body - 0.35) / f.drawers;
      for (let i = 0; i < f.drawers; i++) {
        p.box(a + 0.012, b - 0.012, 0.35 + i * dh + 0.012, 0.35 + (i + 1) * dh - 0.012, 0, 0.06, M.cabinet, true);
        pull(p, M, (a + b) / 2, 0.35 + (i + 0.62) * dh, Math.min(0.8, (b - a) * 0.5), true);
      }
    } else {
      const row = f.wide ? bays / 2 : bays, dw = (b - a) / row;
      for (let i = 0; i < row; i++) {
        const u = a + i * dw;
        p.box(u + 0.012, u + dw - 0.012, body - 0.55, body - 0.02, 0, 0.06, M.cabinet, true);
        pull(p, M, u + dw / 2, body - 0.28, Math.min(0.85, dw * 0.55), true);
      }
      slabDoors(p, M, a, b, 0.35, body - 0.55, bays, M.cabinet, body - 1.1, 0.75);
    }
    (f.splash || []).forEach((side) => splash(k, r, side, h));
    k.blocker(...r);
  },

  /* A counter you can walk around, with cabinets on the kitchen side and a painted low wall
     on the living side. `sink` is its center: the cabinet under it has two doors and a plain
     front. `dishwasher` is where that stands along the front; what is left is painted wall. */
  peninsula(f, k) {
    const { M, fx, r } = k;
    const p = faceGroup(fx, r, f.facing);
    const hw = p.w / 2, body = COUNTER - TOP;
    // the top overhangs the open end; an end with a splash is against a wall, so it closes up
    const right = { n: 'w', s: 'e', e: 'n', w: 's' }[f.facing], ends = f.splash || [];
    const lo = -hw + (ends.includes(OPPOSITE[right]) ? 0 : 0.1), hi = hw - (ends.includes(right) ? 0 : 0.1);
    const cab = 2.0, back = -p.d + 0.2;
    // the painted half-wall, with its baseboard, wraps the living side and the open end
    p.box(lo, hi, 0, body, back, -cab, M.wall, true);
    p.box(lo - 0.03, hi + 0.03, 0, 0.32, back - 0.03, -cab, M.trim);
    const sink = f.sink ? [p.local(FACING[f.facing][0] ? f.sink[1] : f.sink[0]), f.sink] : null;
    p.box(lo, hi, 0.33, body - (sink ? 0.75 : 0), -cab, 0, M.cabinet, true);
    p.box(lo, hi, 0, 0.33, -cab, -0.25, M.cabinetGap);
    if (sink) {
      // the front rail above the doors, in front of the bowls
      p.box(lo, hi, body - 0.75, body, -0.12, 0, M.cabinet);
      p.box(lo, lo + 0.1, body - 0.75, body, -cab, 0, M.cabinet);
      p.box(hi - 0.1, hi, body - 0.75, body, -cab, 0, M.cabinet);
    }
    // a run of cabinets with a front over the doors that opens nothing
    const doors = (a, b, bays) => {
      p.box(a + 0.012, b - 0.012, body - 0.55, body - 0.02, 0, 0.06, M.cabinet, true);
      slabDoors(p, M, a, b, 0.35, body - 0.55, bays, M.cabinet, body - 1.1, 0.75);
    };
    if (f.dishwasher) {
      const [a, b] = f.dishwasher.map(p.local).sort((m, n) => m - n);
      p.box(a + 0.02, b - 0.02, 0.36, body - 0.42, 0, 0.09, M.stainless, true);
      p.box(a + 0.02, b - 0.02, body - 0.4, body - 0.03, 0, 0.08, M.blackGlass, true);
      p.box(a + 0.3, b - 0.3, body - 0.45, body - 0.38, 0.04, 0.12, M.blackGlass);
      p.box(a + 0.02, b - 0.02, 0.05, 0.34, -0.2, -0.12, M.blackGlass);
      // cabinets run from it to the wall end; toward the open end is painted wall
      const wallRight = ends.includes(right);
      doors(wallRight ? b : lo, wallRight ? hi : a, 2);
      const [u, v] = wallRight ? [lo, a] : [b, hi];
      p.box(u, v, 0, body, -cab - 0.01, 0.06, M.wall, true);
      p.box(u - 0.03, v + 0.03, 0, 0.32, -cab, 0.09, M.trim);
    } else doors(lo, hi, f.units || 4);
    // top, with the double bowl let into it
    if (f.sink) {
      const [sx, sy] = f.sink, across = !FACING[f.facing][0];
      const bowls = [-0.62, 0.62].map((o) => (across ? [sx + o, sy, 1.14, 1.35, 0.12] : [sx, sy + o, 1.35, 1.14, 0.12]));
      const top = slabWithHoles(fx, r, body, COUNTER, bowls, M.granite);
      top.castShadow = true;
      bowls.forEach(([cx, cy, w2, d2, rad]) => {
        basin(fx, cx, cy, w2, d2, rad, body, body - 0.68, M.sink);
        cyl(fx, 0.14, 0.01, cx, cy, body - 0.675, M.chrome, 20);
      });
      const d = FACING[f.facing];
      faucet(fx, M, sx - d[0] * 0.92, sy - d[1] * 0.92, COUNTER, d, 1.05, true);
    } else {
      p.box(-hw, hw, body, COUNTER, -p.d, 0, M.granite, true);
    }
    (f.splash || []).forEach((side) => splash(k, r, side, COUNTER));
    k.blocker(...r);
  },

  /* Wall cabinets with slab doors, hung on the wall behind. */
  uppers(f, k) {
    if (!f.facing) return false;
    const { M, r } = k;
    const p = faceGroup(k.onWall, r, f.facing);
    const [z0, z1] = f.z || [4.5, 8];
    p.box(-p.w / 2, p.w / 2, z0, z1, -p.d, 0, M.upper, true);
    slabDoors(p, M, -p.w / 2, p.w / 2, z0, z1, f.units || 2, M.upper, z0 + 0.62, 0.75);
    // the strip light under them that washes the tile
    if (z0 < 5) p.box(-p.w / 2 + 0.1, p.w / 2 - 0.1, z0 - 0.03, z0 - 0.005, -p.d + 0.12, -p.d + 0.2, M.light);
    return true;
  },

  /* Freestanding range with a control panel along the back. */
  range(f, k) {
    const { M, fx, r } = k;
    const p = faceGroup(fx, r, f.facing);
    const hw = p.w / 2 - 0.02;
    p.box(-hw, hw, 0.1, 2.93, -p.d, -0.12, M.darkSteel, true);
    p.box(-hw, hw, 2.93, 3.02, -p.d, 0.0, M.blackGlass, true);
    p.box(-hw, hw, 0.14, 0.72, -0.12, 0.0, M.stainless, true);
    p.box(-hw, hw, 0.76, 2.72, -0.12, 0.02, M.stainless, true);
    p.box(-hw, hw, 2.75, 2.92, -0.12, 0.0, M.blackGlass);
    p.box(-hw + 0.28, hw - 0.28, 1.15, 2.3, 0.02, 0.03, M.blackGlass);
    p.box(-hw + 0.12, hw - 0.12, 2.5, 2.57, 0.13, 0.19, M.stainless, true);
    [-hw + 0.18, hw - 0.18].forEach((x) => p.box(x - 0.03, x + 0.03, 2.5, 2.57, 0.02, 0.13, M.stainless));
    p.box(-hw, hw, 3.02, 3.42, -p.d, -p.d + 0.22, M.blackGlass, true);
    p.box(-hw, hw, 3.42, 3.92, -p.d, -p.d + 0.26, M.stainless, true);
    p.box(-0.36, 0.36, 3.54, 3.8, -p.d + 0.26, -p.d + 0.265, M.blackGlass);
    [-1, -0.72, 0.72, 1].forEach((q) => {
      const knob = mesh(new T.CylinderGeometry(0.075, 0.085, 0.09, 20), M.darkSteel, false);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(q * (hw - 0.17), 3.67, -p.d + 0.3);
      p.g.add(knob);
    });
    [[-0.5, -0.65, 0.41], [0.5, -0.65, 0.33], [-0.5, -1.55, 0.33], [0.5, -1.55, 0.41]].forEach(([x, z, rad]) => {
      const ring = new T.Mesh(new T.RingGeometry(rad - 0.03, rad, 36), M.darkSteel);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 3.024, z);
      p.g.add(ring);
    });
    k.blocker(...r);
  },

  fridge(f, k) {
    if (f.style !== 'side') return false;
    const { M, fx, r } = k;
    const p = faceGroup(fx, r, f.facing);
    const h = f.h || 5.84, hw = p.w / 2, split = -hw + p.w * 0.44;
    p.box(-hw, hw, 0.12, h - 0.03, -p.d, -0.26, M.darkSteel, true);
    p.box(-hw + 0.05, hw - 0.05, 0, 0.14, -p.d, -0.32, M.blackGlass);
    p.box(-hw + 0.01, split - 0.012, 0.14, h, -0.24, 0, M.stainless, true);
    p.box(split + 0.012, hw - 0.01, 0.14, h, -0.24, 0, M.stainless, true);
    [split - 0.1, split + 0.1].forEach((x) => {
      p.box(x - 0.035, x + 0.035, 1.75, 4.75, 0.14, 0.2, M.stainless, true);
      [1.83, 4.67].forEach((z) => p.box(x - 0.03, x + 0.03, z - 0.05, z + 0.05, 0, 0.14, M.stainless));
    });
    // ice and water in the left door
    const dx = (-hw + split) / 2 - 0.03;
    p.box(dx - 0.36, dx + 0.36, 2.95, 4.05, 0, 0.02, M.blackGlass);
    p.box(dx - 0.24, dx + 0.24, 3.0, 3.62, 0.02, 0.026, M.darkSteel);
    p.box(dx - 0.1, dx + 0.1, 3.42, 3.66, 0.026, 0.07, M.stainless);
    k.blocker(...r);
    return true;
  },

  microwave(f, k) {
    const { M, r } = k;
    const p = faceGroup(k.onWall, r, f.facing);
    const [z0, z1] = f.z || [4.8, 6.2], hw = p.w / 2;
    p.box(-hw, hw, z0, z1, -p.d, 0, M.stainless, true);
    p.box(-hw + 0.1, hw - 0.62, z0 + 0.22, z1 - 0.2, 0, 0.02, M.blackGlass);
    p.box(hw - 0.42, hw - 0.06, z0 + 0.22, z1 - 0.2, 0, 0.02, M.blackGlass);
    p.box(hw - 0.55, hw - 0.49, z0 + 0.2, z1 - 0.18, 0.08, 0.13, M.stainless, true);
    p.box(-hw + 0.04, hw - 0.04, z0 + 0.02, z0 + 0.08, 0, 0.005, M.darkSteel);
  },

  /* Glass mosaic on a wall. */
  tiles(f, k) {
    const [z0, z1] = f.z || [3, 4.5];
    boxRect(k.onWall, ...k.r, z0, z1, f.tone === 'deep' ? k.M.glassTileDeep : k.M.glassTile, false);
  },

  /* A drywall ledge across a niche. */
  ledge(f, k) {
    const [z0, z1] = f.z || [6.1, 6.5];
    boxRect(k.onWall, ...k.r, z0, z1, k.M.wall);
  },

  /* Wall plates: an outlet, a light switch, a thermostat or a smoke alarm. x, y is on the wall. */
  plate(f, k) {
    const { M } = k, d = FACING[f.facing];
    const flat = 0.02, p = faceGroup(f.z[0] < k.cutH - 0.3 ? k.fx : k.hungOn(f.x, f.y), [f.x - (d[0] ? flat : 0.12), f.y - (d[1] ? flat : 0.12), f.x + (d[0] ? flat : 0.12), f.y + (d[1] ? flat : 0.12)], f.facing);
    const z = f.z[0];
    if (f.style === 'alarm') {
      const disc = mesh(new T.CylinderGeometry(0.2, 0.22, 0.12, 24), M.trim, false);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(0, z, 0.04);
      p.g.add(disc);
    } else if (f.style === 'thermostat') {
      p.box(-0.2, 0.2, z - 0.15, z + 0.15, -0.02, 0.07, M.trim);
      p.box(-0.12, 0.06, z - 0.03, z + 0.08, 0.07, 0.072, M.cabinetGap);
    } else {
      p.box(-0.12, 0.12, z - 0.19, z + 0.19, -0.02, 0.015, M.trim);
      if (f.style === 'switch') p.box(-0.055, 0.055, z - 0.11, z + 0.11, 0.015, 0.024, M.cabinet);
      else [-0.09, 0.09].forEach((o) => p.box(-0.06, 0.06, z + o - 0.055, z + o + 0.055, 0.015, 0.018, M.cabinetGap));
    }
  },

  /* Louvered air grilles: a small one over a door, or a tall access panel with a return below. */
  grille(f, k) {
    const { M, r } = k;
    const p = faceGroup(k.onWall, r, f.facing);
    const [z0, z1] = f.z, hw = p.w / 2;
    const louvers = (a, b, lo, hi) => {
      p.box(a, b, lo, hi, 0, 0.012, M.cabinetGap);
      const n = Math.max(3, Math.round((hi - lo) / 0.085));
      for (let i = 0; i < n; i++) {
        const z = lo + ((i + 0.5) * (hi - lo)) / n;
        p.box(a, b, z - 0.018, z + 0.018, 0.012, 0.045, M.trim);
      }
    };
    p.box(-hw, hw, z0, z1, -p.d, 0, M.trim);
    if (z1 - z0 > 2) {
      p.box(-hw + 0.12, hw - 0.12, z0 + 1.5, z1 - 0.12, 0, 0.03, M.trim, true);
      louvers(-hw + 0.3, hw - 0.3, z0 + 0.15, z0 + 1.3);
    } else louvers(-hw + 0.08, hw - 0.08, z0 + 0.07, z1 - 0.07);
  },

  /* Bath vanity against wall `wall`: three drawers beside two doors, an undermount basin, a
     framed mirror and a three-lamp bar. */
  vanity(f, k) {
    const { M, fx, r } = k;
    const facing = OPPOSITE[f.wall], d = FACING[facing];
    const p = faceGroup(fx, r, facing);
    const h = 2.85, body = h - TOP, hw = p.w / 2;
    const mid = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
    p.box(-hw + 0.02, hw - 0.02, 0.3, body - 0.55, -p.d, 0, M.cabinet, true);
    p.box(-hw + 0.02, hw - 0.02, body - 0.55, body, -0.12, 0, M.cabinet);
    p.box(-hw + 0.02, -hw + 0.12, body - 0.55, body, -p.d, 0, M.cabinet);
    p.box(hw - 0.12, hw - 0.02, body - 0.55, body, -p.d, 0, M.cabinet);
    p.box(-hw + 0.02, hw - 0.02, 0, 0.3, -p.d, -0.25, M.cabinetGap);
    const cut = p.w > 3 ? hw - Math.min(1.4, p.w * 0.34) : hw - 0.02;
    slabDoors(p, M, -hw + 0.02, cut, 0.32, body - 0.02, 2, M.cabinet, body - 0.75, 0.7);
    if (p.w > 3) {
      const dh = (body - 0.34) / 3;
      for (let i = 0; i < 3; i++) {
        p.box(cut + 0.012, hw - 0.03, 0.32 + i * dh + 0.012, 0.32 + (i + 1) * dh - 0.012, 0, 0.06, M.cabinet, true);
        pull(p, M, (cut + hw) / 2, 0.32 + (i + 0.6) * dh, 0.7, true);
      }
    }
    const sx = mid[0] + d[0] * 0.08, sy = mid[1] + d[1] * 0.08;
    const bw = d[0] ? [1.05, 1.45] : [1.45, 1.05];
    const top = [r[0] - (d[0] < 0 ? 0.08 : 0), r[1] - (d[1] < 0 ? 0.08 : 0), r[2] + (d[0] > 0 ? 0.08 : 0), r[3] + (d[1] > 0 ? 0.08 : 0)];
    slabWithHoles(fx, top, body, h, [[sx, sy, bw[0], bw[1], 0.5]], M.granite);
    basin(fx, sx, sy, bw[0], bw[1], 0.5, body, body - 0.45, M.porcelain);
    cyl(fx, 0.08, 0.01, sx, sy, body - 0.445, M.chrome, 16);
    faucet(fx, M, mid[0] - d[0] * (p.d / 2 - 0.3), mid[1] - d[1] * (p.d / 2 - 0.3), h, d, 0.5);
    splash(k, r, f.wall, h);
    (f.splash || []).forEach((side) => splash(k, r, side, h));
    // mirror and lights go with the wall
    const w = faceGroup(k.onWall, r, facing);
    const back = -w.d, mw = Math.min(hw - 0.3, 1.9);
    w.box(-mw, mw, 3.55, 6.6, back, back + 0.06, M.frameDark, true);
    w.box(-mw + 0.13, mw - 0.13, 3.68, 6.47, back + 0.06, back + 0.065, M.mirror);
    w.box(-1.0, 1.0, 6.98, 7.12, back, back + 0.12, M.chrome);
    [-0.75, 0, 0.75].forEach((x) => {
      const shade = mesh(new T.CylinderGeometry(0.17, 0.13, 0.42, 20), M.light, false, false);
      shade.position.set(x, 6.9, back + 0.32);
      w.g.add(shade);
      w.box(x - 0.025, x + 0.025, 7.0, 7.05, back + 0.12, back + 0.32, M.chrome);
    });
    k.blocker(...r);
  },

  /* A tub in a tiled alcove, open along side `open`, with the shower on side `faucet`. */
  tub(f, k) {
    if (!f.open) return false;
    const { M, fx, r } = k;
    const [x0, y0, x1, y1] = r, h = 1.45;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const iw = x1 - x0 - 0.6, id = y1 - y0 - 0.6, rad = Math.min(iw, id) * 0.32;
    slabWithHoles(fx, r, h - 0.12, h, [[cx, cy, iw, id, rad]], M.porcelain);
    basin(fx, cx, cy, iw, id, rad, h - 0.02, 0.35, M.porcelain);
    const apron = { e: [x1 - 0.12, y0, x1 - 0.03, y1], w: [x0 + 0.03, y0, x0 + 0.12, y1], s: [x0, y1 - 0.12, x1, y1 - 0.03], n: [x0, y0 + 0.03, x1, y0 + 0.12] }[f.open];
    boxRect(fx, ...apron, 0, h - 0.1, M.porcelain);
    // tile on the three closed sides
    const thin = 0.04, sides = {
      e: [x1 - thin, y0, x1, y1], w: [x0, y0, x0 + thin, y1], s: [x0, y1 - thin, x1, y1], n: [x0, y0, x1, y0 + thin]
    };
    Object.keys(sides).filter((s) => s !== f.open).forEach((s) => {
      const q = sides[s];
      boxRect(k.hungOn((q[0] + q[2]) / 2, (q[1] + q[3]) / 2), ...q, h - 0.02, f.h || 7, M.wallTile, false);
    });
    const [sx, sy, s2x, s2y] = sides[f.faucet];
    const inward = OPPOSITE[f.faucet];
    const p = faceGroup(fx, [sx, sy, s2x, s2y], inward);
    const spout = mesh(new T.CylinderGeometry(0.07, 0.07, 0.42, 14), M.chrome, false);
    spout.rotation.x = Math.PI / 2; spout.position.set(0, 2.0, 0.21);
    p.g.add(spout);
    const plate = mesh(new T.CylinderGeometry(0.27, 0.27, 0.05, 28), M.chrome, false);
    plate.rotation.x = Math.PI / 2; plate.position.set(0, 3.1, 0.03);
    p.g.add(plate);
    p.box(-0.03, 0.03, 2.85, 3.13, 0.05, 0.14, M.chrome);
    const s = faceGroup(k.hungOn((sx + s2x) / 2, (sy + s2y) / 2), [sx, sy, s2x, s2y], inward);
    const arm = mesh(new T.CylinderGeometry(0.035, 0.035, 0.55, 10), M.chrome, false);
    arm.rotation.x = Math.PI / 2 + 0.5; arm.position.set(0, 6.4, 0.24);
    s.g.add(arm);
    const head = mesh(new T.CylinderGeometry(0.09, 0.2, 0.18, 20), M.chrome, false);
    head.rotation.x = -0.5; head.position.set(0, 6.2, 0.52);
    s.g.add(head);
    k.blocker(...r);
    return true;
  },

  /* White wire closet shelves at the heights in `z`, with a hanging rod along the front. */
  wires(f, k) {
    const { M, fx, r } = k;
    const [x0, y0, x1, y1] = r, alongY = y1 - y0 > x1 - x0;
    f.z.forEach((z) => {
      const on = z > k.cutH ? k.onWall : fx;
      const n = Math.max(3, Math.round((alongY ? x1 - x0 : y1 - y0) / 0.11));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        if (alongY) boxRect(on, x0 + (x1 - x0) * t - 0.01, y0, x0 + (x1 - x0) * t + 0.01, y1, z, z + 0.02, M.wire, false);
        else boxRect(on, x0, y0 + (y1 - y0) * t - 0.01, x1, y0 + (y1 - y0) * t + 0.01, z, z + 0.02, M.wire, false);
      }
      const len = alongY ? y1 - y0 : x1 - x0, ribs = Math.max(2, Math.round(len / 0.9));
      for (let i = 0; i <= ribs; i++) {
        const s = (alongY ? y0 : x0) + (len * i) / ribs;
        if (alongY) boxRect(on, x0, s - 0.01, x1, s + 0.01, z - 0.02, z, M.wire, false);
        else boxRect(on, s - 0.01, y0, s + 0.01, y1, z - 0.02, z, M.wire, false);
      }
      if (f.rod) {
        const a = f.rod === 'n' ? [x0, y0, x1, y0 + 0.03] : f.rod === 's' ? [x0, y1 - 0.03, x1, y1] : f.rod === 'w' ? [x0, y0, x0 + 0.03, y1] : [x1 - 0.03, y0, x1, y1];
        boxRect(on, ...a, z - 0.14, z + 0.02, M.wire, false);
        boxRect(on, ...a, z - 0.24, z - 0.21, M.wire, false);
      }
    });
  },

  washer: topLoader,
  dryer: topLoader,

  airhandler(f, k) {
    const h = f.h || 6.3;
    boxRect(k.fx, ...k.r, 1.6, Math.min(k.cutH, h), k.M.appliance);
    boxRect(k.onWall, ...k.r, k.cutH, h, k.M.appliance);
    boxRect(k.fx, k.r[0] + 0.05, k.r[1] + 0.05, k.r[2] - 0.05, k.r[3] - 0.05, 0, 1.6, k.M.cabinetGap);
    k.blocker(...k.r);
  },

  /* ---------- on the ceiling: shown only while walking, like the ceiling itself ---------- */
  fan(f, k) {
    const { M, ceiling } = k, z = k.ceilingZ;
    cyl(ceiling, 0.24, 0.16, f.x, f.y, z - 0.16, M.steel, 28);
    cyl(ceiling, 0.045, 0.5, f.x, f.y, z - 0.62, M.steel, 12);
    cyl(ceiling, 0.4, 0.34, f.x, f.y, z - 0.94, M.steel, 36);
    cyl(ceiling, 0.44, 0.05, f.x, f.y, z - 0.98, M.trim, 36);
    for (let i = 0; i < 5; i++) {
      const arm = new T.Group();
      arm.position.set(f.x, z - 0.8, f.y);
      arm.rotation.y = (i / 5) * Math.PI * 2 + 0.3;
      const blade = mesh(new T.BoxGeometry(1.75, 0.03, 0.46), M.fanBlade, false);
      blade.position.x = 1.4;
      blade.rotation.x = 0.2;
      const iron = mesh(new T.BoxGeometry(0.4, 0.03, 0.12), M.steel, false);
      iron.position.x = 0.5;
      arm.add(blade, iron);
      ceiling.add(arm);
    }
    const bowl = mesh(new T.SphereGeometry(0.42, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.light, false, false);
    bowl.scale.y = 0.75;
    bowl.position.set(f.x, z - 0.99, f.y);
    ceiling.add(bowl);
    [-0.3, 0.3].forEach((o) => boxRect(ceiling, f.x + o - 0.006, f.y - 0.006, f.x + o + 0.006, f.y + 0.006, z - 2.0, z - 1.0, M.chrome, false));
    k.light(f.x, f.y, z - 1.5);
  },

  tracklight(f, k) {
    const { M, ceiling } = k, z = k.ceilingZ, half = (f.len || 2) / 2, n = f.lamps || 3;
    cyl(ceiling, 0.2, 0.07, f.x, f.y, z - 0.07, M.steel, 24);
    const bar = f.along === 'y' ? [f.x - 0.03, f.y - half, f.x + 0.03, f.y + half] : [f.x - half, f.y - 0.03, f.x + half, f.y + 0.03];
    boxRect(ceiling, ...bar, z - 0.26, z - 0.2, M.steel, false);
    boxRect(ceiling, f.x - 0.03, f.y - 0.03, f.x + 0.03, f.y + 0.03, z - 0.2, z - 0.06, M.steel, false);
    for (let i = 0; i < n; i++) {
      const s = -half + 0.12 + (i * (2 * half - 0.24)) / Math.max(1, n - 1);
      const g = new T.Group();
      g.position.set(f.x + (f.along === 'y' ? 0 : s), z - 0.28, f.y + (f.along === 'y' ? s : 0));
      const can = mesh(new T.CylinderGeometry(0.09, 0.14, 0.36, 18), M.steel, false);
      can.position.y = -0.2;
      const lamp = new T.Mesh(new T.CircleGeometry(0.12, 18), M.light);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.y = -0.383;
      const tilt = (i % 2 ? 1 : -1) * 0.35;
      if (f.along === 'y') g.rotation.z = tilt; else g.rotation.x = tilt;
      g.add(can, lamp);
      ceiling.add(g);
    }
    k.light(f.x, f.y, z - 0.9);
  },

  drumlight(f, k) {
    const { M, ceiling } = k, z = k.ceilingZ;
    cyl(ceiling, 0.2, 0.08, f.x, f.y, z - 0.08, M.steel, 24);
    cyl(ceiling, 0.04, 0.2, f.x, f.y, z - 0.25, M.steel, 10);
    cyl(ceiling, 0.58, 0.34, f.x, f.y, z - 0.58, M.light, 40).castShadow = false;
    [z - 0.6, z - 0.25].forEach((h) => cyl(ceiling, 0.595, 0.03, f.x, f.y, h, M.steel, 40));
    k.light(f.x, f.y, z - 1.0);
  },

  flushlight(f, k) {
    const { M, ceiling } = k, z = k.ceilingZ, rad = f.r || 0.48;
    cyl(ceiling, rad + 0.05, 0.05, f.x, f.y, z - 0.05, M.trim, 36);
    const dome = mesh(new T.SphereGeometry(rad, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.light, false, false);
    dome.scale.y = 0.45;
    dome.position.set(f.x, z - 0.05, f.y);
    ceiling.add(dome);
    if (rad > 0.3) k.light(f.x, f.y, z - 0.8);
  }
};

/** The 4-inch strip of counter stone standing against a wall. */
function splash(k, r, side, h) {
  const [x0, y0, x1, y1] = r, t = 0.06;
  const s = { e: [x1 - t, y0, x1, y1], w: [x0, y0, x0 + t, y1], n: [x0, y0, x1, y0 + t], s: [x0, y1 - t, x1, y1] }[side];
  boxRect(k.fx, ...s, h, h + 0.33, k.M.granite);
}

/** A washer or dryer with its controls on a console along the back. */
function topLoader(f, k) {
  if (f.style !== 'top') return false;
  const { M, fx, r } = k;
  const p = faceGroup(fx, r, f.facing), hw = p.w / 2 - 0.03;
  p.box(-hw, hw, 0.06, 3.0, -p.d, 0, M.appliance, true);
  p.box(-hw, hw, 0, 0.06, -p.d + 0.1, -0.1, M.cabinetGap);
  p.box(-hw, hw, 3.0, 3.55, -p.d, -p.d + 0.32, M.appliance, true);
  p.box(-hw + 0.12, hw - 0.12, 3.12, 3.42, -p.d + 0.32, -p.d + 0.325, M.cabinetGap);
  [-0.6, 0.15, 0.7].forEach((x) => {
    const knob = mesh(new T.CylinderGeometry(0.09, 0.1, 0.09, 20), M.chrome, false);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(x * hw, 3.27, -p.d + 0.36);
    p.g.add(knob);
  });
  if (f.type === 'washer') p.box(-hw + 0.25, hw - 0.25, 3.0, 3.03, -p.d + 0.5, -0.15, M.appliance);
  else {
    p.box(-hw + 0.3, hw - 0.3, 0.7, 2.5, 0, 0.035, M.appliance, true);
    p.box(hw - 0.55, hw - 0.38, 1.45, 1.75, 0.035, 0.045, M.cabinetGap);
  }
  k.blocker(...r);
  return true;
}

/**
 * Builds one fixture. `k` carries what it needs from the builder: M (materials), fx (the group
 * for things that stand on the floor), ceiling, hungOn(x, y) (the group of the nearest wall),
 * blocker(x0, y0, x1, y1), cutH, ceilingAt(x, y) and light(x, y, z).
 * Returns false for types, or older forms of a type, that the builder draws itself.
 */
export function buildBuiltin(f, k) {
  const make = HANDLERS[f.type];
  if (!make) return false;
  const r = [f.x, f.y, f.x + (f.w || 0), f.y + (f.d || 0)];
  const mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2;
  const ctx = { ...k, r, onWall: k.hungOn(mx, my), ceilingZ: k.ceilingAt(mx, my) };
  return make(f, ctx) !== false;
}
