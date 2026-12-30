/* Catalog thumbnails, rendered offscreen at true proportions, a few at a time. */
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FURNITURE } from './furniture.js';
import type { Catalog } from '../model/catalog';
import { placementOf, specFor } from '../model/catalog';
import type { CatalogItem } from '../model/types';

export interface ThumbRequest { item: CatalogItem; variant?: string; key: string }

type Done = (key: string, url: string) => void;
let busy = false;
const waiting: { requests: ThumbRequest[]; catalog: Catalog; done: Done }[] = [];

/** Renders batches one after another, so only one extra WebGL context is ever alive. */
export function queueThumbnails(requests: ThumbRequest[], catalog: Catalog, done: Done): void {
  if (!requests.length) return;
  waiting.push({ requests, catalog, done });
  pump();
}

function pump(): void {
  if (busy) return;
  const job = waiting.shift();
  if (!job) return;
  busy = true;
  renderThumbnails(job.requests, job.catalog, job.done, undefined, () => {
    busy = false;
    pump();
  });
}

/**
 * Renders one picture per request and hands each back as a data URL. One WebGL context is
 * created for the batch and released when it is done.
 */
export function renderThumbnails(
  requests: ThumbRequest[],
  catalog: Catalog,
  done: (key: string, url: string) => void,
  size: { w: number; h: number; from?: [number, number, number] } = { w: 300, h: 210 },
  finished: () => void = () => {}
): void {
  if (!requests.length) { finished(); return; }
  let r: T.WebGLRenderer;
  try {
    r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    finished();
    return;
  }
  const { w: W, h: H } = size;
  r.setPixelRatio(1);
  r.setSize(W, H);
  r.outputColorSpace = T.SRGBColorSpace;
  r.toneMapping = T.NeutralToneMapping;
  r.toneMappingExposure = 1.0;
  const scene = new T.Scene();
  const pm = new T.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  // Furniture materials are tuned for a dimmer environment than the default.
  scene.environmentIntensity = 0.45;
  scene.add(new T.HemisphereLight(0xffffff, 0xb9b2a6, 0.45 * Math.PI));
  const key = new T.DirectionalLight(0xfff4e6, 0.9 * Math.PI);
  key.position.set(3, 6, 5);
  scene.add(key);
  const cam = new T.PerspectiveCamera(28, W / H, 0.05, 200);

  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(20,24,22,0.38)');
  grd.addColorStop(1, 'rgba(20,24,22,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const shadowTex = new T.CanvasTexture(c);
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const queue = requests.slice();

  function next(): void {
    const req = queue.shift();
    if (!req) {
      pm.dispose();
      shadowTex.dispose();
      r.dispose();
      r.forceContextLoss();
      finished();
      return;
    }
    const s = req.item;
    const placement = placementOf(s);
    const obj = FURNITURE.build(specFor({ item: s.id, variant: req.variant }, catalog));
    scene.add(obj);
    const box = new T.Box3().setFromObject(obj);
    const center = box.getCenter(new T.Vector3()), dims = box.getSize(new T.Vector3());
    shadow.visible = placement === 'floor';
    shadow.scale.set(dims.x * 1.5, dims.z * 1.5 + 0.3, 1);
    shadow.position.set(center.x, 0.005, center.z);
    // Flat and wall-hung pieces are seen more from the front or from above than furniture is.
    const dir = size.from ? new T.Vector3(...size.from) : placement === 'rug' ? new T.Vector3(0.5, 1.5, 1) : placement === 'wall' ? new T.Vector3(0.45, 0.2, 1) : new T.Vector3(0.78, 0.62, 1);
    dir.normalize();
    const radius = dims.length() / 2;
    const dist = (radius / Math.sin((cam.fov * Math.PI) / 360)) * 0.98;
    cam.position.copy(center).addScaledVector(dir, dist);
    cam.lookAt(center);
    r.render(scene, cam);
    done(req.key, r.domElement.toDataURL('image/png'));
    scene.remove(obj);
    obj.traverse((o) => { const geo = (o as T.Mesh).geometry; if (geo) geo.dispose(); });
    window.setTimeout(next, 16);
  }
  window.setTimeout(next, 200);
}
