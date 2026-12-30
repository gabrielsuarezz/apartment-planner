/* The 3D engine: views, walk mode, doors, measuring, labels and the minimap. It draws
   whatever the store describes and can swap floor plans while running. */
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildApartment, buildSurroundings } from './builder.js';
import type { Apartment, Door } from './builder.js';
import { buildMaterials } from './materials.js';
import { createOutline } from './outline';
import { createLampPool } from './lamps';
import { createPlacement } from './placement';
import type { Cue, PointerLike } from './placement';
import { sound } from './sound';
import { queueThumbnails } from './thumbnails';
import type { ThumbRequest } from './thumbnails';
import { initVisuals } from './visuals.js';
import { buildKey, specFor } from '../model/catalog';
import type { Collider } from '../model/layout';
import { nearestLamps } from '../model/lighting';
import type { LampLight } from '../model/lighting';
import { CLOSE, floorPoints, hiddenShare } from '../model/cutaway';
import { FACING_YAW, planBounds, roomAt, roomCenter, roomInterior } from '../model/plan';
import type { Bounds, Mode, Plan, Room, WallMode } from '../model/types';
import { fmt, fmtShort } from '../model/units';
import { actions, currentPlan, getState, store } from '../store';
import { prefs, urlOption } from '../store/prefs';

export interface EngineEls {
  stage: HTMLElement;
  labels: HTMLElement;
  clearLabels: HTMLElement;
  measureLabel: HTMLElement;
  minimap: HTMLCanvasElement;
  /** The graphics card dropped the 3D context (a driver reset, or too many open 3D pages). */
  onContextLost?: () => void;
  /** The browser gave the context back. The engine should then be built again. */
  onContextRestored?: () => void;
}

export type Engine = ReturnType<typeof createEngine>;

interface RoomInfo { room: Room; el: HTMLElement; w: number; d: number; cx: number; cy: number; v: T.Vector3 }

const CUT_H = 4;
const EYE = 5.4, RADIUS = 0.85;
const WALK = 7.5, RUN = 12;

