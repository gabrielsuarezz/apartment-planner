/* Builds a Three.js group from a floor plan description (see floorplans/*.js).
   Plan feet map to world units 1:1: plan x -> world x, plan y -> world z, height -> world y. */
import * as T from 'three';
import { closestOnSegment, insidePolygon } from '../model/geometry';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ceilingAt, openingSpan, resolveSite } from '../model/plan';
import { buildBuiltin } from './builtins';
import { mergeStatic } from './merge';
import { boxRect, cyl, FACING, frontPanel, mesh, shapeFrom } from './shapes';

  const OPEN_ANGLE = (82 * Math.PI) / 180;
  const FOLD_ANGLE = (76 * Math.PI) / 180;

  /* A six-panel door leaf (three panels on the narrow leaf of a folding door), centered on its
     width, standing on the floor and cut off at height `cut`. */
  function doorLeaf(w, h, cut, M) {
    const parts = [];
    const add = (a, b, z0, z1, t) => {
      const top = Math.min(z1, cut);
      if (b - a <= 0.001 || top - z0 <= 0.001) return;
      const g = new T.BoxGeometry(b - a, top - z0, t);
      g.translate((a + b) / 2, (z0 + top) / 2, 0);
      // the recessed core is a shade darker, as the shadowed grooves of a molded door are
      g.setAttribute('color', new T.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(t < 0.1 ? 0.9 : 1), 3));
      parts.push(g);
    };
    const hw = w / 2, stile = Math.min(0.36, w * 0.17), cols = w > 1.7 ? 2 : 1, muntin = 0.3;
    const rails = [[0, 0.7], [2.62, 3.25], [h - 1.72, h - 1.36], [h - 0.38, h]];
    add(-hw, hw, 0, h, 0.07);
    add(-hw, -hw + stile, 0, h, 0.13);
    add(hw - stile, hw, 0, h, 0.13);
    if (cols === 2) add(-muntin / 2, muntin / 2, 0, h, 0.128);
    rails.forEach(([a, b]) => add(-hw + stile, hw - stile, a, b, 0.126));
    const spans = cols === 2 ? [[-hw + stile, -muntin / 2], [muntin / 2, hw - stile]] : [[-hw + stile, hw - stile]];
    for (let i = 0; i < 3; i++) spans.forEach(([a, b]) => add(a + 0.12, b - 0.12, rails[i][1] + 0.12, rails[i + 1][0] - 0.12, 0.108));
    if (cut < h) {
      // cut low with the wall: the top is one flat face in the color of the wall tops
      const g = new T.BoxGeometry(w, 0.02, 0.132);
      g.translate(0, cut + 0.005, 0);
      const c = M.cap.color, d = M.door.color, n = g.attributes.position.count;
      g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 0 ? c.r / d.r : i % 3 === 1 ? c.g / d.g : c.b / d.b)), 3));
      parts.push(g);
    }
    const geo = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    return geo;
  }

  export function buildApartment(plan, M, opts = {}) {
    const fullH = plan.ceiling;
    const cutH = Math.min(opts.cutHeight || 4, fullH);
    const DH = plan.doorHeight || 6.67;
    const root = new T.Group();
    const colliders = [];
    const doors = [];
    const clickables = [];
    const ceiling = new T.Group();
    const capMats = (side) => [side, side, M.cap, side, side, side];
    // Every wall is built twice, at full height and cut low, so the view can show either (or a
    // mix) without rebuilding. H, target and first describe the pass in progress: the height
    // limit, the group being filled, and whether colliders and doors still need creating.
    let H = fullH, target = root, first = true;
    const walls = [];
    const doorByKey = {};

    /* ---------- walls ---------- */
    plan.walls.forEach((w, wi) => {
      const ax = w.a[0], ay = w.a[1];
      const dx = w.b[0] - ax, dy = w.b[1] - ay;
      const len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      const nx = -uy, ny = ux;
      const t = w.t;
      const rotY = -Math.atan2(uy, ux);
      const wallMat = capMats(w.ext ? M.wall : M.wall);
      const at = (s, off = 0) => [ax + ux * s + nx * off, ay + uy * s + ny * off];

      function piece(s0, s1, z0, z1, thick, mat, off = 0, cast = true) {
        // Trim and window frames cut through at the wall's height finish a hair below it, with a
        // top in the same color. Level with it, the two would flicker through each other.
        if (z1 > H && H < fullH && (mat === M.trim || mat === M.frame)) {
          z1 = H - 0.015;
          mat = capMats(mat);
        }
        z1 = Math.min(z1, H);
        if (s1 - s0 <= 0.001 || z1 - z0 <= 0.001) return null;
        const g = new T.BoxGeometry(s1 - s0, z1 - z0, thick);
        const m = mesh(g, mat, cast);
        const c = at((s0 + s1) / 2, off);
        m.position.set(c[0], (z0 + z1) / 2, c[1]);
        m.rotation.y = rotY;
        target.add(m);
        return m;
      }

      function solid(s0, s1) {
        if (s1 - s0 <= 0.01) return;
        piece(s0, s1, 0, fullH, t, wallMat);
        if (!w.balcony) piece(s0, s1, 0, 0.32, t + 0.06, M.trim, 0, false);
        if (!first) return;
        const p0 = at(Math.max(s0, 0)), p1 = at(Math.min(s1, len));
        colliders.push({ kind: 'seg', ax: p0[0], ay: p0[1], bx: p1[0], by: p1[1], r: t / 2 });
      }

      function casing(s0, s1, head) {
        const k = 0.22;
        piece(s0 - k, s0, 0.001, head + k, t + 0.1, M.trim, 0, false);
        piece(s1, s1 + k, 0.001, head + k, t + 0.1, M.trim, 0, false);
        piece(s0 - k, s1 + k, head, head + k, t + 0.1, M.trim, 0, false);
      }

      const ops = (w.openings || []).map((o) => {
        const [s0, s1] = openingSpan(w, o);
        return Object.assign({}, o, { s0, s1 });
      }).sort((p, q) => p.s0 - q.s0);

      // The outward side of an exterior wall is the one that is not over the floor. A wall with
      // indoors on both sides, or on neither (a balcony screen), has no outward side.
      const mid = at(len / 2);
      const indoors = (side) => {
        const p = at(len / 2, side * (t / 2 + 0.6));
        return insidePolygon(plan.outline, p[0], p[1]);
      };
      const front = indoors(1), back = indoors(-1);
      // which way along the wall's normal the room is, for blinds: +1, -1, or 0 for an inside wall
      const inward = front === back ? 0 : front ? 1 : -1;

      // Walls run half a thickness past their ends so square corners close up. Where two meet at
      // an angle, the end stops where their outer faces cross, or a corner would stick out.
      const past = (p, other) => {
        for (const v of plan.walls) {
          if (v === w) continue;
          for (const [q, r] of [[v.a, v.b], [v.b, v.a]]) {
            if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.05) continue;
            const vl = Math.hypot(r[0] - q[0], r[1] - q[1]);
            const cos = ((p[0] - other[0]) * (r[0] - q[0]) + (p[1] - other[1]) * (r[1] - q[1])) / (len * vl);
            if (cos > 0.3 && cos < 0.95) return (v.t / 2 - (t / 2) * cos) / Math.sqrt(1 - cos * cos);
          }
        }
        return t / 2;
      };
      const before = past(w.a, w.b), after = past(w.b, w.a);

      const run = () => {
      let cur = -before;
      ops.forEach((o, oi) => {
        solid(cur, o.s0);
        cur = o.s1;
        const key = `${plan.id}:${wi}:${oi}`;

        if (o.type === 'arch') {
          // a plain drywall opening with rounded top corners; with a sill it is a pass-through
          const top = o.head || DH, sill = o.sill || 0;
          piece(o.s0, o.s1, top, fullH, t, wallMat);
          if (sill) {
            piece(o.s0, o.s1, 0, sill, t, wallMat);
            piece(o.s0, o.s1, 0, 0.32, t + 0.06, M.trim, 0, false);
            piece(o.s0 - 0.08, o.s1 + 0.08, sill - 0.1, sill + 0.02, t + 0.16, M.trim, 0, false);
          }
          const rad = Math.min(o.radius || 0, (o.s1 - o.s0) / 2);
          if (rad && H >= top) {
            [[o.s0, 1], [o.s1, -1]].forEach(([s, dir]) => {
              const pts = [[0, 0], [0, -rad]];
              for (let i = 0; i <= 10; i++) {
                const a = (i / 10) * (Math.PI / 2);
                pts.push([rad - Math.cos(a) * rad, -rad + Math.sin(a) * rad]);
              }
              const shape = new T.Shape(pts.map((q) => new T.Vector2(q[0] * dir, q[1])));
              const g = new T.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
              g.translate(0, 0, -t / 2);
              const m = mesh(g, M.wall);
              const c = at(s);
              m.position.set(c[0], top, c[1]);
              m.rotation.y = rotY;
              target.add(m);
            });
          }
          if (first && sill) {
            const p0 = at(o.s0), p1 = at(o.s1);
            colliders.push({ kind: 'seg', ax: p0[0], ay: p0[1], bx: p1[0], by: p1[1], r: t / 2 });
          }
          return;
        }

        if (o.type === 'window') {
          piece(o.s0, o.s1, 0, o.sill, t, wallMat);
          piece(o.s0, o.s1, 0, 0.32, t + 0.06, M.trim, 0, false);
          piece(o.s0, o.s1, o.head, fullH, t, wallMat);
          piece(o.s0, o.s1, Math.min(o.sill + 0.07, H), Math.min(o.head - 0.04, H), 0.04, M.glass, 0, false);
          piece(o.s0 - 0.18, o.s1 + 0.18, o.sill - 0.08, o.sill + 0.06, t + 0.28, M.trim, 0, false);
          const mid = (o.s0 + o.s1) / 2;
          [[o.s0, o.s0 + 0.12], [o.s1 - 0.12, o.s1], [mid - 0.05, mid + 0.05]].forEach(([a, b]) =>
            piece(a, b, o.sill + 0.06, o.head, 0.16, M.frame, 0, false));
          piece(o.s0, o.s1, o.head - 0.12, o.head, 0.16, M.frame, 0, false);
          piece(o.s0, o.s1, (o.sill + o.head) / 2 - 0.04, (o.sill + o.head) / 2 + 0.04, 0.16, M.frame, 0, false);
          if (o.grid) {
            for (let c = 1; c < 6; c++) {
              if (c === 3) continue;
              const x = o.s0 + ((o.s1 - o.s0) * c) / 6;
              piece(x - 0.03, x + 0.03, o.sill + 0.06, o.head, 0.08, M.frame, 0, false);
            }
            [0.25, 0.75].forEach((k) => {
              const z = o.sill + (o.head - o.sill) * k;
              piece(o.s0, o.s1, z - 0.03, z + 0.03, 0.08, M.frame, 0, false);
            });
          }
          if (o.blinds && inward) {
            // horizontal blinds, drawn up
            const off = inward * (t / 2 - 0.16);
            piece(o.s0 + 0.03, o.s1 - 0.03, o.head - 0.16, o.head - 0.01, 0.2, M.trim, off, false);
            for (let i = 0; i < 7; i++) piece(o.s0 + 0.06, o.s1 - 0.06, o.head - 0.22 - i * 0.05, o.head - 0.19 - i * 0.05, 0.17, M.blind, off, false);
          }
          if (first) {
            const p0 = at(o.s0), p1 = at(o.s1);
            colliders.push({ kind: 'seg', ax: p0[0], ay: p0[1], bx: p1[0], by: p1[1], r: t / 2 });
          }
          return;
        }

        const head = o.head || DH;
        piece(o.s0, o.s1, head, fullH, t, wallMat);

        if (o.type === 'slider') {
          const mid = (o.s0 + o.s1) / 2;
          const fixed = new T.Group();
          const moving = new T.Group();
          function panel(group, s0, s1, off) {
            const g = new T.Group();
            const pl = s1 - s0;
            const add = (a, b, z0, z1, th, mat) => {
              if (z1 > H && H < fullH) { z1 = H - 0.015; if (mat === M.frame) mat = capMats(mat); }
              const m = mesh(new T.BoxGeometry(b - a, Math.min(z1, H) - z0, th), mat, mat !== M.glass);
              m.position.set((a + b) / 2 - pl / 2, (z0 + Math.min(z1, H)) / 2, 0);
              if (Math.min(z1, H) - z0 > 0.001) g.add(m);
            };
            add(0, pl, 0.1, head - 0.1, 0.03, M.glass);
            add(0, 0.16, 0, head, 0.12, M.frame);
            add(pl - 0.16, pl, 0, head, 0.12, M.frame);
            add(0, pl, 0, 0.22, 0.12, M.frame);
            add(0, pl, head - 0.16, head, 0.12, M.frame);
            const c = at((s0 + s1) / 2, off);
            g.position.set(c[0], 0, c[1]);
            g.rotation.y = rotY;
            group.add(g);
            return g;
          }
          panel(fixed, o.s0, mid + 0.08, 0.07);
          const mp = panel(moving, mid - 0.08, o.s1, -0.07);
          target.add(fixed, moving);
          piece(o.s0, o.s1, 0, 0.06, t, M.darkSteel, 0, false);
          casing(o.s0, o.s1, head);
          if (o.blinds && inward) {
            // vertical blinds, drawn open and gathered at the end of the fixed panel
            const off = inward * (t / 2 + 0.24);
            piece(o.s0 - 0.35, o.s1 + 0.35, head + 0.02, head + 0.24, 0.3, M.trim, off, false);
            if (H >= head) {
              for (let i = 0; i < 15; i++) {
                const m = piece(o.s0 - 0.3 + i * 0.085, o.s0 - 0.285 + i * 0.085, 0.08, head + 0.04, 0.29, M.blind, off);
                if (m) m.rotation.y = rotY + 0.12 + (i % 3) * 0.05;
              }
            }
          }
          const closed = mp.position.clone();
          const shift = at(-(o.s1 - mid - 0.1), 0);
          const open = new T.Vector3(closed.x + (shift[0] - ax), 0, closed.z + (shift[1] - ay));
          if (first) {
            const pa = at(o.s0), pm = at(mid), pb = at(o.s1);
            colliders.push({ kind: 'seg', ax: pa[0], ay: pa[1], bx: pm[0], by: pm[1], r: 0.1 });
            const panels = [];
            const made = {
              key, kind: 'slider', label: o.label || 'Sliding door', open: false, t: 0, panels,
              collider: { kind: 'seg', ax: pm[0], ay: pm[1], bx: pb[0], by: pb[1], r: 0.1 },
              apply(v) { panels.forEach((p) => p.mp.position.lerpVectors(p.closed, p.open, v)); }
            };
            doorByKey[key] = made;
            doors.push(made);
          }
          const door = doorByKey[key];
          door.panels.push({ mp, closed, open });
          mp.traverse((m) => { if (m.isMesh) { m.userData.door = door; clickables.push(m); } });
          return;
        }

        if (o.type === 'door') {
          casing(o.s0, o.s1, head);
          const width = o.s1 - o.s0;
          const leaves = o.double
            ? [{ hs: o.s0, dir: 1, lw: width / 2 }, { hs: o.s1, dir: -1, lw: width / 2 }]
            : [{ hs: o.hinge === 'b' ? o.s1 : o.s0, dir: o.hinge === 'b' ? -1 : 1, lw: width }];
          const sw = o.swing || 1;
          const pivots = [];
          leaves.forEach((lf) => {
            // hung on the face of the wall it opens toward, just clear of the jamb
            const hp = at(lf.hs + lf.dir * 0.075, sw * (t / 2 - 0.05));
            const lw = lf.lw - (o.double ? 0.09 : 0.15);
            const ldx = ux * lf.dir, ldy = uy * lf.dir;
            const th0 = -Math.atan2(ldy, ldx);
            const angle = o.bifold ? FOLD_ANGLE : OPEN_ANGLE;
            let th1 = th0 + angle;
            if (Math.cos(th1) * nx * sw + -Math.sin(th1) * ny * sw < 0) th1 = th0 - angle;
            const pivot = new T.Group();
            pivot.position.set(hp[0], 0, hp[1]);
            const lh = Math.min(head - 0.03, H < fullH ? H - 0.03 : H);
            const parts = [];
            const hang = (parent, lw, handle) => {
              const leaf = mesh(doorLeaf(lw - (o.bifold ? 0.02 : 0), head - 0.03, lh, M), M.door);
              leaf.position.set(lw / 2, 0, 0);
              parent.add(leaf);
              parts.push(leaf);
              if (!handle || lh < 3.1) return;
              const hardware = new T.Group();
              [-1, 1].forEach((side) => {
                if (o.bifold) {
                  const k = mesh(new T.SphereGeometry(0.06, 12, 8), M.steel, false, false);
                  k.position.set(lw - 0.2, 3.0, side * 0.1);
                  hardware.add(k);
                  return;
                }
                const rose = mesh(new T.CylinderGeometry(0.1, 0.1, 0.03, 20), M.steel, false, false);
                rose.rotation.x = Math.PI / 2;
                rose.position.set(lw - 0.23, 3.0, side * 0.08);
                const neck = mesh(new T.BoxGeometry(0.05, 0.05, 0.12), M.steel, false, false);
                neck.position.set(lw - 0.23, 3.0, side * 0.13);
                const lever = mesh(new T.BoxGeometry(0.42, 0.065, 0.045), M.steel, false, false);
                lever.position.set(lw - 0.41, 3.0, side * 0.19);
                hardware.add(rose, neck, lever);
              });
              mergeStatic(hardware);
              parent.add(hardware);
            };
            let fold = null;
            if (o.bifold) {
              hang(pivot, lw / 2, false);
              fold = new T.Group();
              fold.position.x = lw / 2;
              hang(fold, lw / 2, true);
              pivot.add(fold);
            } else hang(pivot, lw, true);
            target.add(pivot);
            pivots.push({ pivot, th0, th1, parts, fold });
          });
          if (first) {
            const pa = at(o.s0), pb = at(o.s1);
            const all = [];
            const made = {
              key, kind: 'door', label: o.label || 'Door', open: o.id !== 'entry', t: o.id === 'entry' ? 0 : 1, pivots: all,
              collider: { kind: 'seg', ax: pa[0], ay: pa[1], bx: pb[0], by: pb[1], r: 0.12 },
              apply(v) {
                all.forEach((p) => {
                  p.pivot.rotation.y = p.th0 + (p.th1 - p.th0) * v;
                  // the second half of a folding door doubles back along the first
                  if (p.fold) p.fold.rotation.y = -2 * (p.th1 - p.th0) * v;
                });
              }
            };
            doorByKey[key] = made;
            doors.push(made);
          }
          const door = doorByKey[key];
          pivots.forEach((p) => {
            door.pivots.push(p);
            p.parts.forEach((leaf) => { leaf.userData.door = door; clickables.push(leaf); });
          });
        }
      });
      solid(cur, len + after);
      };

      const entry = {
        full: new T.Group(), cut: new T.Group(), hung: new T.Group(),
        a: w.a, b: w.b, mid, n: [nx, ny], ext: !!w.ext, k: 1, out: front === back ? 0 : front ? -1 : 1, up: true
      };
      H = fullH; target = entry.full; first = true;
      run();
      H = cutH; target = entry.cut; first = false;
      run();
      entry.cut.visible = false;
      root.add(entry.full, entry.cut, entry.hung);
      walls.push(entry);
    });
    H = fullH; target = root; first = true;

    /* ---------- floors, slab, ceiling ---------- */
    const outlineShape = shapeFrom(plan.outline, true);
    const base = mesh(new T.ShapeGeometry(outlineShape), M.floor.wood, false, true);
    base.rotation.x = -Math.PI / 2;
    root.add(base);
    plan.floors.forEach((f, i) => {
      const m = mesh(new T.ShapeGeometry(shapeFrom(f.poly, true)), M.floor[f.material], false, true);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.01;
      m.renderOrder = 1;
      root.add(m);
    });
    const slabShapes = [plan.outline].concat(plan.floors.filter((f) => f.material === 'concrete').map((f) => f.poly));
    slabShapes.forEach((poly) => {
      const g = new T.ExtrudeGeometry(shapeFrom(poly, true), { depth: 0.8, bevelEnabled: false });
      const m = mesh(g, M.slab, false, true);
      m.rotation.x = -Math.PI / 2;
      m.position.y = -1.05;
      root.add(m);
    });
    slabShapes.forEach((poly) => {
      const m = mesh(new T.ShapeGeometry(shapeFrom(poly, false)), M.ceiling, true, false);
      m.rotation.x = Math.PI / 2;
      m.position.y = fullH;
      ceiling.add(m);
      // A second one just above keeps the sun off the tops of soffits, where the first is too
      // close to the surface for the shadow map to resolve.
      const roof = m.clone();
      roof.position.y = fullH + 0.6;
      ceiling.add(roof);
    });
    // Lowered ceilings and soffits hang from the main ceiling: the face you see is their underside.
    (plan.drops || []).forEach((d) => {
      const g = new T.ExtrudeGeometry(shapeFrom(d.poly, false), { depth: fullH - d.z, bevelEnabled: false });
      const m = mesh(g, [M.ceiling, M.wall], false);
      m.rotation.x = Math.PI / 2;
      m.position.y = fullH;
      ceiling.add(m);
    });
    const lights = [];
    const LAMPS = ['fan', 'tracklight', 'drumlight', 'flushlight'];
    if (!plan.fixtures.some((f) => LAMPS.includes(f.type))) {
      plan.rooms.filter((r) => !r.small).forEach((r) => {
        const cx = (r.rect[0] + r.rect[2]) / 2, cy = (r.rect[1] + r.rect[3]) / 2;
        const disc = new T.Mesh(new T.CircleGeometry(0.55, 32), M.light);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(cx, fullH - 0.02, cy);
        ceiling.add(disc);
        lights.push([cx, cy, fullH - 0.7]);
      });
    }
    root.add(ceiling);

    /* ---------- fixtures ---------- */
    const fx = new T.Group();
    root.add(fx);
    const blocker = (x0, y0, x1, y1) => colliders.push({ kind: 'box', x0, y0, x1, y1 });
    // Things hung high on a wall (upper cabinets, a microwave, a mirror) belong to that wall
    // and hide with it when it is cut low, so they never float over the rooms.
    const hungOn = (x, y) => {
      let best = null, bestDist = 3;
      plan.walls.forEach((pw, i) => {
        const d = closestOnSegment(x, y, pw.a[0], pw.a[1], pw.b[0], pw.b[1]).dist;
        if (d < bestDist) { bestDist = d; best = walls[i]; }
      });
      return best ? best.hung : fx;
    };

    // Picture rail and chair rail. Pieces on a wall hide with it; pieces across a soffit belong
    // to the ceiling.
    (plan.moldings || []).forEach((ml) => {
      for (let i = 1; i < ml.path.length; i++) {
        const [ax, ay] = ml.path[i - 1], [bx, by] = ml.path[i];
        const len = Math.hypot(bx - ax, by - ay), mx = (ax + bx) / 2, my = (ay + by) / 2;
        let gap = Infinity;
        plan.walls.forEach((pw) => { gap = Math.min(gap, closestOnSegment(mx, my, pw.a[0], pw.a[1], pw.b[0], pw.b[1]).dist - pw.t / 2); });
        const parent = gap > 0.3 ? ceiling : hungOn(mx, my);
        [[ml.d, 0, 1], [ml.d * 0.6, 1, 1.35]].forEach(([d, lo, hi]) => {
          const m = mesh(new T.BoxGeometry(len + d, ml.h * (hi - lo), d), M.trim, false);
          m.position.set(mx, ml.z - ml.h / 2 + ml.h * (lo + hi) / 2, my);
          m.rotation.y = -Math.atan2(by - ay, bx - ax);
          parent.add(m);
        });
      }
    });

    function counterBlock(x0, y0, x1, y1, h, opts = {}) {
      boxRect(fx, x0 + 0.08, y0 + 0.08, x1 - 0.08, y1 - 0.08, 0, 0.33, M.cabinetGap, false);
      if (!opts.noCabinet) boxRect(fx, x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, 0.33, h - 0.1, M.cabinet);
      boxRect(fx, x0 - 0.04, y0 - 0.04, x1 + 0.04, y1 + 0.04, h - 0.1, h, M.granite);
    }

    function faucet(x, y, z, dir, scale = 1) {
      const g = new T.Group();
      const post = mesh(new T.CylinderGeometry(0.05 * scale, 0.06 * scale, 1.0 * scale, 12), M.chrome);
      post.position.y = 0.5 * scale;
      g.add(post);
      const spout = mesh(new T.TorusGeometry(0.28 * scale, 0.04 * scale, 8, 16, Math.PI), M.chrome);
      spout.position.set(0.28 * scale, 1.0 * scale, 0);
      g.add(spout);
      g.position.set(x, z, y);
      g.rotation.y = -Math.atan2(dir[1], dir[0]);
      fx.add(g);
    }

    const kit = {
      M, fx, ceiling, hungOn, blocker, cutH,
      ceilingAt: (x, y) => ceilingAt(plan, x, y),
      light: (x, y, z) => lights.push([x, y, z])
    };
    plan.fixtures.forEach((f) => {
      if (buildBuiltin(f, kit)) return;
      const x0 = f.x, y0 = f.y, x1 = f.x + (f.w || 0), y1 = f.y + (f.d || 0);
      const r = [x0, y0, x1, y1];
      switch (f.type) {
        case 'counter': {
          counterBlock(x0, y0, x1, y1, f.h || 3.0);
          blocker(x0, y0, x1, y1);
          break;
        }
        case 'island': {
          const h = 3.0;
          const cab = f.overhang === 'n' ? [x0, y0 + 1.0, x1, y1] : r;
          boxRect(fx, cab[0] + 0.08, cab[1] + 0.08, cab[2] - 0.08, cab[3] - 0.08, 0, 0.33, M.cabinetGap, false);
          boxRect(fx, cab[0] + 0.03, cab[1] + 0.03, cab[2] - 0.03, cab[3] - 0.03, 0.33, h - 0.1, M.cabinet);
          boxRect(fx, x0, y0, x1, y1, h - 0.1, h, M.granite);
          if (f.sink) {
            const [sx, sy] = f.sink;
            boxRect(fx, sx - 1.3, sy - 0.8, sx + 1.3, sy + 0.8, h, h + 0.01, M.steel, false);
            boxRect(fx, sx - 1.2, sy - 0.7, sx - 0.05, sy + 0.7, h + 0.01, h + 0.015, M.darkSteel, false);
            boxRect(fx, sx + 0.05, sy - 0.7, sx + 1.2, sy + 0.7, h + 0.01, h + 0.015, M.darkSteel, false);
            faucet(sx, sy + 0.95, h, [0, -1]);
          }
          blocker(x0, y0, x1, y1);
          break;
        }
        case 'dishwasher': {
          counterBlock(x0, y0, x1, y1, 3.0, { noCabinet: true });
          boxRect(fx, x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, 0.33, 2.9, M.steel);
          frontPanel(fx, r, f.facing, 0.1, 0.9, 2.55, 2.62, M.chrome, 0.08, 0.05);
          blocker(x0, y0, x1, y1);
          break;
        }
        case 'fridge': {
          boxRect(fx, x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, 0, 5.9, M.steel);
          frontPanel(fx, r, f.facing, 0.497, 0.503, 2.25, 5.9, M.darkSteel, 0.005, 0.02);
          frontPanel(fx, r, f.facing, 0, 1, 2.2, 2.25, M.darkSteel, 0.005, 0.02);
          frontPanel(fx, r, f.facing, 0.44, 0.47, 2.9, 5.2, M.chrome, 0.12, 0.06);
          frontPanel(fx, r, f.facing, 0.53, 0.56, 2.9, 5.2, M.chrome, 0.12, 0.06);
          frontPanel(fx, r, f.facing, 0.25, 0.75, 1.9, 1.98, M.chrome, 0.12, 0.06);
          blocker(x0, y0, x1, y1);
          break;
        }
        case 'uppers': {
          const alongY = f.d > f.w;
          const a0 = alongY ? y0 : x0, a1 = alongY ? y1 : x1;
          const segs = f.skip ? [[a0, f.skip[0]], [f.skip[1], a1]] : [[a0, a1]];
          segs.forEach(([s0, s1]) => {
            const on = alongY ? hungOn((x0 + x1) / 2, (s0 + s1) / 2) : hungOn((s0 + s1) / 2, (y0 + y1) / 2);
            if (alongY) boxRect(on, x0, s0, x1, s1, 4.6, 7.6, M.cabinet);
            else boxRect(on, s0, y0, s1, y1, 4.6, 7.6, M.cabinet);
          });
          break;
        }
        case 'toilet': {
          const d = FACING[f.facing];
          const g = new T.Group();
          const tank = mesh(new T.BoxGeometry(0.65, 1.2, 1.7), M.porcelain);
          tank.position.set(0.38, 2.0, 0);
          g.add(tank);
          const lid = mesh(new T.BoxGeometry(0.72, 0.08, 1.78), M.porcelain);
          lid.position.set(0.38, 2.64, 0);
          g.add(lid);
          const bowl = mesh(new T.CylinderGeometry(0.55, 0.4, 1.3, 32), M.porcelain);
          bowl.scale.set(1.35, 1, 1);
          bowl.position.set(1.45, 0.65, 0);
          g.add(bowl);
          const seat = mesh(new T.TorusGeometry(0.45, 0.09, 10, 32), M.porcelain);
          seat.rotation.x = Math.PI / 2;
          seat.scale.set(1.35, 1, 1);
          seat.position.set(1.48, 1.34, 0);
          g.add(seat);
          const water = new T.Mesh(new T.CircleGeometry(0.38, 24), M.basin);
          water.rotation.x = -Math.PI / 2;
          water.scale.set(1.3, 1, 1);
          water.position.set(1.48, 1.2, 0);
          g.add(water);
          g.position.set(f.x, 0, f.y);
          g.rotation.y = -Math.atan2(d[1], d[0]);
          fx.add(g);
          const ex = f.x + d[0] * 2.3, ey = f.y + d[1] * 2.3;
          const px = Math.abs(d[1]) * 0.85, py = Math.abs(d[0]) * 0.85;
          blocker(Math.min(f.x, ex) - px, Math.min(f.y, ey) - py, Math.max(f.x, ex) + px, Math.max(f.y, ey) + py);
          break;
        }
        case 'tub': {
          boxRect(fx, x0, y0, x1, y1, 0, 1.75, M.porcelain);
          const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
          const iw = (x1 - x0) - 0.8, id = (y1 - y0) - 0.8;
          const rr = Math.min(iw, id) / 2;
          cyl(fx, rr, 0.02, cx, cy, 1.751, M.basin, 48, iw / (2 * rr), id / (2 * rr));
          cyl(fx, rr * 0.92, 0.02, cx, cy, 1.758, M.porcelain, 48, (iw / (2 * rr)) * 0.98, (id / (2 * rr)) * 0.98).material = M.basin;
          const long = (x1 - x0) > (y1 - y0);
          faucet(long ? x0 + 0.25 : cx, long ? cy : y0 + 0.25, 1.75, long ? [1, 0] : [0, 1], 0.7);
          blocker(x0, y0, x1, y1);
          break;
        }
        case 'waterheater': {
          cyl(fx, 0.95, 4.6, f.x, f.y, 0, M.heater, 32);
          // the air handler on a shelf above it, unless the plan places its own
          if (!plan.fixtures.some((o) => o.type === 'airhandler')) boxRect(fx, f.x - 0.9, f.y - 0.9, f.x + 0.9, f.y + 0.9, 4.9, 7.4, M.appliance);
          blocker(f.x - 1, f.y - 1, f.x + 1, f.y + 1);
          break;
        }
        case 'closet': {
          (f.rods || []).forEach((side, si) => {
            let rx0 = x0, ry0 = y0, rx1 = x1, ry1 = y1;
            if (side === 'w') rx1 = x0 + 1.0;
            if (side === 'e') rx0 = x1 - 1.0;
            if (side === 'n') { ry1 = y0 + 1.0; if ((f.rods || []).includes('w')) rx0 = x0 + 1.0; }
            if (side === 's') { ry0 = y1 - 1.0; if ((f.rods || []).includes('e')) rx1 = x1 - 1.0; }
            boxRect(fx, rx0, ry0, rx1, ry1, 5.55, 5.62, M.trim);
            const alongY = side === 'w' || side === 'e';
            const rx = side === 'w' ? x0 + 0.85 : side === 'e' ? x1 - 0.85 : 0;
            const ry = side === 'n' ? y0 + 0.85 : side === 's' ? y1 - 0.85 : 0;
            const span = alongY ? ry1 - ry0 : rx1 - rx0;
            const rod = mesh(new T.CylinderGeometry(0.04, 0.04, span, 8), M.chrome, false);
            rod.rotation[alongY ? 'x' : 'z'] = Math.PI / 2;
            rod.position.set(alongY ? rx - (side === 'w' ? 0.35 : -0.35) : (rx0 + rx1) / 2, 5.3, alongY ? (ry0 + ry1) / 2 : ry - (side === 'n' ? 0.35 : -0.35));
            fx.add(rod);
            const n = Math.floor(span / 0.32);
            for (let k = 0; k < n; k++) {
              const s = (alongY ? ry0 : rx0) + 0.2 + k * ((span - 0.4) / Math.max(n - 1, 1));
              const mat = M.clothes[(k * 7 + si * 3) % M.clothes.length];
              const hgt = 2.2 + ((k * 13 + si) % 5) * 0.25;
              const cxk = alongY ? rod.position.x : s, cyk = alongY ? s : rod.position.z;
              if (alongY) boxRect(fx, cxk - 0.8, cyk - 0.04, cxk + 0.8, cyk + 0.04, 5.25 - hgt, 5.25, mat, false);
              else boxRect(fx, cxk - 0.04, cyk - 0.8, cxk + 0.04, cyk + 0.8, 5.25 - hgt, 5.25, mat, false);
            }
          });
          break;
        }
        case 'shelves': {
          // the high shelves go with the wall when it is cut low; the low ones stay
          const on = hungOn((x0 + x1) / 2, (y0 + y1) / 2);
          [0.4, 1.9, 3.4, 4.9, 6.2].forEach((z) => boxRect(z > cutH ? on : fx, x0, y0, x1, y1, z, z + 0.06, M.wire, false));
          break;
        }
        case 'washer':
        case 'dryer': {
          const w = 2.3, d = 2.3;
          const rr = [f.x, f.y, f.x + w, f.y + d];
          boxRect(fx, rr[0] + 0.04, rr[1] + 0.04, rr[2] - 0.04, rr[3] - 0.04, 0, 3.1, M.appliance);
          const fd = FACING[f.facing];
          const cx = f.x + w / 2 + fd[0] * (w / 2 + 0.01), cy = f.y + d / 2 + fd[1] * (d / 2 + 0.01);
          const door = mesh(new T.TorusGeometry(0.62, 0.08, 12, 40), M.darkSteel, false);
          door.position.set(cx, 1.55, cy);
          door.rotation.y = -Math.atan2(fd[1], fd[0]) + Math.PI / 2;
          fx.add(door);
          const glass = new T.Mesh(new T.CircleGeometry(0.56, 32), f.type === 'washer' ? M.blackGlass : M.darkSteel);
          glass.position.copy(door.position);
          glass.rotation.y = door.rotation.y;
          fx.add(glass);
          frontPanel(fx, rr, f.facing, 0.08, 0.92, 2.75, 3.0, M.darkSteel, 0.01, 0.03);
          blocker(rr[0], rr[1], rr[2], rr[3]);
          break;
        }
      }
    });

    /* ---------- balcony railings ---------- */
    (plan.railings || []).forEach((rl) => {
      const dx = rl.b[0] - rl.a[0], dy = rl.b[1] - rl.a[1];
      const len = Math.hypot(dx, dy);
      const rot = -Math.atan2(dy, dx);
      const mid = [(rl.a[0] + rl.b[0]) / 2, (rl.a[1] + rl.b[1]) / 2];
      [[3.45, 0.14], [0.3, 0.08]].forEach(([z, s]) => {
        const m = mesh(new T.BoxGeometry(len, s, s), M.rail);
        m.position.set(mid[0], z, mid[1]);
        m.rotation.y = rot;
        fx.add(m);
      });
      const n = Math.floor(len / 0.33);
      const inst = new T.InstancedMesh(new T.BoxGeometry(0.04, 3.15, 0.04), M.rail, n + 1);
      inst.castShadow = true;
      const mtx = new T.Matrix4();
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        mtx.makeTranslation(rl.a[0] + dx * k, 1.875, rl.a[1] + dy * k);
        inst.setMatrixAt(i, mtx);
      }
      fx.add(inst);
      colliders.push({ kind: 'seg', ax: rl.a[0], ay: rl.a[1], bx: rl.b[0], by: rl.b[1], r: 0.1 });
    });

    // Fold the boxes that never move into one mesh per material, group by group, so each wall
    // can still be shown full height or cut low on its own. Doors move and stay separate.
    const moving = new Set();
    doors.forEach((d) => {
      (d.pivots || []).forEach((p) => moving.add(p.pivot));
      (d.panels || []).forEach((p) => moving.add(p.mp));
    });
    const keep = (o) => moving.has(o);
    walls.forEach((w) => { mergeStatic(w.full, keep); mergeStatic(w.cut, keep); mergeStatic(w.hung, keep); });
    mergeStatic(fx, keep);
    mergeStatic(ceiling, keep);

    // A wall on its way up or down is its full-height version squashed; what hangs on it waits
    // until it stands.
    const pose = (w) => {
      const low = cutH / fullH, e = w.k * w.k * (3 - 2 * w.k);
      w.full.visible = w.k > 0;
      w.full.scale.y = w.k === 1 ? 1 : low + (1 - low) * e;
      w.cut.visible = w.k === 0;
      w.hung.visible = w.k === 1 && !!w.showHung;
    };

    return {
      root, ceiling, doors, clickables, colliders, lights, walls, fixtures: fx,
      // Shows each wall at full height or cut low, as `up(wall)` decides. True if anything
      // changed. With `glide` the walls rise and sink over the next stepWalls calls.
      setWalls(up, hung = true, glide = false) {
        let changed = false;
        walls.forEach((w) => {
          const want = !!up(w);
          if (w.up !== want || w.showHung !== (want && hung)) changed = true;
          w.up = want;
          w.showHung = want && hung;
          if (!glide) w.k = want ? 1 : 0;
          pose(w);
        });
        return changed;
      },
      // Moves rising and sinking walls along by dt seconds. True while any is still moving.
      stepWalls(dt) {
        let moving = false;
        walls.forEach((w) => {
          const goal = w.up ? 1 : 0;
          if (w.k === goal) return;
          w.k = goal ? Math.min(1, w.k + dt * 5) : Math.max(0, w.k - dt * 5);
          pose(w);
          moving = true;
        });
        return moving;
      }
    };
  }

  /* ---------- surroundings: lawn, breezeway, palms ---------- */
  export function buildSurroundings(plan, M) {
    const g = new T.Group();
    const site = resolveSite(plan);
    const owned = [];
    const own = (x) => { owned.push(x); return x; };
    g.userData.dispose = () => {
      g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      owned.forEach((x) => x.dispose());
    };
    const rnd = (() => { let s = 99; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = own(new T.CanvasTexture(c));
      t.colorSpace = T.SRGBColorSpace;
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 8;
      return t;
    };

    const ground = mesh(new T.PlaneGeometry(600, 600), M.grass, false, true);
    ground.material.map.repeat.set(600 / 6, 600 / 6);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(site.ground[0], -0.8, site.ground[1]);
    g.add(ground);

    // Entry walkway along the side of the building the front door is on.
    const xs = plan.outline.map((p) => p[0]), ys = plan.outline.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const walk = {
      s: [minX - 0.33, maxY + 0.34, maxX + 0.33, maxY + 6.5],
      n: [minX - 0.33, minY - 6.5, maxX + 0.33, minY - 0.34],
      e: [maxX + 0.34, minY - 0.33, maxX + 6.5, maxY + 0.33],
      w: [minX - 6.5, minY - 0.33, minX - 0.34, maxY + 0.33]
    }[site.walkway];
    boxRect(g, walk[0], walk[1], walk[2], walk[3], -0.8, -0.02, M.slab, false).receiveShadow = true;

    /* palms with feathered fronds */
    const frondTex = canvasTex(128, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = '#6b7a3a';
      c.lineWidth = 5;
      c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 6); c.stroke();
      for (let y = h - 10; y > 10; y -= 7) {
        const k = y / h;
        const len = (w / 2 - 4) * Math.sin(Math.PI * Math.min(1, 1.15 - k * 0.9)) * 0.98;
        const shade = 70 + Math.floor(rnd() * 40);
        c.strokeStyle = `rgb(${shade - 25},${shade + 45},${shade - 30})`;
        c.lineWidth = 3;
        [-1, 1].forEach((sd) => {
          c.beginPath();
          c.moveTo(w / 2, y);
          c.quadraticCurveTo(w / 2 + sd * len * 0.6, y - 6, w / 2 + sd * len, y + 14);
          c.stroke();
        });
      }
    });
    const trunkTex = canvasTex(64, 256, (c, w, h) => {
      c.fillStyle = '#8d7a62';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 9) {
        c.fillStyle = `rgba(60,48,36,${0.35 + rnd() * 0.25})`;
        c.fillRect(0, y, w, 2 + rnd() * 2);
      }
    }, 3, 6);
    const frondMat = own(new T.MeshStandardMaterial({ map: frondTex, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.8 }));
    const trunkMat = own(new T.MeshStandardMaterial({ map: trunkTex, roughness: 0.95 }));
    const frondGeo = (() => {
      const geo = new T.PlaneGeometry(2.4, 8.5, 1, 12);
      geo.translate(0, 4.25, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), k = y / 8.5;
        pos.setZ(i, -k * k * 3.2);
        pos.setX(i, pos.getX(i) * (1 - k * 0.55));
      }
      geo.computeVertexNormals();
      return geo;
    })();

    function palm(x, y, hgt, lean, seed) {
      const p = new T.Group();
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const k = i / 8;
        pts.push(new T.Vector3(Math.sin(seed) * lean * k * k, k * hgt, Math.cos(seed) * lean * k * k));
      }
      const trunk = mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 20, 0.42, 10, false), trunkMat, true, false);
      p.add(trunk);
      const top = pts[pts.length - 1];
      const crown = new T.Group();
      crown.position.copy(top);
      for (let i = 0; i < 14; i++) {
        const f = mesh(frondGeo, frondMat, true, false);
        const holder = new T.Group();
        holder.rotation.y = (i / 14) * Math.PI * 2 + seed;
        f.rotation.x = -(0.55 + (i % 3) * 0.22);
        holder.add(f);
        crown.add(holder);
      }
      p.add(crown);
      p.position.set(x, -0.8, y);
      g.add(p);
    }
    site.palms.forEach(([x, y, h, l], i) => palm(x, y, h, l, i * 1.7 + 0.4));

    /* hedges along the outside walls */
    const leafTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#3f5f34';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) {
        const v = 40 + Math.floor(rnd() * 60);
        c.fillStyle = `rgba(${v - 10},${v + 50},${v - 20},0.9)`;
        c.beginPath();
        c.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 3, 1 + rnd() * 2, rnd() * Math.PI, 0, Math.PI * 2);
        c.fill();
      }
    }, 2, 1);
    const hedgeMat = own(new T.MeshStandardMaterial({ map: leafTex, roughness: 0.9 }));
    const hedge = (x0, y0, x1, y1) => {
      const w = Math.abs(x1 - x0), d = Math.abs(y1 - y0), h = 2.6;
      const geo = new T.CapsuleGeometry(Math.min(w, d) / 2, Math.max(w, d) - Math.min(w, d), 6, 12);
      const m = mesh(geo, hedgeMat, true, true);
      m.rotation.z = Math.PI / 2;
      if (d > w) m.rotation.y = Math.PI / 2;
      m.scale.set(h / Math.min(w, d), 1, 1);
      m.position.set((x0 + x1) / 2, -0.8 + h / 2 - 0.3, (y0 + y1) / 2);
      g.add(m);
    };
    site.hedges.forEach((h) => hedge(h[0], h[1], h[2], h[3]));

    /* shade trees */
    const canopyMat = own(new T.MeshStandardMaterial({ map: leafTex, roughness: 0.92, color: 0xbfd0b0 }));
    const barkMat = own(new T.MeshStandardMaterial({ color: 0x5b4a3a, roughness: 1 }));
    function shadeTree(x, y, s) {
      const t = new T.Group();
      const trunk = mesh(new T.CylinderGeometry(0.5 * s, 0.75 * s, 9 * s, 8), barkMat, true, false);
      trunk.position.y = 4.5 * s;
      t.add(trunk);
      for (let i = 0; i < 6; i++) {
        const b = mesh(new T.IcosahedronGeometry((4 + rnd() * 2.5) * s, 1), canopyMat, true, false);
        b.position.set((rnd() - 0.5) * 7 * s, (10 + rnd() * 4) * s, (rnd() - 0.5) * 7 * s);
        t.add(b);
      }
      t.position.set(x, -0.8, y);
      g.add(t);
    }
    site.trees.forEach(([x, y, s]) => shadeTree(x, y, s));

    /* neighboring apartment buildings */
    const facade = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#e9e2d4';
      c.fillRect(0, 0, w, h);
      const floors = 4, bays = 5, fh = h / floors, bw = w / bays;
      for (let f = 0; f < floors; f++) {
        c.fillStyle = 'rgba(120,110,95,0.25)';
        c.fillRect(0, f * fh + fh - 6, w, 6);
        for (let b = 0; b < bays; b++) {
          const x = b * bw + bw * 0.18, y = f * fh + fh * 0.22, ww = bw * 0.64, hh = fh * 0.56;
          c.fillStyle = '#f7f4ec';
          c.fillRect(x - 4, y - 4, ww + 8, hh + 8);
          const grd = c.createLinearGradient(0, y, 0, y + hh);
          grd.addColorStop(0, '#4d6475');
          grd.addColorStop(1, '#2c3a45');
          c.fillStyle = grd;
          c.fillRect(x, y, ww, hh);
          c.fillStyle = 'rgba(255,255,255,0.12)';
          c.fillRect(x, y, ww * 0.35, hh);
          c.strokeStyle = '#3a3f42';
          c.lineWidth = 2;
          for (let r = 0; r <= 8; r++) {
            c.beginPath();
            c.moveTo(x + (ww / 8) * r, y + hh * 0.62);
            c.lineTo(x + (ww / 8) * r, y + hh);
            c.stroke();
          }
          c.beginPath(); c.moveTo(x, y + hh * 0.62); c.lineTo(x + ww, y + hh * 0.62); c.stroke();
        }
      }
    });
    const roofMat = own(new T.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.9 }));
    function building(x, y, w, d, h, rot) {
      const tex = own(facade.clone());
      tex.needsUpdate = true;
      tex.repeat.set(w / 50, h / 40);
      const side = own(new T.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
      const b = mesh(new T.BoxGeometry(w, h, d), [side, side, roofMat, roofMat, side, side], false, true);
      b.position.set(x, -0.8 + h / 2, y);
      b.rotation.y = rot;
      g.add(b);
      const parapet = mesh(new T.BoxGeometry(w + 1, 2, d + 1), roofMat, false, false);
      parapet.position.set(x, -0.8 + h + 1, y);
      parapet.rotation.y = rot;
      g.add(parapet);
    }
    site.buildings.forEach((a) => building(...a));
    mergeStatic(g);
    return g;
  }
