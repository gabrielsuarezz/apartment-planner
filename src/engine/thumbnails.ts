/* Catalog thumbnails, rendered once, offscreen, at true proportions. */
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FURNITURE } from './furniture.js';
import type { Catalog } from '../model/catalog';
import { specFor } from '../model/catalog';
import type { CatalogItem } from '../model/types';

const W = 300, H = 210;

export function renderThumbnails(items: CatalogItem[], catalog: Catalog, done: (id: string, url: string) => void): void {
  let r: T.WebGLRenderer;
  try {
    r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return;
  }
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
  const dir = new T.Vector3(0.78, 0.62, 1).normalize();
  const queue = items.slice();

  function next(): void {
    const s = queue.shift();
    if (!s) {
      pm.dispose();
      shadowTex.dispose();
      r.dispose();
      r.forceContextLoss();
      return;
    }
    const obj = FURNITURE.build(specFor({ item: s.id }, catalog));
    scene.add(obj);
    const box = new T.Box3().setFromObject(obj);
    const center = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
    shadow.visible = s.mount !== 'wall';
    shadow.scale.set(size.x * 1.5, size.z * 1.5 + 0.3, 1);
    shadow.position.set(center.x, 0.005, center.z);
    const radius = size.length() / 2;
    const dist = (radius / Math.sin((cam.fov * Math.PI) / 360)) * 0.98;
    cam.position.copy(center).addScaledVector(dir, dist);
    cam.lookAt(center);
    r.render(scene, cam);
    done(s.id, r.domElement.toDataURL('image/png'));
    scene.remove(obj);
    obj.traverse((o) => { const geo = (o as T.Mesh).geometry; if (geo) geo.dispose(); });
    window.setTimeout(next, 30);
  }
  window.setTimeout(next, 400);
}
