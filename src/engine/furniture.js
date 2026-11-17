/* Furniture models. Each model builder works in inches with the origin at the
   center of the item's footprint on the floor; the back/head of the item faces -z.
   FURNITURE.build() wraps the result and scales it to feet for the scene. */
import * as T from 'three';

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  function seeded(seed) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  }

  let shared = null;
  function mats() {
    if (shared) return shared;
    const r = seeded(42);
    const grain = canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = '#a7693a';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const y = r() * h;
        g.strokeStyle = r() > 0.5 ? `rgba(110,60,25,${0.15 + r() * 0.3})` : `rgba(205,150,95,${0.12 + r() * 0.25})`;
        g.lineWidth = 0.5 + r() * 2.2;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * (1 + r() * 3));
        g.stroke();
      }
    });
    const linen = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#d9ceb7';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = r() > 0.5 ? 'rgba(160,150,130,0.18)' : 'rgba(255,255,250,0.25)';
        g.fillRect(r() * w, r() * h, 1 + r() * 3, 1);
      }
    });
    const std = (o) => new T.MeshStandardMaterial(Object.assign({ envMapIntensity: 0.45 }, o));
    shared = {
      acacia: std({ map: grain, roughness: 0.48 }),
      linen: std({ map: linen, roughness: 0.95 }),
      mattress: std({ color: 0xefefea, roughness: 0.92 }),
      sheet: std({ color: 0xf8f8f5, roughness: 0.88 }),
      pillow: std({ color: 0xfdfdfb, roughness: 0.85 }),
      generic: std({ color: 0xb9b2a6, roughness: 0.8 })
    };
    const veneer = canvasTex(1024, 256, (g, w, h) => {
      g.fillStyle = '#95592f';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const y = r() * h;
        g.strokeStyle = r() > 0.45 ? `rgba(120,70,38,${0.08 + r() * 0.22})` : `rgba(214,160,112,${0.08 + r() * 0.18})`;
        g.lineWidth = 0.6 + r() * 2.4;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 48) g.lineTo(x, y + Math.sin(x * 0.006 + i * 0.7) * (2 + r() * 5));
        g.stroke();
      }
    });
    veneer.repeat.set(1 / 72, 1 / 30);
    veneer.offset.set(0.5, 0.5);
    const cord = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#a9824f';
      g.fillRect(0, 0, w, h);
      const row = 8;
      for (let y = 0; y < h; y += row) {
        const grd = g.createLinearGradient(0, y, 0, y + row);
        grd.addColorStop(0, 'rgba(70,45,20,0.45)');
        grd.addColorStop(0.5, 'rgba(225,190,140,0.35)');
        grd.addColorStop(1, 'rgba(70,45,20,0.45)');
        g.fillStyle = grd;
        g.fillRect(0, y, w, row);
        g.strokeStyle = 'rgba(80,52,24,0.35)';
        g.lineWidth = 1;
        for (let x = (y / row) % 2 ? 0 : 3; x < w; x += 6) {
          g.beginPath();
          g.moveTo(x, y + 1);
          g.lineTo(x + 3, y + row - 1);
          g.stroke();
        }
      }
    });
    cord.repeat.set(1 / 6, 1 / 6);
    shared.walnutVeneer = std({ map: veneer, roughness: 0.42 });
    shared.walnutSolid = std({ color: 0x7c4c2e, roughness: 0.45 });
    shared.paperCord = std({ map: cord, roughness: 0.9 });
    shared.tvBody = std({ color: 0x1c1d20, roughness: 0.55, metalness: 0.3 });
    shared.deskSteel = std({ color: 0x1b1c1f, roughness: 0.45, metalness: 0.55 });
    shared.deskMat = std({ color: 0x24262b, roughness: 0.9 });
    shared.leather = std({ color: 0x18191b, roughness: 0.55, metalness: 0.05 });
    shared.alloy = std({ color: 0x2a2c30, roughness: 0.35, metalness: 0.8 });
    const loops = (base, dots, n) => canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        g.fillStyle = dots[Math.floor(r() * dots.length)];
        g.beginPath();
        g.arc(r() * w, r() * h, 0.8 + r() * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    });
    const boucleTex = loops('#e9e3d6', ['rgba(255,253,246,0.9)', 'rgba(196,186,168,0.55)', 'rgba(222,214,198,0.8)'], 5200);
    boucleTex.repeat.set(1 / 5, 1 / 5);
    const fleckTex = loops('#8c8780', ['rgba(235,232,226,0.9)', 'rgba(60,58,55,0.8)', 'rgba(160,154,146,0.8)'], 6500);
    fleckTex.repeat.set(1 / 4, 1 / 4);
    shared.boucle = std({ map: boucleTex, bumpMap: boucleTex, bumpScale: 0.04, roughness: 0.97, side: T.DoubleSide });
    shared.fleck = std({ map: fleckTex, bumpMap: fleckTex, bumpScale: 0.03, roughness: 0.95 });
    shared.tvScreen = new T.MeshStandardMaterial({ color: 0x060709, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.0, emissive: 0x0b0e12 });
    return shared;
  }

  function box(parent, w, h, d, mat, x, y, z) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function soft(parent, w, h, d, r, mat, x, y, z) {
    r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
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

  // A straight member of the given cross-section running from p0 to p1.
  function beam(parent, p0, p1, sx, sz, mat) {
    const dir = new T.Vector3().subVectors(p1, p0);
    const m = new T.Mesh(new T.BoxGeometry(sx, dir.length(), sz), mat);
    m.position.addVectors(p0, p1).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    parent.add(m);
    return m;
  }

  const V = (x, y, z) => new T.Vector3(x, y, z);
  const models = {};

  /* CB2 Drommen: low acacia platform, angled legs that cross at the head,
     backward-leaning posts carrying a loose upholstered headboard cushion. */
  models.drommen = function (spec) {
    const m = mats();
    const g = new T.Group();
    const W = spec.w, D = spec.d, H = spec.h;
    const railT = 1.5, railH = 4, railB = 5.5, railTop = railB + railH;
    const zHead = -D / 2 + 9.5, zFoot = D / 2;

    box(g, railT, railH, zFoot - zHead, m.acacia, -(W / 2 - railT / 2), railB + railH / 2, (zHead + zFoot) / 2);
    box(g, railT, railH, zFoot - zHead, m.acacia, W / 2 - railT / 2, railB + railH / 2, (zHead + zFoot) / 2);
    box(g, W, railH, railT, m.acacia, 0, railB + railH / 2, zFoot - railT / 2);
    box(g, W, railH, railT, m.acacia, 0, railB + railH / 2, zHead + railT / 2);
    box(g, W - 2 * railT, 0.75, zFoot - zHead - 2 * railT, m.acacia, 0, railTop - 0.65, (zHead + zFoot) / 2);
    box(g, 3, railB, 3, m.acacia, 0, railB / 2, (zHead + zFoot) / 2);

    const postBottom = zHead + 3, postTop = -D / 2 + 1.25, postH = H - 0.75;
    const px = W / 2 - 2.5;
    [-1, 1].forEach((sx) => {
      beam(g, V(sx * (W / 2 - 8), railB + 0.5, zFoot - 14), V(sx * (W / 2 - 8), 0, zFoot - 6), 2.25, 2.25, m.acacia);
      beam(g, V(sx * px, 0, postBottom), V(sx * px, postH, postTop), 2.25, 1.75, m.acacia);
      beam(g, V(sx * px, railB + 1, zHead + 12), V(sx * px, 0, -D / 2 + 2.5), 2.25, 2.25, m.acacia);
    });
    box(g, W - 3, 2, 1.25, m.acacia, 0, H - 1.5, postTop + 0.4);

    const lean = Math.atan2(postBottom - postTop, postH);
    const zAt = (y) => postBottom - (postBottom - postTop) * (y / postH);
    const cush = soft(g, W - 8, 16, 4, 1.4, m.linen, 0, 25, zAt(25) + 3.1);
    cush.rotation.x = -lean;

    if (!spec.options || spec.options.bedding !== false) {
      const deck = railTop - 0.25;
      const mz0 = zFoot - railT - 0.25 - 79, mz1 = zFoot - railT - 0.25;
      soft(g, 60, 10, 79, 1.5, m.mattress, 0, deck + 5, (mz0 + mz1) / 2);
      const top = deck + 10;
      const dz0 = mz0 + 15, dz1 = mz1 + 0.8;
      soft(g, 62, 2.4, dz1 - dz0, 1.1, m.sheet, 0, top + 0.9, (dz0 + dz1) / 2);
      box(g, 0.8, 8.5, dz1 - dz0, m.sheet, -31.2, top - 3.6, (dz0 + dz1) / 2);
      box(g, 0.8, 8.5, dz1 - dz0, m.sheet, 31.2, top - 3.6, (dz0 + dz1) / 2);
      box(g, 62.4, 8.5, 0.8, m.sheet, 0, top - 3.6, dz1 + 0.2);
      soft(g, 62.3, 2.8, 7, 1.1, m.sheet, 0, top + 1.1, dz0 + 2.5);
      [-14, 14].forEach((x) => {
        const back = soft(g, 26, 6.5, 18, 2.8, m.pillow, x, top + 4.6, mz0 + 6.5);
        back.rotation.x = Math.PI / 2 - lean - 0.6;
        const front = soft(g, 25, 5.5, 17, 2.6, m.pillow, x * 0.97, top + 3.4, mz0 + 12);
        front.rotation.x = Math.PI / 2 - lean - 0.95;
      });
    }
    return g;
  };

  /* IKEA STOCKHOLM coffee table: oval veneer top, four splayed tapered walnut legs,
     woven paper-cord shelf. Shelf height, top thickness and leg size and placement are
     not published by IKEA and are estimated from photos. */
  models.stockholmOval = function (spec) {
    const m = mats();
    const g = new T.Group();
    const L = spec.w, W = spec.d, H = spec.h;
    const a = L / 2, b = W / 2;
    const topT = 0.8, bevel = 0.12;

    const shape = new T.Shape();
    shape.absellipse(0, 0, a - bevel, b - bevel, 0, Math.PI * 2, false, 0);
    const geo = new T.ExtrudeGeometry(shape, { depth: topT - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 96 });
    geo.rotateX(-Math.PI / 2);
    const top = new T.Mesh(geo, m.walnutVeneer);
    top.position.y = H - topT + bevel;
    g.add(top);

    const legTopY = H - topT;
    const lx = a - 14, lz = b - 4.3, splayX = 1.8, splayZ = 1.3;
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
      const p0 = V(sx * lx, legTopY, sz * lz), p1 = V(sx * (lx + splayX), 0, sz * (lz + splayZ));
      const dir = new T.Vector3().subVectors(p0, p1);
      const leg = new T.Mesh(new T.CylinderGeometry(0.85, 0.55, dir.length(), 20), m.walnutSolid);
      leg.position.addVectors(p0, p1).multiplyScalar(0.5);
      leg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
      g.add(leg);
    }));

    const shelfY = 9.5;
    const k = (legTopY - shelfY) / legTopY;
    const sx = lx + splayX * k, sz = lz + splayZ * k;
    soft(g, sx * 2, 0.7, sz * 2, 0.3, m.paperCord, 0, shelfY, 0);
    return g;
  };

  /* Wall-mounted flat TV. spec.elev is the screen-center height in inches; the back faces -z. */
  models.tv = function (spec) {
    const m = mats();
    const g = new T.Group();
    const W = spec.w, H = spec.h, D = spec.d, cy = spec.elev;
    const front = 0.9;
    box(g, W, H, front, m.tvBody, 0, cy, D / 2 - front / 2);
    box(g, W * 0.7, H * 0.6, D - front, m.tvBody, 0, cy - H * 0.08, -D / 2 + (D - front) / 2);
    const screen = new T.Mesh(new T.PlaneGeometry(W - 0.6, H - 0.95), m.tvScreen);
    screen.position.set(0, cy + 0.17, D / 2 + 0.01);
    g.add(screen);
    return g;
  };

  // Sweeps a closed 2D profile [u, v] (u = inches toward the arc center, v = height)
  // along a horizontal arc of radius R centered at (0, zc), from angle a0 to a1.
  function sweepArc(profile, R, zc, a0, a1, segs) {
    const pos = [], uv = [], idx = [];
    const n = profile.length;
    let per = [0];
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
  function roundRect(u0, u1, v0, v1, r, steps = 6) {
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

  /* Curved bouclé sofa with stacked rolled arms (maker unknown). Overall size is an
     estimate; the crescent depth, seat depth and roll heights are proportioned from photos. */
  models.crescentBoucle = function (spec) {
    const m = mats();
    const g = new T.Group();
    const W = spec.w, D = spec.d, H = spec.h;
    const armW = 11, backT = 8, sag = 8, seatH = 17.5;
    const c = W - armW;
    const R = (c * c / 4 + sag * sag) / (2 * sag);
    const phi = Math.asin(c / 2 / R);
    const zc = -D / 2 + R + backT / 2;
    const frontR = R - backT / 2;
    const seatD = Math.max(18, D - backT - frontR * (1 - Math.cos(phi)) - 1.5);
    const segs = 48;
    const add = (geo, mat) => { const mm = new T.Mesh(geo, mat); g.add(mm); return mm; };

    add(sweepArc(roundRect(-backT / 2, backT / 2, 3, H, backT / 2 - 0.2), R, zc, -phi, phi, segs), m.boucle);
    add(sweepArc(roundRect(backT / 2 - 1, backT / 2 + seatD - 1.5, 1.5, seatH - 6.5, 2.5), R, zc, -phi, phi, segs), m.boucle);
    add(sweepArc(roundRect(backT / 2 - 2, backT / 2 + seatD, seatH - 7, seatH, 3), R, zc, -phi, phi, segs), m.boucle);

    // Each arm is three round rolls running front to back, stacked so they just overlap.
    const armD = backT + seatD + 1;
    const rr = H / 6 + 0.25;
    [-1, 1].forEach((side) => {
      const a = side * phi;
      const radial = R + backT / 2 - armD / 2;
      for (let i = 0; i < 3; i++) {
        const len = armD - (i === 2 ? 1 : 0);
        const roll = new T.Mesh(new T.CapsuleGeometry(rr, Math.max(0.1, len - 2 * rr), 10, 24), m.boucle);
        roll.rotation.order = 'YXZ';
        roll.rotation.set(Math.PI / 2, -a, 0);
        roll.scale.set(armW / (2 * rr), 1, 1);
        roll.position.set(radial * Math.sin(a), rr + i * (2 * rr - 0.9), zc - radial * Math.cos(a));
        g.add(roll);
      }
    });

    if (!spec.options || spec.options.pillows !== false) {
      const atBack = (a, lift, out) => [(R - backT / 2 - out) * Math.sin(a), lift, zc - (R - backT / 2 - out) * Math.cos(a)];
      const sq = soft(g, 18, 18, 5, 2.5, m.fleck, ...atBack(0, seatH + 9, 3.5));
      sq.rotation.x = -0.22;
      [-1, 1].forEach((side) => {
        const ball = new T.Mesh(new T.SphereGeometry(4.75, 24, 16), m.fleck);
        ball.position.set(...atBack(side * phi * 0.7, seatH + 4.5, 5.2));
        g.add(ball);
      });
    }
    return g;
  };

  /* Bouclé swivel barrel chair built from three stacked rolls (maker unknown; size estimated). */
  models.stackedSwivel = function (spec) {
    const m = mats();
    const g = new T.Group();
    const W = spec.w, D = spec.d, H = spec.h;
    const tube = H / 6;
    const ringR = D / 2 - tube;
    const sx = (W / 2 - tube) / ringR;
    const arcs = [Math.PI * 2, Math.PI * 1.58, Math.PI * 1.42];
    arcs.forEach((arc, i) => {
      const geo = new T.TorusGeometry(ringR, tube, 16, 64, arc);
      geo.rotateZ(Math.PI / 2 - arc / 2);
      geo.rotateX(-Math.PI / 2);
      geo.scale(sx, 1, 1);
      const ring = new T.Mesh(geo, m.boucle);
      const y = tube + i * (2 * tube - 0.4);
      ring.position.y = y;
      g.add(ring);
      if (arc < Math.PI * 2) {
        [Math.PI / 2 - arc / 2, Math.PI / 2 + arc / 2].forEach((t) => {
          const cap = new T.Mesh(new T.SphereGeometry(tube, 16, 12), m.boucle);
          cap.scale.set(sx, 1, 1);
          cap.position.set(Math.cos(t) * ringR * sx, y, -Math.sin(t) * ringR);
          g.add(cap);
        });
      }
    });
    const seat = new T.Mesh(new T.CylinderGeometry(ringR - 1, ringR - 1, 5, 40), m.boucle);
    seat.scale.set(sx, 1, 1);
    seat.position.y = tube * 2 + 2.8;
    g.add(seat);
    const core = new T.Mesh(new T.CylinderGeometry(ringR, ringR, tube * 2, 40), m.boucle);
    core.scale.set(sx, 1, 1);
    core.position.y = tube * 1.2;
    g.add(core);
    return g;
  };

  /* Secretlab MAGNUS Pro: steel desktop on a dual-column sit-to-stand frame.
     spec.elev is the desktop height. Column and foot positions are estimated from photos. */
  models.magnusPro = function (spec) {
    const m = mats();
    const g = new T.Group();
    const W = spec.w, D = spec.d, H = spec.elev, topT = 1.0;
    box(g, W, topT, D, m.deskSteel, 0, H - topT / 2, 0);
    if (spec.options && spec.options.mat) box(g, W - 6, 0.12, D - 9, m.deskMat, 0, H + 0.06, 2);
    const under = H - topT;
    const colX = W / 2 - 9;
    box(g, colX * 2, 1.6, 2.6, m.deskSteel, 0, under - 0.8, -D / 2 + 6);
    [-1, 1].forEach((sx) => {
      box(g, 2.6, 1.5, D - 6, m.deskSteel, sx * colX, under - 0.75, 0);
      const colH = under - 1.5 - 1.3;
      box(g, 3.4, colH * 0.55, 2.6, m.deskSteel, sx * colX, 1.3 + colH * 0.275, -1.5);
      box(g, 3.0, colH * 0.5, 2.2, m.alloy, sx * colX, 1.3 + colH * 0.75, -1.5);
      box(g, 2.8, 1.3, D - 3, m.deskSteel, sx * colX, 0.65, 0);
    });
    box(g, 4, 0.8, 1.6, m.alloy, W / 2 - 12, under - 0.4, D / 2 - 1.2);
    return g;
  };

  /* Secretlab TITAN Evo: five-star alloy base, fixed seat and reclined backrest with wings,
     magnetic head pillow, 4D armrests. Sizes come from Secretlab's spec sheet. The back faces -z. */
  models.titanEvo = function (spec) {
    const m = mats();
    const g = new T.Group();
    const R = spec.wheel / 2, seatY = spec.seatH, sw = spec.seatW, sd = spec.seatD;
    const hub = V(0, 4.2, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const tip = V(Math.cos(a) * (R - 1.6), 2.9, Math.sin(a) * (R - 1.6));
      beam(g, hub, tip, 2.1, 1.5, m.alloy);
      const caster = new T.Mesh(new T.SphereGeometry(1.3, 14, 10), m.leather);
      caster.scale.set(0.7, 1, 1);
      caster.position.set(Math.cos(a) * (R - 1.3), 1.3, Math.sin(a) * (R - 1.3));
      g.add(caster);
    }
    const tube = (r, h, y0, mat, seg = 24) => {
      const c = new T.Mesh(new T.CylinderGeometry(r, r, h, seg), mat);
      c.position.y = y0 + h / 2;
      g.add(c);
    };
    tube(2.3, 3, 2.8, m.alloy);
    tube(1.05, seatY - 9.3, 5.8, m.alloy, 16);
    box(g, 9, 1.8, 10, m.leather, 0, seatY - 4.6, 0);
    soft(g, sw - 5, 3.6, sd, 1.4, m.leather, 0, seatY - 1.8, 0.5);
    [-1, 1].forEach((sx) => soft(g, 3.2, 4.8, sd, 1.4, m.leather, sx * (sw / 2 - 1.6), seatY - 1.6, 0.5));
    const back = new T.Group();
    back.position.set(0, seatY - 1, -sd / 2 + 1.5);
    back.rotation.x = -0.17;
    soft(back, spec.backW - 4, spec.backL, 3.2, 1.3, m.leather, 0, spec.backL / 2, 0);
    [-1, 1].forEach((sx) => {
      const wing = soft(back, 3.4, spec.backL * 0.92, 5.2, 1.5, m.leather, sx * (spec.backW / 2 - 1.7), spec.backL * 0.47, 0.9);
      wing.rotation.y = sx * 0.12;
    });
    soft(back, 11, 6, 3.2, 1.5, m.leather, 0, spec.backL - 7, 2.4);
    g.add(back);
    [-1, 1].forEach((sx) => {
      const x = sx * (spec.arm / 2 - 2);
      box(g, 1.6, 8.5, 2.2, m.alloy, x, seatY + 1.8, -1.5);
      soft(g, 3.9, 1.4, 10.6, 0.6, m.leather, x, seatY + 6.6, 0.5);
    });
    return g;
  };

  // Fallback for items without a dedicated model: a soft block at true size.
  models.block = function (spec) {
    const g = new T.Group();
    const mat = mats().generic.clone();
    if (spec.color) mat.color.set(spec.color);
    soft(g, spec.w, spec.h, spec.d, Math.min(2, spec.h / 4), mat, 0, spec.h / 2, 0);
    return g;
  };

  export const FURNITURE = {
    models,
    build(spec) {
      const inner = (models[spec.model] || models.block)(spec);
      inner.scale.setScalar(1 / 12);
      const wrap = new T.Group();
      wrap.add(inner);
      wrap.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return wrap;
    }
  };

  // Shared with the generic furniture kit.
  export const helpers = { canvasTex, seeded, mats, box, soft, beam, sweepArc, roundRect, V };
