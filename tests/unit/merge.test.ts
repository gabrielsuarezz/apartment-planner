import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { mergeStatic } from '../../src/engine/merge';

const box = (mat: T.Material | T.Material[], x: number, cast = true): T.Mesh => {
  const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), mat);
  m.position.set(x, 0.5, 0);
  m.castShadow = cast;
  return m;
};
const bounds = (o: T.Object3D): T.Box3 => { o.updateMatrixWorld(true); return new T.Box3().setFromObject(o); };
const meshes = (o: T.Object3D): T.Mesh[] => { const out: T.Mesh[] = []; o.traverse((c) => { if ((c as T.Mesh).isMesh) out.push(c as T.Mesh); }); return out; };

describe('mergeStatic', () => {
  it('folds meshes that share a material and shadow settings into one', () => {
    const a = new T.MeshStandardMaterial(), b = new T.MeshStandardMaterial();
    const g = new T.Group();
    g.position.set(10, 0, 5);
    const inner = new T.Group();
    inner.rotation.y = 0.4;
    inner.add(box(a, 0), box(a, 2));
    g.add(inner, box(a, 4), box(b, 6), box(a, 8, false));
    const before = bounds(g);
    const folded = mergeStatic(g);
    const left = meshes(g);
    expect(left.length).toBe(3); // a with shadows, a without, b
    expect(folded).toBe(2);
    expect(bounds(g).min.distanceTo(before.min)).toBeLessThan(1e-6);
    expect(bounds(g).max.distanceTo(before.max)).toBeLessThan(1e-6);
    // every triangle survives: five boxes of 36 corners each
    expect(left.reduce((n, m) => n + m.geometry.attributes.position.count, 0)).toBe(5 * 36);
    // the empty group is gone
    expect(g.children.includes(inner)).toBe(false);
  });

  it('splits a box with a material per face into those materials', () => {
    const side = new T.MeshStandardMaterial(), cap = new T.MeshStandardMaterial();
    const g = new T.Group();
    g.add(box([side, side, cap, side, side, side], 0), box([side, side, cap, side, side, side], 3));
    mergeStatic(g);
    const left = meshes(g);
    expect(left.map((m) => m.material).sort((p, q) => (p === side ? -1 : 1) - (q === side ? -1 : 1))).toEqual([side, cap]);
    const capMesh = left.find((m) => m.material === cap)!;
    expect(capMesh.geometry.attributes.position.count).toBe(2 * 6);
  });

  it('leaves alone what moves, what is clicked and what is instanced', () => {
    const a = new T.MeshStandardMaterial();
    const g = new T.Group();
    const pivot = new T.Group();
    pivot.add(box(a, 0), box(a, 1));
    const clicked = box(a, 3);
    clicked.userData.door = {};
    const inst = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), a, 4);
    g.add(pivot, clicked, inst, box(a, 5), box(a, 7));
    mergeStatic(g, (o) => o === pivot);
    expect(pivot.children.length).toBe(2);
    expect(clicked.parent).toBe(g);
    expect(inst.parent).toBe(g);
    expect(g.children.filter((c) => c.name === 'merged').length).toBe(1);
  });

  it('does nothing with fewer than two meshes to fold', () => {
    const g = new T.Group();
    const only = box(new T.MeshStandardMaterial(), 0);
    g.add(only);
    expect(mergeStatic(g)).toBe(0);
    expect(g.children).toEqual([only]);
  });
});
