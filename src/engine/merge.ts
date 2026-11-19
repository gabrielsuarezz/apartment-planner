import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/*
  Static meshes that share a material are drawn as one. The walls, built-ins and
  surroundings are hundreds of small boxes, and every mesh is a separate draw call. In
  Chrome on Windows each draw call also passes through ANGLE's translation to Direct3D, so
  the count, not the triangles, is what makes a frame slow, and the scene is drawn several
  times a frame (the view, the occlusion effect, shadows).
*/

const plainBeforeRender = T.Object3D.prototype.onBeforeRender;

/** A mesh that can be folded into its neighbors without anyone noticing. */
function mergeable(o: T.Object3D): o is T.Mesh {
  const m = o as T.Mesh;
  if (!m.isMesh || (m as T.InstancedMesh).isInstancedMesh || (m as unknown as T.SkinnedMesh).isSkinnedMesh) return false;
  if (o.type !== 'Mesh' || o.children.length || !o.visible) return false;
  if (Object.keys(o.userData).length) return false;
  if (o.onBeforeRender !== plainBeforeRender) return false;
  const g = m.geometry;
  if (!g || !g.isBufferGeometry || Object.keys(g.morphAttributes).length) return false;
  return true;
}

/** The geometry's vertices from `start` for `count`, without an index. */
function slice(g: T.BufferGeometry, start: number, count: number): T.BufferGeometry {
  const out = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const a = attr as T.BufferAttribute;
    const n = a.itemSize;
    out.setAttribute(name, new T.BufferAttribute((a.array as Float32Array).slice(start * n, (start + count) * n), n, a.normalized));
  }
  return out;
}

/**
 * Merges the plain meshes under `root` that share a material, shadow settings and draw order
 * into one mesh each, placed directly under `root`. Anything `keep` names stays as it is, with
 * everything under it (doors, which move, and the meshes that are clicked). Visibility is
 * decided per `root`, so call this on each group that is shown or hidden on its own.
 * Returns how many meshes were folded away.
 */
export function mergeStatic(root: T.Object3D, keep: (o: T.Object3D) => boolean = () => false): number {
  root.updateMatrixWorld(true);
  const toRoot = new T.Matrix4().copy(root.matrixWorld).invert();
  const rel = new T.Matrix4();
  type Bucket = { mat: T.Material; cast: boolean; receive: boolean; order: number; geos: T.BufferGeometry[] };
  const buckets = new Map<string, Bucket>();
  const taken: T.Mesh[] = [];

  const add = (g: T.BufferGeometry, mat: T.Material, m: T.Mesh) => {
    const sig = Object.keys(g.attributes).sort().join(',');
    const key = `${mat.uuid}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${sig}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat, cast: m.castShadow, receive: m.receiveShadow, order: m.renderOrder, geos: [] }));
    b.geos.push(g);
  };

  const visit = (o: T.Object3D) => {
    for (const c of o.children) {
      if (keep(c)) continue;
      if (!c.visible) continue;
      if (mergeable(c)) {
        rel.multiplyMatrices(toRoot, c.matrixWorld);
        // A mirrored transform would turn the faces inside out once baked in.
        if (rel.determinant() <= 0) continue;
        const mats = Array.isArray(c.material) ? c.material : null;
        if (mats && !c.geometry.groups.length) continue;
        const g = c.geometry.clone().applyMatrix4(rel);
        const flat = g.index ? g.toNonIndexed() : g;
        if (flat !== g) g.dispose();
        if (mats) {
          for (const grp of flat.groups) {
            const mat = mats[grp.materialIndex ?? 0];
            if (mat && grp.count > 0) add(slice(flat, grp.start, grp.count), mat, c);
          }
          flat.dispose();
        } else {
          flat.clearGroups();
          add(flat, c.material as T.Material, c);
        }
        taken.push(c);
      } else visit(c);
    }
  };
  visit(root);
  if (taken.length < 2) {
    buckets.forEach((b) => b.geos.forEach((g) => g.dispose()));
    return 0;
  }

  const made: T.Mesh[] = [];
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) {
      // Shapes that will not combine (it should not happen): leave the originals in place.
      made.forEach((m) => { root.remove(m); m.geometry.dispose(); });
      return 0;
    }
    merged.computeBoundingSphere();
    const m = new T.Mesh(merged, b.mat);
    m.name = 'merged';
    m.castShadow = b.cast;
    m.receiveShadow = b.receive;
    m.renderOrder = b.order;
    made.push(m);
  }
  taken.forEach((m) => {
    m.removeFromParent();
    m.geometry.dispose();
  });
  made.forEach((m) => root.add(m));
  // Groups left with nothing in them still cost a visit every frame.
  const prune = (o: T.Object3D) => {
    o.children.slice().forEach((c) => {
      prune(c);
      if (!c.children.length && c.type === 'Group' && !keep(c) && !Object.keys(c.userData).length) c.removeFromParent();
    });
  };
  prune(root);
  return taken.length - made.length;
}