export function createEngine(els: EngineEls) {
  const ac = new AbortController();
  const signal = ac.signal;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const on = (target: EventTarget, type: string, fn: (e: any) => void, opts: AddEventListenerOptions = {}) =>
    target.addEventListener(type, fn as EventListener, { ...opts, signal });
  const stage = els.stage;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- renderer and scene ---------- */
  // On a laptop with two graphics chips, Chrome hands WebGL the low-power one unless asked.
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // Which chip is drawing. After a graphics driver crash, or with hardware acceleration turned
  // off, Chrome draws on the processor instead (SwiftShader), which is many times slower; the
  // effects then stay off and the app says how to get the graphics card back.
  const gpu = (() => {
    let name = '';
    try {
      const gl = renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    } catch {
      // unknown is treated as hardware
    }
    // ?gpu=software or ?gpu=hardware decides it instead. Test runs (?fresh=1) draw on the processor
    // in headless Chrome but should look like the real thing, so they count as hardware.
    const forced = urlOption('gpu');
    const software = forced ? forced === 'software' : !urlOption('fresh') && /swiftshader|software|llvmpipe|basic render/i.test(name);
    return { name, software };
  })();
  const effectsOn = (hq: boolean): boolean => hq && !gpu.software;
  renderer.setPixelRatio(gpu.software ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let shadowDirty = true;
  // Frames are drawn only while something changes: the camera moves, a piece or door animates,
  // the store changes, or for a moment after any input. A still view costs nothing, which keeps
  // the graphics card free for the browser's other tabs instead of redrawing the same picture
  // at the screen's full refresh rate.
  let wakeUntil = 0;
  const wake = (ms = 1000): void => { wakeUntil = Math.max(wakeUntil, performance.now() + ms); };
  const invalidate = () => { shadowDirty = true; wake(); };
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  stage.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  // A lost context leaves a blank canvas while the labels keep moving. Ask for it back, stop
  // drawing until then, and let the app rebuild everything once it returns.
  let contextLost = false;
  on(canvas, 'webglcontextlost', (e: Event) => {
    e.preventDefault();
    contextLost = true;
    els.onContextLost?.();
  });
  on(canvas, 'webglcontextrestored', () => els.onContextRestored?.());
  const outline = createOutline(renderer);
  sound.setMuted(!getState().sound);
  const playCue = (name: Cue | 'door'): void => sound.play(name);

  const scene = new T.Scene();
  scene.fog = new T.Fog(0xdde8ec, 220, 520);

  let plan: Plan = currentPlan();
  let B: Bounds = planBounds(plan);
  let CX = (B.x0 + B.x1) / 2, CZ = (B.y0 + B.y1) / 2;

  const hemi = new T.HemisphereLight(0xe8f1f6, 0xb4a48c, 0.38);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff0d8, 1.15);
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
  const pointLights: T.PointLight[] = [];
  for (let i = 0; i < 3; i++) {
    // Linear falloff (decay 1) spreads a ceiling light across a room the way the eye expects
    // from a fixture with a diffuser; true inverse-square leaves the far walls too dark.
    const l = new T.PointLight(0xffeedd, 0.38, 20, 1);
    l.visible = false;
    scene.add(l);
    pointLights.push(l);
  }

  const M = buildMaterials();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  (Object.values(M.floor) as T.MeshStandardMaterial[]).concat([M.granite, M.grass]).forEach((m) => {
    if (m.map) { m.map.anisotropy = maxAniso; m.map.needsUpdate = true; }
  });

  /* ---------- cameras and controls ---------- */
  const persp = new T.PerspectiveCamera(40, 1, 1.2, 520);
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
  const walkCam = new T.PerspectiveCamera(72, 1, 0.08, 420);
  walkCam.rotation.order = 'YXZ';

  const orbit = new OrbitControls(persp, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.08;
  orbit.maxPolarAngle = 1.42;
  orbit.minDistance = 6;
  orbit.maxDistance = 120;
  orbit.rotateSpeed = 0.7;
  orbit.zoomSpeed = 0.9;

  ortho.up.set(0, 0, -1);
  const planCtl = new OrbitControls(ortho, canvas);
  planCtl.enableRotate = false;
  planCtl.screenSpacePanning = true;
  planCtl.enableDamping = true;
  planCtl.minZoom = 0.6;
  planCtl.maxZoom = 8;
  planCtl.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
  planCtl.touches = { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_PAN };

  function homeOverview(): void {
    orbit.target.set(CX, 0, CZ);
    persp.position.set(CX + 24, 44, CZ + 42);
    orbit.update();
  }
  function homePlan(): void {
    planCtl.target.set(CX, 0, CZ);
    ortho.position.set(CX, 120, CZ);
    ortho.zoom = 1;
    ortho.updateProjectionMatrix();
    planCtl.update();
  }

  let mode: Mode = getState().mode;
  let wallMode: WallMode = getState().walls;
  const activeCam = (): T.Camera => (mode === 'walk' ? walkCam : mode === 'plan' ? ortho : persp);

  function resize(): void {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h);
    const a = w / h;
    persp.aspect = a; persp.updateProjectionMatrix();
    walkCam.aspect = a; walkCam.updateProjectionMatrix();
    const W = B.x1 - B.x0 + 8, D = B.y1 - B.y0 + 8;
    const half = Math.max(D / 2, W / 2 / a) * 1.08;
    Object.assign(ortho, { left: -half * a, right: half * a, top: half, bottom: -half });
    ortho.updateProjectionMatrix();
    visuals.setSize(w, h, renderer.getPixelRatio());
    outline.setSize(w, h, renderer.getPixelRatio());
  }

  /* ---------- apartment build ---------- */
  let apt!: Apartment;
  let built = false;
  let surround: T.Group | null = null;
  let doorState: Record<string, boolean> = {};

  function rebuild(): void {
    if (built) {
      scene.remove(apt.root);
      apt.root.traverse((o) => { const g = (o as T.Mesh).geometry; if (g) g.dispose(); });
    }
    apt = buildApartment(plan, M, { cutHeight: CUT_H });
    built = true;
    apt.doors.forEach((d) => {
      if (doorState[d.key] !== undefined) d.open = doorState[d.key];
      d.t = d.open ? 1 : 0;
      d.apply(d.t);
    });
    apt.ceiling.visible = mode === 'walk';
    scene.add(apt.root);
    applyWalls();
    lightsAt = '';
    miniKey = '';
    invalidate();
    visuals.onRebuild();
    placement.refresh();
    syncDoors();
  }

  /* Walls stand at full height when walking and in the plan view. In the 3D view they follow
     the setting: all up, all cut low, or cutaway. There an outside wall is up only while the
     camera sees its room side. Inside walls are low from afar; up close they stand too, except
     the ones that would hide the room being looked at (see model/cutaway.ts).
     Upper cabinets and the like hide with a cut wall, and in the plan view, which looks down
     on the counters the way a drawn floor plan does. */
  function applyWalls(glide = false): void {
    if (!built) return;
    let changed: boolean;
    if (mode !== 'overview' || wallMode === 'up') changed = apt.setWalls(() => true, mode !== 'plan', glide);
    else if (wallMode === 'down') changed = apt.setWalls(() => false, true, glide);
    else {
      const cx = persp.position.x, cy = persp.position.z;
      const eye = { x: cx, y: cy, z: persp.position.y };
      const far = persp.position.distanceTo(orbit.target);
      const room = far < CLOSE ? roomAt(plan, orbit.target.x, orbit.target.z) : null;
      const floor = room ? floorPoints(plan, room) : [];
      const lx = orbit.target.x - cx, lz = orbit.target.z - cy, ll = Math.hypot(lx, lz) || 1;
      changed = apt.setWalls((w) => {
        if (!w.ext || !w.out) {
          if (!room) return false;
          // a wall on the camera's side of the room stands in the foreground even when it hides little
          const ahead = ((w.mid[0] - orbit.target.x) * lx + (w.mid[1] - orbit.target.z) * lz) / ll;
          if (ahead < (w.up ? -4 : -3)) return false;
          const hidden = hiddenShare(w.a, w.b, plan.ceiling, eye, floor);
          return w.up ? hidden < 0.1 : hidden < 0.03;
        }
        const dx = cx - w.mid[0], dy = cy - w.mid[1];
        // how squarely the camera faces the wall's outdoor side: 1 head-on, 0 edge-on, below 0 from indoors
        const facing = ((dx * w.n[0] + dy * w.n[1]) * w.out) / (Math.hypot(dx, dy) || 1);
        // a little slack either way stops a wall flickering while the view turns past edge-on
        return w.up ? facing < 0.1 : facing < -0.04;
      }, true, glide);
    }
    if (changed) invalidate();
  }

  /** False for a door leaf belonging to the hidden copy of its wall. */
  function shown(o: T.Object3D | null): boolean {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  // Only the three ceiling lights nearest the walker are live, which keeps walk mode fast.
  let lightsAt = '';
  function placeRoomLights(): void {
    const key = `${Math.round(player.x / 2)}:${Math.round(player.y / 2)}`;
    if (key === lightsAt) return;
    lightsAt = key;
    apt.lights
      .map(([x, y, z]) => [x, y, z, (x - player.x) ** 2 + (y - player.y) ** 2])
      .sort((a, b) => a[3] - b[3])
      .slice(0, pointLights.length)
      .forEach(([x, y, z], i) => pointLights[i].position.set(x, z, y));
  }

  const syncDoors = () => actions.setAnyDoorClosed(apt.doors.some((d) => !d.open));

  function toggleDoor(d: Door): void {
    d.open = !d.open;
    doorState[d.key] = d.open;
    prefs.set('doors:' + plan.id, doorState);
    actions.toast(`${d.label} ${d.open ? 'opened' : 'closed'}`);
    playCue('door');
    syncDoors();
  }

  function setAllDoors(open: boolean): void {
    apt.doors.forEach((d) => { d.open = open; doorState[d.key] = open; });
    prefs.set('doors:' + plan.id, doorState);
    syncDoors();
  }

  /* ---------- modes ---------- */
  function applyMode(m: Mode): void {
    mode = m;
    orbit.enabled = m === 'overview';
    planCtl.enabled = m === 'plan';
    if (m !== 'walk' && document.pointerLockElement === canvas) document.exitPointerLock();
    placement.hover(null);
    canvas.style.cursor = '';
    if (!built) rebuild();
    applyWalls();
    apt.ceiling.visible = m === 'walk';
    invalidate();
    els.labels.hidden = m === 'walk';
    visuals.onMode(m);
    if (m === 'walk') {
      placeWalker(player.x, player.y, player.yaw);
      vel.x = vel.y = 0;
      lightsAt = '';
    }
  }

  /* ---------- walking ---------- */
  interface Player { x: number; y: number; yaw: number; pitch: number }
  const loadPlayer = (): Player => Object.assign({ yaw: 0, pitch: -0.05 }, prefs.get<Partial<Player> | null>('player:' + plan.id, null) || {
    x: plan.spawn.x, y: plan.spawn.y, yaw: FACING_YAW[plan.spawn.facing] || 0
  }) as Player;
  let player = loadPlayer();
  const keys = new Set<string>();
  const joy = { x: 0, y: 0 };
  const vel = { x: 0, y: 0 };
  const view = { yaw: player.yaw, pitch: player.pitch };

  function activeColliders(): Collider[] {
    const list = apt.colliders.slice();
    apt.doors.forEach((d) => { if (d.t < 0.6) list.push(d.collider); });
    return list.concat(placement.colliders());
  }

  function resolve(p: { x: number; y: number }): { x: number; y: number } {
    const cols = activeColliders();
    for (let it = 0; it < 4; it++) {
      for (const c of cols) {
        let qx: number, qy: number, min: number;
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

  function isFree(x: number, y: number): boolean {
    const p = resolve({ x, y });
    return Math.hypot(p.x - x, p.y - y) < 0.01;
  }

  function findFree(x: number, y: number): [number, number] {
    if (isFree(x, y)) return [x, y];
    for (let r = 0.5; r < 6; r += 0.5) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (isFree(px, py)) return [px, py];
      }
    }
    return [x, y];
  }

  function placeWalker(x: number, y: number, yaw?: number): void {
    const [fx, fy] = findFree(x, y);
    player.x = fx; player.y = fy;
    if (yaw !== undefined) { player.yaw = yaw; view.yaw = yaw; view.pitch = player.pitch; }
    miniKey = '';
  }

  function stepWalk(dt: number): void {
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

  const typing = (e: Event): boolean => {
    const t = e.target as HTMLElement | null;
    return !!(t && t.closest && t.closest('input, textarea, select'));
  };
  on(window, 'keydown', (e: KeyboardEvent) => {
    if (typing(e)) return;
    if (mode === 'walk' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && mode !== 'walk') actions.setTrayOpen(!getState().trayOpen);
  });
  on(window, 'keyup', (e: KeyboardEvent) => keys.delete(e.code));
  on(window, 'blur', () => keys.clear());

  /* ---------- pointer: look, click doors, measure ---------- */
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  const floorPlane = new T.Plane(new T.Vector3(0, 1, 0), -0.05);
  let down: { x: number; y: number; t: number; lx: number; ly: number; id: number } | null = null;

  function setRay(e: PointerLike): void {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, activeCam());
  }
  /** Where the pointer's ray meets a level plane `height` feet up (just above the floor by default). */
  function floorPoint(e: PointerLike, height = 0.05): T.Vector3 | null {
    setRay(e);
    floorPlane.constant = -height;
    const p = new T.Vector3();
    return ray.ray.intersectPlane(floorPlane, p) ? p : null;
  }

  const placement = createPlacement({
    scene, canvas, ray, setRay, floorPoint, invalidate, signal,
    labelLayer: els.clearLabels,
    getMode: () => mode,
    wallColliders: () => (built ? apt.colliders : []),
    cue: (name) => playCue(name),
    viewCenter() {
      const t = mode === 'plan' ? planCtl.target : orbit.target;
      return [Math.max(B.x0 + 3, Math.min(B.x1 - 3, t.x)), Math.max(B.y0 + 3, Math.min(B.y1 - 3, t.z))];
    }
  });
  // room presets are checked against the same walls and built-ins
  actions.setColliderSource(() => (built ? apt.colliders : []));

  const visuals = initVisuals({
    renderer, scene, plan, B, sun, hemi, fill, pointLights, M, invalidate,
    light: getState().light,
    hq: effectsOn(getState().hq),
    cameras: { persp, walkCam, ortho },
    getApt: () => (built ? apt : null),
    getMode: () => mode
  });

  let furnDrag = false;
  // Shift-drag on empty floor draws a box that picks the pieces inside it
  let boxing = false;
  on(stage, 'pointerdown', (e: PointerEvent) => {
    if (mode === 'walk' || measure.on || e.button !== 0) return;
    if (placement.pointerDown(e)) {
      furnDrag = true;
      orbit.enabled = false;
      planCtl.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    } else if (e.shiftKey && !getState().placing && !getState().group) {
      boxing = true;
      orbit.enabled = false;
      planCtl.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      placement.boxStart(e);
    }
  }, { capture: true });
  function endFurnDrag(): void {
    placement.pointerUp();
    furnDrag = false;
    orbit.enabled = mode === 'overview';
    planCtl.enabled = mode === 'plan';
    canvas.style.cursor = '';
  }
  function endBox(pick: boolean): void {
    if (pick) placement.boxEnd();
    else placement.boxCancel();
    boxing = false;
    orbit.enabled = mode === 'overview';
    planCtl.enabled = mode === 'plan';
  }

  /* Walking with a mouse: a click hands the mouse to the view for looking around, until Esc.
     Touch, and browsers that refuse, keep drag-to-look. */
  const canLock = typeof canvas.requestPointerLock === 'function' && !window.matchMedia('(pointer: coarse)').matches;
  let lockRefused = false;
  let lockClick = false;
  const looking = (): boolean => document.pointerLockElement === canvas;
  function lockPointer(): void {
    try {
      const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (r && typeof r.catch === 'function') r.catch(() => { lockRefused = true; });
    } catch {
      lockRefused = true;
    }
  }
  const LOOK = 0.0022;

  on(canvas, 'pointerdown', (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, id: e.pointerId };
    lockClick = false;
    if (mode !== 'walk' || looking()) return;
    if (canLock && !lockRefused && e.pointerType === 'mouse' && e.button === 0) {
      // this click only takes the mouse; it does not also open a door
      lockClick = true;
      lockPointer();
      return;
    }
    // keep drag-to-look going when the pointer strays off the canvas
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the browser may refuse; looking still works */ }
  });
  on(canvas, 'pointermove', (e: PointerEvent) => {
    if (furnDrag) { placement.pointerMove(e); return; }
    if (boxing) { placement.boxMove(e); return; }
    if (mode === 'walk') {
      if (looking()) {
        player.yaw -= e.movementX * LOOK;
        player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - e.movementY * LOOK));
      } else if (down && down.id === e.pointerId) {
        player.yaw -= (e.clientX - down.lx) * 0.0045;
        player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - (e.clientY - down.ly) * 0.0045));
        down.lx = e.clientX; down.ly = e.clientY;
      }
    } else if (!down && !measure.on && e.pointerType === 'mouse') {
      canvas.style.cursor = placement.hover(e) ? 'grab' : '';
    }
    if (measure.on && measure.a && !measure.done) {
      const p = floorPoint(e);
      if (p) drawMeasure(measure.a, snap(measure.a, p));
    }
  });
  on(canvas, 'pointerleave', () => {
    if (furnDrag) return;
    placement.hover(null);
    canvas.style.cursor = '';
  });
  on(canvas, 'pointerup', (e: PointerEvent) => {
    if (furnDrag) { endFurnDrag(); down = null; return; }
    if (boxing) { endBox(true); down = null; return; }
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 450;
    down = null;
    if (moved > 6 || !quick || lockClick) return;
    if (measure.on) { measureClick(e); return; }
    // while the view has the mouse, clicks act on whatever is under the crosshair
    if (looking()) {
      const r = canvas.getBoundingClientRect();
      setRay({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
    } else setRay(e);
    const hit = ray.intersectObjects(apt.clickables, false).find((h) => shown(h.object));
    if (hit && hit.object.userData.door) toggleDoor(hit.object.userData.door as Door);
    else placement.deselect();
  });
  on(canvas, 'pointercancel', () => {
    if (furnDrag) endFurnDrag();
    if (boxing) endBox(false);
    down = null;
  });
  on(canvas, 'contextmenu', (e: Event) => e.preventDefault());
  on(window, 'contextmenu', (e: Event) => {
    if (getState().placing) { e.preventDefault(); actions.cancelPlacing(); }
  });

  /* ---------- zoom toward the cursor, keep the apartment in reach, double-click to fly in ---------- */
  const navCam = () => (mode === 'plan' ? ortho : persp);
  const navCtl = () => (mode === 'plan' ? planCtl : orbit);
  function clampTarget(): void {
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
  orbit.addEventListener('change', () => {
    if (!tween) clampTarget();
    if (wallMode === 'auto') applyWalls(!reduceMotion);
  });
  planCtl.addEventListener('change', () => { if (!tween) clampTarget(); });

  let wheelAnchor: T.Vector3 | null = null;
  on(stage, 'wheel', (e: WheelEvent) => {
    wheelAnchor = mode === 'walk' ? null : floorPoint(e);
  }, { capture: true, passive: true });
  on(stage, 'wheel', (e: WheelEvent) => {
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

  on(canvas, 'dblclick', (e: MouseEvent) => {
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
  const measure: { on: boolean; a: T.Vector3 | null; b: T.Vector3 | null; done: boolean; group: T.Group; mid: T.Vector3 | null } =
    { on: false, a: null, b: null, done: false, group: new T.Group(), mid: null };
  scene.add(measure.group);
  const mLabel = els.measureLabel;
  const clearGroup = (g: T.Group) => g.children.slice().forEach((c) => { g.remove(c); (c as T.Mesh).geometry.dispose(); });

  function snap(a: T.Vector3, p: T.Vector3): T.Vector3 {
    const dx = p.x - a.x, dz = p.z - a.z;
    const ang = Math.abs(Math.atan2(dz, dx));
    const tol = 0.07;
    if (ang < tol || Math.abs(ang - Math.PI) < tol) return new T.Vector3(p.x, p.y, a.z);
    if (Math.abs(ang - Math.PI / 2) < tol) return new T.Vector3(a.x, p.y, p.z);
    return p;
  }

  function drawMeasure(a: T.Vector3, b: T.Vector3): void {
    clearGroup(measure.group);
    measure.b = b;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const mk = (w: number, d: number, x: number, z: number, rot: number) => {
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
    actions.setMeasureText(measure.done ? `Last measurement: ${fmt(len)}. Click to start another.` : 'Click the end point.');
  }

  function measureClick(e: PointerLike): void {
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

  function setMeasure(v: boolean): void {
    measure.on = v;
    measure.a = measure.b = null;
    measure.done = false;
    clearGroup(measure.group);
    mLabel.hidden = true;
  }

  /* ---------- room labels ---------- */
  let roomInfo: RoomInfo[] = [];
  function buildRoomLabels(): void {
    els.labels.textContent = '';
    roomInfo = plan.rooms.map((r) => {
      const { w, d } = roomInterior(r);
      const c = roomCenter(r);
      const el = document.createElement('div');
      el.className = 'room-label' + (r.small ? ' small' : '');
      const name = document.createElement('span');
      name.className = 'rl-name';
      name.textContent = r.name;
      el.appendChild(name);
      if (!r.small) {
        const dim = document.createElement('span');
        dim.className = 'rl-dim';
        dim.textContent = `${fmtShort(w)} × ${fmtShort(d)}`;
        el.appendChild(dim);
      }
      els.labels.appendChild(el);
      return { room: r, el, w, d, cx: c.x, cy: c.y, v: new T.Vector3() };
    });
  }

  function updateLabels(): void {
    const cam = activeCam();
    const show = mode !== 'walk';
    els.labels.hidden = !show;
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
  let tween: { t0: number; ms: number; fromVals: number[]; toVals: number[]; apply: (v: number[]) => void } | null = null;
  function animateTo(fromVals: number[], toVals: number[], apply: (v: number[]) => void, ms = 650): void {
    tween = { t0: performance.now(), ms, fromVals, toVals, apply };
  }
  function stepTween(now: number): void {
    if (!tween) return;
    const tw = tween;
    const k = Math.min(1, (now - tw.t0) / tw.ms);
    const e = reduceMotion ? 1 : 1 - Math.pow(1 - k, 3);
    tw.apply(tw.fromVals.map((v, i) => v + (tw.toVals[i] - v) * e));
    if (k >= 1 || reduceMotion) tween = null;
  }

  function focusRoom(roomId: string): void {
    const ri = roomInfo.find((r) => r.room.id === roomId);
    if (!ri) return;
    if (mode === 'walk') {
      placeWalker(ri.cx, ri.cy);
      return;
    }
    if (mode === 'plan') {
      const a = stage.clientWidth / stage.clientHeight;
      const viewH = ortho.top - ortho.bottom;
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
  const mini = els.minimap;
  const mctx = mini.getContext('2d')!;
  let MW = 1, MD = 1;
  function sizeMini(): void {
    MW = B.x1 - B.x0 + 2;
    MD = B.y1 - B.y0 + 2;
    const cssW = mini.clientWidth || 180;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mini.width = cssW * dpr;
    mini.height = (cssW * MD / MW) * dpr;
    mini.style.height = (cssW * MD / MW) + 'px';
    miniKey = '';
  }
  let miniKey = '';
  let miniColors: Record<string, string> | null = null;
  const readMiniColors = () => {
    const css = getComputedStyle(document.body);
    miniColors = {};
    ['--mini-floor', '--mini-fixture', '--mini-furniture', '--mini-wall', '--accent'].forEach((k) => (miniColors![k] = css.getPropertyValue(k).trim()));
    miniKey = '';
  };
  on(window.matchMedia('(prefers-color-scheme: dark)'), 'change', readMiniColors);
  const themeWatch = new MutationObserver(readMiniColors);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function drawMini(): void {
    if (!mini.width) sizeMini();
    const key = `${player.x.toFixed(2)},${player.y.toFixed(2)},${view.yaw.toFixed(3)},${mini.width}`;
    if (key === miniKey) return;
    miniKey = key;
    if (!miniColors) readMiniColors();
    const col = miniColors!;
    const s = mini.width / MW;
    const tx = (x: number) => (x - B.x0 + 1) * s, ty = (y: number) => (y - B.y0 + 1) * s;
    mctx.clearRect(0, 0, mini.width, mini.height);
    mctx.fillStyle = col['--mini-floor'];
    mctx.beginPath();
    plan.outline.forEach((p, i) => (i ? mctx.lineTo(tx(p[0]), ty(p[1])) : mctx.moveTo(tx(p[0]), ty(p[1]))));
    mctx.closePath();
    mctx.fill();
    mctx.fillStyle = col['--mini-fixture'];
    apt.colliders.forEach((c) => { if (c.kind === 'box') mctx.fillRect(tx(c.x0), ty(c.y0), (c.x1 - c.x0) * s, (c.y1 - c.y0) * s); });
    mctx.fillStyle = col['--mini-furniture'];
    placement.colliders().forEach((c) => { if (c.kind === 'box') mctx.fillRect(tx(c.x0), ty(c.y0), (c.x1 - c.x0) * s, (c.y1 - c.y0) * s); });
    mctx.strokeStyle = col['--mini-wall'];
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
    const dir = -view.yaw - Math.PI / 2;
    mctx.fillStyle = col['--accent'];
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
  on(mini, 'click', (e: MouseEvent) => {
    const r = mini.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * MW + B.x0 - 1;
    const y = ((e.clientY - r.top) / r.height) * MD + B.y0 - 1;
    placeWalker(x, y);
  });

  /* ---------- mounting a plan ---------- */
  function mountPlan(): void {
    plan = currentPlan();
    B = planBounds(plan);
    CX = (B.x0 + B.x1) / 2;
    CZ = (B.y0 + B.y1) / 2;
    if (surround) {
      scene.remove(surround);
      surround.userData.dispose();
    }
    surround = buildSurroundings(plan, M);
    scene.add(surround);
    doorState = prefs.get<Record<string, boolean>>('doors:' + plan.id, {});
    player = loadPlayer();
    view.yaw = player.yaw;
    view.pitch = player.pitch;
    vel.x = vel.y = 0;
    tween = null;
    setMeasure(false);
    buildRoomLabels();
    resize();
    homeOverview();
    homePlan();
    sizeMini();
    visuals.setPlan(plan, B);
    visuals.applyPreset(getState().light);
    rebuild();
  }

  /* ---------- store wiring ---------- */
  const unsubscribe = store.subscribe((s, prev) => {
    if (s.planId !== prev.planId) {
      mode = s.mode;
      wallMode = s.walls;
      mountPlan();
      applyMode(s.mode);
    } else {
      if (s.walls !== prev.walls) {
        wallMode = s.walls;
        applyWalls();
      }
      if (s.mode !== prev.mode) applyMode(s.mode);
    }
    if (s.light !== prev.light) visuals.applyPreset(s.light);
    if (s.hq !== prev.hq) visuals.setQuality(effectsOn(s.hq));
    if (s.sound !== prev.sound) sound.setMuted(!s.sound);
    if (s.measureOn !== prev.measureOn) setMeasure(s.measureOn);
    if (s.layouts !== prev.layouts || s.layoutId !== prev.layoutId || s.items !== prev.items || s.planId !== prev.planId) lampSources = null;
  });

  /* ---------- lamps at night ---------- */
  // Floor and table lamps and pendants light up at night. Only the few nearest the view (or the
  // walker) get a real light; the pool is sized by quality, 6 in HD and 3 otherwise.
  const lampPool = createLampPool(scene, 6);
  let lampSources: LampLight[] | null = null;
  let lampKey = '';
  function updateLamps(): void {
    const s = getState();
    const night = s.light === 'night';
    if (lampPool.setLive(night ? (effectsOn(s.hq) ? 6 : 3) : 0)) lampKey = '';
    if (!night) return;
    if (!lampSources) {
      lampSources = placement.lampLights();
      lampKey = '';
    }
    const t = mode === 'walk' ? { x: player.x, z: player.y } : mode === 'plan' ? planCtl.target : orbit.target;
    const key = `${Math.round(t.x / 2)}:${Math.round(t.z / 2)}:${lampPool.live}`;
    if (key === lampKey) return;
    lampKey = key;
    lampPool.assign(nearestLamps(lampSources, t.x, t.z, lampPool.live));
    invalidate();
  }

  /* ---------- loop ---------- */
  visuals.init(stage.clientWidth || 1, stage.clientHeight || 1, renderer.getPixelRatio());
  mountPlan();
  applyMode(mode);
  on(window, 'resize', () => { resize(); sizeMini(); wake(); });
  const sizeWatch = new ResizeObserver(() => { resize(); sizeMini(); wake(); });
  sizeWatch.observe(stage);

  let last = performance.now(), saveAt = 0, raf = 0;

  // What wakes the drawing: any input on the page, any change in the store, and a resize.
  ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'keyup', 'touchmove'].forEach((type) =>
    on(window, type, () => wake(), { capture: true, passive: true }));
  const wakeOnChange = store.subscribe(() => wake());
  // The camera is compared with the last drawn frame, so orbit easing, walking and camera moves
  // keep drawing until they settle.
  const seenView = new T.Matrix4(), seenProj = new T.Matrix4();
  let seenCam: T.Camera | null = null, drawnAt = 0, drewLast = false;
  function needsDraw(now: number): boolean {
    const cam = activeCam();
    cam.updateMatrixWorld();
    const moved = cam !== seenCam || !cam.matrixWorld.equals(seenView) || !cam.projectionMatrix.equals(seenProj);
    seenCam = cam;
    seenView.copy(cam.matrixWorld);
    seenProj.copy(cam.projectionMatrix);
    // Standing still while walking, the light shafts drift, which 30 frames a second carries. A
    // slow heartbeat catches anything that changes without saying so (a texture finishing loading).
    return moved || now < wakeUntil || now - drawnAt > (mode === 'walk' ? 33 : 1000);
  }

  // Drops render resolution a step when frames run slow, and restores it when there's headroom.
  // Only back-to-back drawn frames count, since a pause in drawing is not a slow frame.
  const maxRatio = gpu.software ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  let ratio = maxRatio, perfT0 = performance.now(), perfFrames = 0, perfSum = 0;
  function adaptResolution(now: number, dt: number): void {
    if (!drewLast) { perfT0 = now; perfFrames = 0; perfSum = 0; return; }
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
      outline.setSize(stage.clientWidth, stage.clientHeight, ratio);
    }
  }

  function frame(now: number): void {
    if (contextLost) { raf = requestAnimationFrame(frame); return; }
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
    if (apt.stepWalls(dt)) invalidate();
    if (mode === 'walk') {
      stepWalk(dt);
      placeRoomLights();
      drawMini();
      if (now > saveAt) { prefs.set('player:' + plan.id, { x: player.x, y: player.y, yaw: player.yaw }); saveAt = now + 1500; }
    } else if (mode === 'plan') planCtl.update();
    else orbit.update();
    placement.update(activeCam(), stage.clientWidth, stage.clientHeight, dt);
    if (!needsDraw(now)) {
      drewLast = false;
      raf = requestAnimationFrame(frame);
      return;
    }
    if (measure.on || mode !== 'walk') updateLabels();
    if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    updateLamps();
    visuals.render(activeCam(), dt, now);
    if (mode !== 'walk') {
      const lit = placement.highlights();
      outline.render(
        activeCam(),
        lit.selected.length ? { objects: lit.selected, color: 0x17a89f, rim: 1, fill: 0.1 } : null,
        lit.hover.length ? { objects: lit.hover, color: 0xa6e6df, rim: 0.85, fill: 0.05 } : null
      );
    }
    adaptResolution(now, dt);
    drewLast = true;
    drawnAt = now;
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  // Open the sound device while nothing is happening, so the first click does not wait for it.
  const idle = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(() => sound.warm(), { timeout: 4000 });
  else window.setTimeout(() => sound.warm(), 2000);

  const startRoom = urlOption('room');
  if (startRoom) focusRoom(startRoom);
  const thumbKeys = new Map<string, string>();

  return {
    /** Handles for tuning and tests; nothing in the app depends on this. */
    /** The graphics chip drawing the view, and whether it is the processor standing in for one. */
    gpu,
    debug: { scene, renderer, visuals, placement, sun, hemi, fill, pointLights, lampPool, orbit, cameras: { persp, ortho, walkCam }, get apt() { return apt; } },
    focusRoom,
    /**
     * A picture of the view as a PNG: one frame rendered with the effects on at twice the
     * screen's resolution (at most 3200 px on the long side), copied by `toBlob` before the
     * browser clears it. Then the normal resolution and quality come back.
     */
    takePhoto(): Promise<Blob | null> {
      const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
      const shot = Math.max(ratio, Math.min(2, 3200 / Math.max(w, h)));
      renderer.setPixelRatio(shot);
      renderer.setSize(w, h);
      visuals.setSize(w, h, shot);
      visuals.setQuality(true);
      updateLamps();
      visuals.render(activeCam(), 0, performance.now());
      return new Promise((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/png');
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h);
        visuals.setSize(w, h, ratio);
        visuals.setQuality(effectsOn(getState().hq));
        invalidate();
      });
    },
    /** Tries a room preset in a room of this plan and brings the room into view. */
    tryPreset(presetId: string, roomId: string, replace = false): boolean {
      if (!actions.applyPreset(presetId, roomId, replace)) return false;
      focusRoom(roomId);
      return true;
    },
    resetView(): void {
      if (mode === 'overview') homeOverview();
      else if (mode === 'plan') homePlan();
      else placeWalker(plan.spawn.x, plan.spawn.y, FACING_YAW[plan.spawn.facing] || 0);
    },
    /** Opens every door if any is closed, otherwise closes them all. */
    toggleAllDoors(): void {
      setAllDoors(apt.doors.some((d) => !d.open));
    },
    beginPlacing: placement.beginPlacing,
    movePlacingTo: placement.movePlacingTo,
    commitPlacing: placement.commitPlacing,
    cancelPlacing: placement.cancelPlacing,
    isOverCanvas(ev: { clientX: number; clientY: number }): boolean {
      return document.elementFromPoint(ev.clientX, ev.clientY) === canvas;
    },
    setJoystick(x: number, y: number): void {
      joy.x = x; joy.y = y;
    },
    /** Renders tray pictures for the given items, skipping any that are already up to date. */
    requestThumbnails(ids: string[]): void {
      const items = getState().items;
      const todo: ThumbRequest[] = [];
      for (const id of ids) {
        const item = items[id];
        if (!item) continue;
        const k = buildKey(specFor({ item: id }, items));
        if (thumbKeys.get(id) === k) continue;
        thumbKeys.set(id, k);
        todo.push({ item, key: id });
      }
      queueThumbnails(todo, items, actions.setThumb);
    },
    dispose(): void {
      cancelAnimationFrame(raf);
      ac.abort();
      unsubscribe();
      wakeOnChange();
      themeWatch.disconnect();
      sizeWatch.disconnect();
      placement.dispose();
      lampPool.dispose();
      actions.setColliderSource(() => []);
      outline.dispose();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      orbit.dispose();
      planCtl.dispose();
      els.labels.textContent = '';
      renderer.dispose();
      canvas.remove();
    }
  };
}
