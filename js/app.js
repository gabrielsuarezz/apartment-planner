/* App controller: views, walk mode, doors, measuring, labels, minimap. */
(function () {
  const T = THREE;
  const $ = (s) => document.querySelector(s);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('apt:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('apt:' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };

  const params = new URLSearchParams(location.search);
  const planId = (params.get('plan') && FLOORPLANS[params.get('plan')]) ? params.get('plan') : Object.keys(FLOORPLANS)[0];
  const plan = FLOORPLANS[planId];

  const fmt = (ft) => {
    let inch = Math.round(ft * 12);
    const f = Math.floor(inch / 12);
    inch -= f * 12;
    return `${f}' ${inch}"`;
  };
  const fmtShort = (ft) => {
    let inch = Math.round(ft * 12);
    const f = Math.floor(inch / 12);
    return `${f}'${inch - f * 12}"`;
  };

  /* ---------- renderer and scene ---------- */
  const stage = $('#stage');
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let shadowDirty = true;
  const invalidate = () => (shadowDirty = true);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  stage.appendChild(renderer.domElement);

  const scene = new T.Scene();
  scene.background = (() => {
    const c = document.createElement('canvas');
    c.width = 2; c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#8fb8d6');
    grd.addColorStop(0.65, '#d7e6ec');
    grd.addColorStop(1, '#eef2ee');
    g.fillStyle = grd;
    g.fillRect(0, 0, 2, 256);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    return t;
  })();
  scene.fog = new T.Fog(0xdde8ec, 220, 520);

  const xs = plan.outline.map((p) => p[0]).concat(plan.rooms.map((r) => r.rect[0]), plan.rooms.map((r) => r.rect[2]));
  const ys = plan.outline.map((p) => p[1]).concat(plan.rooms.map((r) => r.rect[1]), plan.rooms.map((r) => r.rect[3]));
  const B = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const CX = (B.x0 + B.x1) / 2, CZ = (B.y0 + B.y1) / 2;

  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;

  const hemi = new T.HemisphereLight(0xe8f1f6, 0xb4a48c, 0.38);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff0d8, 1.15);
  sun.position.set(CX - 26, 48, CZ - 34);
  sun.target.position.set(CX, 0, CZ);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const fill = new T.DirectionalLight(0xfff4e6, 0.45);
  fill.position.set(0.6, 1, 0.35);
  fill.visible = false;
  scene.add(fill);

  const M = MATS.build();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  Object.values(M.floor).concat([M.granite, M.grass]).forEach((m) => {
    if (m.map) { m.map.anisotropy = maxAniso; m.map.needsUpdate = true; }
  });
  scene.add(buildSurroundings(plan, M));

  /* ---------- cameras and controls ---------- */
  const persp = new T.PerspectiveCamera(40, 1, 1.2, 520);
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
  const walkCam = new T.PerspectiveCamera(72, 1, 0.08, 420);
  walkCam.rotation.order = 'YXZ';

  const orbit = new T.OrbitControls(persp, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.08;
  orbit.maxPolarAngle = 1.42;
  orbit.minDistance = 6;
  orbit.maxDistance = 120;
  orbit.rotateSpeed = 0.7;
  orbit.zoomSpeed = 0.9;

  ortho.up.set(0, 0, -1);
  const planCtl = new T.OrbitControls(ortho, renderer.domElement);
  planCtl.enableRotate = false;
  planCtl.screenSpacePanning = true;
  planCtl.enableDamping = true;
  planCtl.minZoom = 0.6;
  planCtl.maxZoom = 8;
  planCtl.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
  planCtl.touches = { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_PAN };

  function homeOverview() {
    orbit.target.set(CX, 0, CZ);
    persp.position.set(CX + 24, 44, CZ + 42);
    orbit.update();
  }
  function homePlan() {
    planCtl.target.set(CX, 0, CZ);
    ortho.position.set(CX, 120, CZ);
    ortho.zoom = 1;
    ortho.updateProjectionMatrix();
    planCtl.update();
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h);
    const a = w / h;
    persp.aspect = a; persp.updateProjectionMatrix();
    walkCam.aspect = a; walkCam.updateProjectionMatrix();
    const W = B.x1 - B.x0 + 8, D = B.y1 - B.y0 + 8;
    const half = Math.max(D / 2, W / 2 / a) * 1.08;
    Object.assign(ortho, { left: -half * a, right: half * a, top: half, bottom: -half });
    ortho.updateProjectionMatrix();
    if (visuals) visuals.setSize(w, h, renderer.getPixelRatio());
  }
  window.addEventListener('resize', resize);
  let visuals = null;

  /* ---------- apartment build ---------- */
  let apt = null;
  const doorState = store.get('doors:' + planId, {});
  const pointLights = [];

  function rebuild(wallH) {
    if (apt) {
      scene.remove(apt.root);
      apt.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    apt = buildApartment(plan, M, { wallHeight: wallH });
    apt.wallH = wallH;
    apt.doors.forEach((d) => {
      if (doorState[d.key] !== undefined) d.open = doorState[d.key];
      d.t = d.open ? 1 : 0;
      d.apply(d.t);
    });
    apt.ceiling.visible = mode === 'walk';
    scene.add(apt.root);
    if (!pointLights.length) {
      for (let i = 0; i < 3; i++) {
        const l = new T.PointLight(0xffeedd, 0.38, 20, 2);
        l.visible = false;
        scene.add(l);
        pointLights.push(l);
      }
    }
    lightsAt = '';
    invalidate();
    if (visuals) visuals.onRebuild();
  }

  // Only the three ceiling lights nearest the walker are live, which keeps walk mode fast.
  let lightsAt = '';
  function placeRoomLights() {
    const key = `${Math.round(player.x / 2)}:${Math.round(player.y / 2)}`;
    if (key === lightsAt) return;
    lightsAt = key;
    apt.lights
      .map(([x, y]) => [x, y, (x - player.x) ** 2 + (y - player.y) ** 2])
      .sort((a, b) => a[2] - b[2])
      .slice(0, pointLights.length)
      .forEach(([x, y], i) => pointLights[i].position.set(x, plan.ceiling - 0.7, y));
  }

  function toggleDoor(d) {
    d.open = !d.open;
    doorState[d.key] = d.open;
    store.set('doors:' + planId, doorState);
    toast(`${d.label} ${d.open ? 'opened' : 'closed'}`);
    syncDoorButton();
  }

  function setAllDoors(open) {
    apt.doors.forEach((d) => { d.open = open; doorState[d.key] = open; });
    store.set('doors:' + planId, doorState);
    syncDoorButton();
  }

  /* ---------- modes ---------- */
  let mode = ['overview', 'plan', 'walk'].includes(params.get('view')) ? params.get('view') : store.get('mode', 'overview');
  let cutaway = store.get('cutaway', true);
  const CUT_H = 4;

  function setMode(m) {
    mode = m;
    store.set('mode', m);
    orbit.enabled = m === 'overview';
    planCtl.enabled = m === 'plan';
    const wantH = m === 'overview' && cutaway ? CUT_H : plan.ceiling;
    if (!apt || apt.wallH !== wantH) rebuild(wantH);
    apt.ceiling.visible = m === 'walk';
    placement.onMode(m);
    invalidate();
    labelLayer.hidden = m === 'walk';
    if (visuals) visuals.onMode(m);
    document.body.dataset.mode = m;
    document.querySelectorAll('.modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    if (m === 'walk') {
      setMeasure(false);
      placeWalker(player.x, player.y, player.yaw);
      vel.x = vel.y = 0;
      lightsAt = '';
    }
    updateHint();
  }

  function setCutaway(v) {
    cutaway = v;
    store.set('cutaway', v);
    document.querySelectorAll('[data-walls]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.walls === 'cut') === v)));
    if (mode === 'overview') rebuild(v ? CUT_H : plan.ceiling);
  }

  const touchy = window.matchMedia('(pointer: coarse)').matches;
  function updateHint() {
    const hints = {
      overview: touchy ? 'Drag to orbit, pinch to zoom, two fingers to pan. Drag furniture to move it. Tap a door to open or close it.'
        : 'Drag to orbit, right-drag to pan, scroll to zoom toward the cursor. Open Furnish (B) to add pieces; drag furniture to move it, R rotates.',
      plan: touchy ? 'Drag to pan, pinch to zoom. Turn on Measure to check clearances.'
        : 'Drag to pan, scroll to zoom toward the cursor. Drag furniture to move it; it snaps flush to walls (hold Alt to stop snapping).',
      walk: touchy ? 'Use the stick to walk and drag anywhere to look. Tap a door to open it.'
        : 'W A S D or arrow keys to walk, drag to look, hold Shift to move faster. Click a door to open it.'
    };
    $('#hint').textContent = hints[mode];
  }

  /* ---------- walking ---------- */
  const EYE = 5.4, RADIUS = 0.85;
  const player = Object.assign({ yaw: 0, pitch: -0.05 }, store.get('player:' + planId, null) || {
    x: plan.spawn.x, y: plan.spawn.y, yaw: { n: 0, e: -Math.PI / 2, s: Math.PI, w: Math.PI / 2 }[plan.spawn.facing] || 0
  });
  const keys = new Set();
  const joy = { x: 0, y: 0 };

  function activeColliders() {
    const list = apt.colliders.slice();
    apt.doors.forEach((d) => { if (d.t < 0.6) list.push(d.collider); });
    return list.concat(placement.colliders());
  }

  function resolve(p) {
    const cols = activeColliders();
    for (let it = 0; it < 4; it++) {
      for (const c of cols) {
        let qx, qy, min;
        if (c.kind === 'seg') {
          const vx = c.bx - c.ax, vy = c.by - c.ay;
          const l2 = vx * vx + vy * vy || 1e-6;
          const k = Math.max(0, Math.min(1, ((p.x - c.ax) * vx + (p.y - c.ay) * vy) / l2));
          qx = c.ax + vx * k; qy = c.ay + vy * k;
          min = c.r + RADIUS;
        } else {
          qx = Math.max(c.x0, Math.min(c.x1, p.x));
          qy = Math.max(c.y0, Math.min(c.y1, p.y));
          min = RADIUS * 0.75;
          if (qx === p.x && qy === p.y) {
            const opts = [[c.x0 - p.x, 0], [c.x1 - p.x, 0], [0, c.y0 - p.y], [0, c.y1 - p.y]];
            opts.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
            qx = p.x + opts[0][0]; qy = p.y + opts[0][1];
            const ox = Math.sign(opts[0][0]), oy = Math.sign(opts[0][1]);
            p.x = qx - ox * min; p.y = qy - oy * min;
            continue;
          }
        }
        const dx = p.x - qx, dy = p.y - qy;
        const d = Math.hypot(dx, dy);
        if (d < min) {
          if (d < 1e-5) { p.x += min; continue; }
          p.x = qx + (dx / d) * min;
          p.y = qy + (dy / d) * min;
        }
      }
    }
    return p;
  }

  function isFree(x, y) {
    const p = resolve({ x, y });
    return Math.hypot(p.x - x, p.y - y) < 0.01;
  }

  function findFree(x, y) {
    if (isFree(x, y)) return [x, y];
    for (let r = 0.5; r < 6; r += 0.5) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (isFree(px, py)) return [px, py];
      }
    }
    return [x, y];
  }

  function placeWalker(x, y, yaw) {
    const [fx, fy] = findFree(x, y);
    player.x = fx; player.y = fy;
    if (yaw !== undefined) { player.yaw = yaw; view.yaw = yaw; view.pitch = player.pitch; }
    miniKey = '';
  }

  const vel = { x: 0, y: 0 };
  const view = { yaw: player.yaw, pitch: player.pitch };
  const WALK = 7.5, RUN = 12;
  function stepWalk(dt) {
    let f = 0, s = 0, turn = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD')) s += 1;
    if (keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyQ')) turn += 1;
    if (keys.has('ArrowRight') || keys.has('KeyE')) turn -= 1;
    f += -joy.y; s += joy.x;
    player.yaw += turn * dt * 2.2;
    const top = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK;
    const mag = Math.hypot(f, s);
    let tx = 0, ty = 0;
    if (mag > 0.01) {
      const k = (Math.min(1, mag) / mag) * top;
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      tx = (-sy * f + cy * s) * k;
      ty = (-cy * f - sy * s) * k;
    }
    const ease = 1 - Math.exp(-dt * (mag > 0.01 ? 9 : 14));
    vel.x += (tx - vel.x) * ease;
    vel.y += (ty - vel.y) * ease;
    if (Math.abs(vel.x) + Math.abs(vel.y) > 0.02) {
      const p = resolve({ x: player.x + vel.x * dt, y: player.y + vel.y * dt });
      player.x = p.x; player.y = p.y;
    } else { vel.x = vel.y = 0; }
    const look = 1 - Math.exp(-dt * 24);
    view.yaw += (player.yaw - view.yaw) * look;
    view.pitch += (player.pitch - view.pitch) * look;
    walkCam.position.set(player.x, EYE, player.y);
    walkCam.rotation.y = view.yaw;
    walkCam.rotation.x = view.pitch;
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    if (mode === 'walk' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  /* ---------- joystick (touch) ---------- */
  const joyEl = $('#joystick'), knob = $('#joystick .knob');
  joyEl.addEventListener('pointerdown', (e) => {
    joyEl.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const r = joyEl.getBoundingClientRect();
      let x = (ev.clientX - (r.left + r.width / 2)) / (r.width / 2);
      let y = (ev.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      joy.x = x; joy.y = y;
      knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
    };
    const up = () => {
      joy.x = joy.y = 0;
      knob.style.transform = '';
      joyEl.removeEventListener('pointermove', move);
      joyEl.removeEventListener('pointerup', up);
      joyEl.removeEventListener('pointercancel', up);
    };
    move(e);
    joyEl.addEventListener('pointermove', move);
    joyEl.addEventListener('pointerup', up);
    joyEl.addEventListener('pointercancel', up);
    e.preventDefault();
  });

  /* ---------- pointer: look, click doors, measure ---------- */
  const canvas = renderer.domElement;
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  const floorPlane = new T.Plane(new T.Vector3(0, 1, 0), -0.05);
  let down = null;

  const activeCam = () => (mode === 'walk' ? walkCam : mode === 'plan' ? ortho : persp);
  function setRay(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, activeCam());
  }
  function floorPoint(e) {
    setRay(e);
    const p = new T.Vector3();
    return ray.ray.intersectPlane(floorPlane, p) ? p : null;
  }

  let furnDrag = false;
  stage.addEventListener('pointerdown', (e) => {
    if (mode === 'walk' || measure.on || e.button !== 0) return;
    if (placement.pointerDown(e)) {
      furnDrag = true;
      orbit.enabled = false;
      planCtl.enabled = false;
      canvas.setPointerCapture(e.pointerId);
    }
  }, true);
  function endFurnDrag() {
    placement.pointerUp();
    furnDrag = false;
    orbit.enabled = mode === 'overview';
    planCtl.enabled = mode === 'plan';
  }

  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, id: e.pointerId };
    if (mode === 'walk') canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (furnDrag) { placement.pointerMove(e); return; }
    if (mode === 'walk' && down && down.id === e.pointerId) {
      player.yaw -= (e.clientX - down.lx) * 0.0045;
      player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - (e.clientY - down.ly) * 0.0045));
      down.lx = e.clientX; down.ly = e.clientY;
    }
    if (measure.on && measure.a && !measure.done) {
      const p = floorPoint(e);
      if (p) drawMeasure(measure.a, snap(measure.a, p));
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (furnDrag) { endFurnDrag(); down = null; return; }
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 450;
    down = null;
    if (moved > 6 || !quick) return;
    if (measure.on) { measureClick(e); return; }
    setRay(e);
    const hit = ray.intersectObjects(apt.clickables, false)[0];
    if (hit && hit.object.userData.door) toggleDoor(hit.object.userData.door);
    else placement.deselect();
  });
  canvas.addEventListener('pointercancel', () => { if (furnDrag) endFurnDrag(); down = null; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- zoom toward the cursor, keep the apartment in reach, double-click to fly in ---------- */
  const navCam = () => (mode === 'plan' ? ortho : persp);
  const navCtl = () => (mode === 'plan' ? planCtl : orbit);
  function clampTarget() {
    if (mode === 'walk') return;
    const ctl = navCtl(), cam = navCam(), m = 6;
    const tx = Math.max(B.x0 - m, Math.min(B.x1 + m, ctl.target.x));
    const tz = Math.max(B.y0 - m, Math.min(B.y1 + m, ctl.target.z));
    cam.position.x += tx - ctl.target.x;
    cam.position.z += tz - ctl.target.z;
    ctl.target.x = tx;
    ctl.target.z = tz;
    ctl.target.y = 0;
  }
  orbit.addEventListener('change', () => { if (!tween) clampTarget(); });
  planCtl.addEventListener('change', () => { if (!tween) clampTarget(); });

  let wheelAnchor = null;
  stage.addEventListener('wheel', (e) => {
    wheelAnchor = mode === 'walk' ? null : floorPoint(e);
  }, { capture: true, passive: true });
  stage.addEventListener('wheel', (e) => {
    const before = wheelAnchor;
    wheelAnchor = null;
    if (!before || mode === 'walk') return;
    const cam = navCam(), ctl = navCtl();
    cam.updateMatrixWorld();
    const after = floorPoint(e);
    if (!after) return;
    const dx = before.x - after.x, dz = before.z - after.z;
    cam.position.x += dx; cam.position.z += dz;
    ctl.target.x += dx; ctl.target.z += dz;
    clampTarget();
  }, { passive: true });

  canvas.addEventListener('dblclick', (e) => {
    if (mode === 'walk' || measure.on) return;
    const p = floorPoint(e);
    if (!p) return;
    if (mode === 'plan') {
      const from = [planCtl.target.x, planCtl.target.z, ortho.zoom];
      animateTo(from, [p.x, p.z, Math.min(planCtl.maxZoom, ortho.zoom * 1.8)], ([x, z, zoom]) => {
        planCtl.target.set(x, 0, z);
        ortho.position.set(x, 120, z);
        ortho.zoom = zoom;
        ortho.updateProjectionMatrix();
      });
      return;
    }
    const off = persp.position.clone().sub(orbit.target);
    const dist = Math.max(16, off.length() * 0.55);
    off.normalize().multiplyScalar(dist);
    const from = [orbit.target.x, orbit.target.z, persp.position.x, persp.position.y, persp.position.z];
    animateTo(from, [p.x, p.z, p.x + off.x, Math.max(off.y, 8), p.z + off.z], ([tx, tz, px, py, pz]) => {
      orbit.target.set(tx, 0, tz);
      persp.position.set(px, py, pz);
    });
  });

  /* ---------- measuring ---------- */
  const measure = { on: false, a: null, b: null, done: false, group: new T.Group() };
  scene.add(measure.group);
  const mLabel = $('#measure-label');

  function snap(a, p) {
    const dx = p.x - a.x, dz = p.z - a.z;
    const ang = Math.abs(Math.atan2(dz, dx));
    const tol = 0.07;
    if (ang < tol || Math.abs(ang - Math.PI) < tol) return new T.Vector3(p.x, p.y, a.z);
    if (Math.abs(ang - Math.PI / 2) < tol) return new T.Vector3(a.x, p.y, p.z);
    return p;
  }

  function drawMeasure(a, b) {
    measure.group.clear();
    measure.b = b;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const mk = (w, d, x, z, rot) => {
      const m = new T.Mesh(new T.BoxGeometry(w, 0.04, d), M.measure);
      m.position.set(x, 0.12, z);
      m.rotation.y = rot;
      m.renderOrder = 999;
      measure.group.add(m);
    };
    const rot = -Math.atan2(b.z - a.z, b.x - a.x);
    if (len > 0.01) mk(len, 0.1, (a.x + b.x) / 2, (a.z + b.z) / 2, rot);
    mk(0.08, 0.9, a.x, a.z, rot);
    mk(0.08, 0.9, b.x, b.z, rot);
    mLabel.textContent = fmt(len);
    mLabel.hidden = false;
    measure.mid = new T.Vector3((a.x + b.x) / 2, 0.12, (a.z + b.z) / 2);
    $('#measure-readout').textContent = measure.done ? `Last measurement: ${fmt(len)}. Click to start another.` : 'Click the end point.';
  }

  function measureClick(e) {
    const p = floorPoint(e);
    if (!p) return;
    if (!measure.a || measure.done) {
      measure.a = p; measure.done = false;
      drawMeasure(p, p);
    } else {
      measure.done = true;
      drawMeasure(measure.a, snap(measure.a, p));
    }
  }

  function setMeasure(on) {
    measure.on = on;
    measure.a = measure.b = null;
    measure.done = false;
    measure.group.clear();
    mLabel.hidden = true;
    $('#measure-btn').setAttribute('aria-pressed', String(on));
    $('#measure-readout').hidden = !on;
    $('#measure-readout').textContent = 'Click a start point on the floor. Lines snap straight near 0° and 90°.';
  }

  /* ---------- room labels and list ---------- */
  const labelLayer = $('#labels');
  const roomInfo = plan.rooms.map((r) => {
    const w = r.rect[2] - r.rect[0] - (r.outdoor ? 0.3 : 0.45);
    const d = r.rect[3] - r.rect[1] - (r.outdoor ? 0.3 : 0.45);
    const el = document.createElement('div');
    el.className = 'room-label' + (r.small ? ' small' : '');
    el.innerHTML = `<span class="rl-name"></span>${r.small ? '' : '<span class="rl-dim"></span>'}`;
    el.querySelector('.rl-name').textContent = r.name;
    if (!r.small) el.querySelector('.rl-dim').textContent = `${fmtShort(w)} × ${fmtShort(d)}`;
    labelLayer.appendChild(el);
    return { room: r, el, w, d, cx: (r.rect[0] + r.rect[2]) / 2, cy: (r.rect[1] + r.rect[3]) / 2, v: new T.Vector3() };
  });

  const list = $('#room-list');
  roomInfo.forEach((ri) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<span class="r-name"></span><span class="r-dim"></span>';
    b.querySelector('.r-name').textContent = ri.room.name;
    b.querySelector('.r-dim').textContent = `${fmtShort(ri.w)} × ${fmtShort(ri.d)}`;
    b.addEventListener('click', () => focusRoom(ri));
    li.appendChild(b);
    list.appendChild(li);
  });

  function updateLabels() {
    const cam = activeCam();
    const show = mode !== 'walk';
    labelLayer.hidden = !show;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (show) {
      roomInfo.forEach((ri) => {
        ri.v.set(ri.cx, mode === 'plan' ? 0.2 : 0.4, ri.cy).project(cam);
        const vis = ri.v.z < 1;
        ri.el.style.visibility = vis ? '' : 'hidden';
        ri.el.style.transform = `translate(-50%, -50%) translate(${(ri.v.x * 0.5 + 0.5) * w}px, ${(-ri.v.y * 0.5 + 0.5) * h}px)`;
      });
    }
    if (!mLabel.hidden && measure.mid) {
      const v = measure.mid.clone().project(cam);
      mLabel.style.transform = `translate(-50%, -140%) translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
    }
  }

  /* ---------- camera tweens ---------- */
  let tween = null;
  function animateTo(fromVals, toVals, apply, ms = 650) {
    tween = { t0: performance.now(), ms, fromVals, toVals, apply };
  }
  function stepTween(now) {
    if (!tween) return;
    const k = Math.min(1, (now - tween.t0) / tween.ms);
    const e = reduceMotion ? 1 : 1 - Math.pow(1 - k, 3);
    tween.apply(tween.fromVals.map((v, i) => v + (tween.toVals[i] - v) * e));
    if (k >= 1 || reduceMotion) tween = null;
  }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function focusRoom(ri) {
    if (mode === 'walk') {
      placeWalker(ri.cx, ri.cy);
      return;
    }
    if (mode === 'plan') {
      const a = stage.clientWidth / stage.clientHeight;
      const viewH = (ortho.top - ortho.bottom);
      const z = Math.min(planCtl.maxZoom, Math.max(1, Math.min(viewH / (ri.d + 8), (viewH * a) / (ri.w + 8))));
      const from = [planCtl.target.x, planCtl.target.z, ortho.zoom];
      animateTo(from, [ri.cx, ri.cy, z], ([x, zz, zoom]) => {
        planCtl.target.set(x, 0, zz);
        ortho.position.set(x, 120, zz);
        ortho.zoom = zoom;
        ortho.updateProjectionMatrix();
      });
      return;
    }
    const off = persp.position.clone().sub(orbit.target).normalize();
    const dist = Math.max(ri.w, ri.d) * 2.1 + 10;
    const from = [orbit.target.x, orbit.target.z, persp.position.x, persp.position.y, persp.position.z];
    const to = [ri.cx, ri.cy, ri.cx + off.x * dist, Math.max(off.y * dist, 12), ri.cy + off.z * dist];
    animateTo(from, to, ([tx, tz, px, py, pz]) => {
      orbit.target.set(tx, 0, tz);
      persp.position.set(px, py, pz);
    });
  }

  /* ---------- minimap ---------- */
  const mini = $('#minimap');
  const mctx = mini.getContext('2d');
  const MW = B.x1 - B.x0 + 2, MD = B.y1 - B.y0 + 2;
  function sizeMini() {
    const cssW = mini.clientWidth || 180;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mini.width = cssW * dpr;
    mini.height = (cssW * MD / MW) * dpr;
    mini.style.height = (cssW * MD / MW) + 'px';
  }
  let miniKey = '', miniColors = null;
  const readMiniColors = () => {
    const css = getComputedStyle(document.body);
    miniColors = {};
    ['--mini-floor', '--mini-fixture', '--mini-furniture', '--mini-wall', '--accent'].forEach((k) => (miniColors[k] = css.getPropertyValue(k).trim()));
    miniKey = '';
  };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readMiniColors);
  new MutationObserver(readMiniColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  function drawMini() {
    const key = `${player.x.toFixed(2)},${player.y.toFixed(2)},${view.yaw.toFixed(3)},${mini.width}`;
    if (key === miniKey) return;
    miniKey = key;
    if (!miniColors) readMiniColors();
    const s = mini.width / MW;
    const tx = (x) => (x - B.x0 + 1) * s, ty = (y) => (y - B.y0 + 1) * s;
    const css = { getPropertyValue: (k) => miniColors[k] };
    mctx.clearRect(0, 0, mini.width, mini.height);
    mctx.fillStyle = css.getPropertyValue('--mini-floor').trim();
    mctx.beginPath();
    plan.outline.forEach((p, i) => (i ? mctx.lineTo(tx(p[0]), ty(p[1])) : mctx.moveTo(tx(p[0]), ty(p[1]))));
    mctx.closePath();
    mctx.fill();
    mctx.fillStyle = css.getPropertyValue('--mini-fixture').trim();
    apt.colliders.forEach((c) => { if (c.kind === 'box') mctx.fillRect(tx(c.x0), ty(c.y0), (c.x1 - c.x0) * s, (c.y1 - c.y0) * s); });
    mctx.fillStyle = css.getPropertyValue('--mini-furniture').trim();
    placement.colliders().forEach((c) => mctx.fillRect(tx(c.x0), ty(c.y0), (c.x1 - c.x0) * s, (c.y1 - c.y0) * s));
    mctx.strokeStyle = css.getPropertyValue('--mini-wall').trim();
    mctx.lineCap = 'square';
    apt.colliders.forEach((c) => {
      if (c.kind !== 'seg') return;
      mctx.lineWidth = Math.max(1.5, c.r * 2 * s);
      mctx.beginPath();
      mctx.moveTo(tx(c.ax), ty(c.ay));
      mctx.lineTo(tx(c.bx), ty(c.by));
      mctx.stroke();
    });
    const px = tx(player.x), py = ty(player.y);
    const accent = css.getPropertyValue('--accent').trim();
    const dir = -view.yaw - Math.PI / 2;
    mctx.fillStyle = accent;
    mctx.globalAlpha = 0.25;
    mctx.beginPath();
    mctx.moveTo(px, py);
    mctx.arc(px, py, 7 * s, dir - 0.6, dir + 0.6);
    mctx.closePath();
    mctx.fill();
    mctx.globalAlpha = 1;
    mctx.beginPath();
    mctx.arc(px, py, Math.max(3.5, 0.7 * s), 0, Math.PI * 2);
    mctx.fill();
  }
  mini.addEventListener('click', (e) => {
    const r = mini.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * MW + B.x0 - 1;
    const y = ((e.clientY - r.top) / r.height) * MD + B.y0 - 1;
    placeWalker(x, y);
  });

  /* ---------- UI wiring ---------- */
  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 1600);
  }

  function syncDoorButton() {
    const anyClosed = apt.doors.some((d) => !d.open);
    $('#doors-btn').textContent = anyClosed ? 'Open all doors' : 'Close all doors';
  }

  document.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.querySelectorAll('[data-walls]').forEach((b) => b.addEventListener('click', () => setCutaway(b.dataset.walls === 'cut')));
  $('#measure-btn').addEventListener('click', () => setMeasure(!measure.on));
  $('#doors-btn').addEventListener('click', () => setAllDoors(apt.doors.some((d) => !d.open)));
  $('#reset-btn').addEventListener('click', () => {
    if (mode === 'overview') homeOverview();
    else if (mode === 'plan') homePlan();
    else placeWalker(plan.spawn.x, plan.spawn.y, { n: 0, e: -Math.PI / 2, s: Math.PI, w: Math.PI / 2 }[plan.spawn.facing] || 0);
  });

  $('#plan-name').textContent = plan.name;
  $('#plan-complex').textContent = `${plan.complex} · ${plan.city}`;
  $('#plan-facts').textContent = `${plan.beds} bed · ${plan.baths} bath · ${plan.sqft.toLocaleString()} sq ft`;

  /* ---------- furniture ---------- */
  const placement = initPlacement({
    scene, plan, planId, store, fmt, toast, ray, setRay, floorPoint, invalidate, canvas,
    getMode: () => mode,
    wallColliders: () => apt.colliders,
    viewCenter() {
      const t = mode === 'plan' ? planCtl.target : orbit.target;
      return [Math.max(B.x0 + 3, Math.min(B.x1 - 3, t.x)), Math.max(B.y0 + 3, Math.min(B.y1 - 3, t.z))];
    }
  });

  initCatalogUI({ placement, store, toast, canvas, getMode: () => mode });
  visuals = initVisuals({
    renderer, scene, plan, sun, hemi, fill, pointLights, M, store, invalidate, B,
    cameras: { persp, walkCam, ortho },
    getApt: () => apt,
    getMode: () => mode
  });
  visuals.init(stage.clientWidth, stage.clientHeight, renderer.getPixelRatio());

  /* ---------- loop ---------- */
  resize();
  homeOverview();
  homePlan();
  setMode(mode);
  setCutaway(cutaway);
  sizeMini();
  syncDoorButton();
  window.addEventListener('resize', () => { sizeMini(); miniKey = ''; });

  let last = performance.now(), saveAt = 0;

  // Drops render resolution a step when frames run slow, and restores it when there's headroom.
  const maxRatio = Math.min(window.devicePixelRatio || 1, 2);
  let ratio = maxRatio, perfT0 = performance.now(), perfFrames = 0, perfSum = 0;
  function adaptResolution(now, dt) {
    perfFrames++; perfSum += dt;
    if (now - perfT0 < 1500) return;
    const avg = perfSum / perfFrames;
    perfT0 = now; perfFrames = 0; perfSum = 0;
    let next = ratio;
    if (avg > 1 / 45 && ratio > 1) next = Math.max(1, ratio - 0.25);
    else if (avg < 1 / 58 && ratio < maxRatio) next = Math.min(maxRatio, ratio + 0.25);
    if (next !== ratio) {
      ratio = next;
      renderer.setPixelRatio(ratio);
      renderer.setSize(stage.clientWidth, stage.clientHeight);
      visuals.setSize(stage.clientWidth, stage.clientHeight, ratio);
    }
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepTween(now);
    apt.doors.forEach((d) => {
      const target = d.open ? 1 : 0;
      if (d.t !== target) {
        d.t = reduceMotion ? target : target > d.t ? Math.min(1, d.t + dt * 2.2) : Math.max(0, d.t - dt * 2.2);
        d.apply(d.t);
        invalidate();
      }
    });
    if (mode === 'walk') {
      stepWalk(dt);
      placeRoomLights();
      drawMini();
      if (now > saveAt) { store.set('player:' + planId, { x: player.x, y: player.y, yaw: player.yaw }); saveAt = now + 1500; }
    } else if (mode === 'plan') planCtl.update();
    else orbit.update();
    if (measure.on || mode !== 'walk') updateLabels();
    placement.update(activeCam(), stage.clientWidth, stage.clientHeight);
    if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    visuals.render(activeCam(), dt, now);
    adaptResolution(now, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  const startRoom = roomInfo.find((ri) => ri.room.id === params.get('room'));
  if (startRoom) focusRoom(startRoom);

  // Shared handle for upcoming modules (furniture catalog, placement, saved layouts).
  window.APT = { plan, scene, materials: M, get build() { return apt; }, cameras: { persp, ortho, walkCam }, fmt, placement, get visuals() { return visuals; } };
})();
