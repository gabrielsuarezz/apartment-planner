import * as T from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { listings } from '../../src/data/catalog/listings';
import { BUILTIN_ITEMS } from '../../src/data';
import { KIT } from '../../src/engine/kit/index.js';
import { mirrorX, plump } from '../../src/engine/kit/plump.js';
import { mergeCatalog, priceOf, sizeTrust, specFor } from '../../src/model/catalog';
import { canRecolor, colorParts } from '../../src/model/colors';
import type { CatalogItem, Spec } from '../../src/model/types';

const catalog = mergeCatalog(BUILTIN_ITEMS, [], {});
const build = (item: CatalogItem, variant?: string): T.Group =>
  (KIT as unknown as Record<string, (s: Spec) => T.Group>)[item.kind!](specFor({ item: item.id, variant }, catalog));

// Textures are painted on a canvas, which Node does not have; the shapes do not need them.
beforeAll(() => {
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});

describe('listings', () => {
  it('has every couch and bed, each linked, priced and drawn by the kit', () => {
    expect(listings.filter((i) => i.category === 'Sofa')).toHaveLength(11);
    expect(listings.filter((i) => i.category === 'Bed')).toHaveLength(5);
    expect(new Set(listings.map((i) => i.id)).size).toBe(listings.length);
    for (const i of listings) {
      expect(i.link, i.id).toMatch(/^https:\/\/(offerup\.com\/item\/detail\/\d+|www\.facebook\.com\/marketplace\/item\/\d+\/)$/);
      expect(i.price, i.id).toBeTruthy();
      expect(i.generic, i.id).toBeUndefined();
      expect(KIT, i.id).toHaveProperty(i.kind!);
      expect(canRecolor(i), i.id).toBe(true);
      expect(colorParts(specFor({ item: i.id }, catalog), undefined).length, i.id).toBeGreaterThan(0);
    }
    expect(priceOf(catalog['listing-allmodern-mayme-blue'])).toBe('$225');
  });
  it('says so when a size is a seller’s or judged from photos', () => {
    const estimated = listings.filter((i) => sizeTrust(i) === 'estimated').map((i) => i.id);
    expect(estimated).toEqual(['listing-green-boucle-sectional', 'listing-brown-sleeper-sectional', 'listing-kevin-charles-grey',
      'listing-mercury-row-orlowski-blue', 'listing-grey-l-shape', 'listing-led-headboard-queen', 'listing-walnut-platform-bed']);
  });
  it('draws every piece and layout at its stated size', () => {
    for (const i of listings) {
      for (const v of i.variants ? i.variants.map((x) => x.id) : [undefined]) {
        const g = build(i, v);
        g.updateMatrixWorld(true);
        const box = new T.Box3();
        // light spilled on the floor is not part of the piece
        g.traverse((o) => { if ((o as T.Mesh).isMesh && !o.userData.noShadow) box.expandByObject(o, true); });
        const size = box.getSize(new T.Vector3()), at = `${i.id} ${v ?? ''}`;
        expect(Math.abs(size.x - i.w), `${at} width ${size.x}`).toBeLessThan(2);
        expect(Math.abs(size.z - i.d), `${at} depth ${size.z}`).toBeLessThan(2.5);
        expect(Math.abs(size.y - i.h), `${at} height ${size.y}`).toBeLessThan(2);
        expect(Math.abs(box.min.y), `${at} floor ${box.min.y}`).toBeLessThan(0.3);
        let tris = 0;
        g.traverse((o) => { const geo = (o as T.Mesh).geometry; if (geo) tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3; });
        expect(tris, `${at} triangles`).toBeLessThan(45000);
      }
    }
  });
  it('puts the chaise on the side that was picked', () => {
    // the front edge of the piece is all chaise, so its middle gives the side away
    const frontX = (v: string) => {
      const g = build(catalog['listing-rtg-east-side-chaise-teal'], v);
      g.updateMatrixWorld(true);
      const xs: number[] = [], p = new T.Vector3();
      g.traverse((o) => {
        const pos = (o as T.Mesh).geometry?.attributes.position;
        if (pos) for (let k = 0; k < pos.count; k++) { p.fromBufferAttribute(pos as T.BufferAttribute, k).applyMatrix4(o.matrixWorld); if (p.z > 28) xs.push(p.x); }
      });
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    expect(frontX('left')).toBeLessThan(-20);
    expect(frontX('right')).toBeGreaterThan(20);
    expect(frontX('left')).toBeCloseTo(-frontX('right'), 1);
  });
});

describe('plump boxes', () => {
  const outward = (m: T.Mesh) => {
    const pos = m.geometry.attributes.position, idx = m.geometry.index!, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    let inside = 0;
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos as T.BufferAttribute, idx.getX(i)); b.fromBufferAttribute(pos as T.BufferAttribute, idx.getX(i + 1)); c.fromBufferAttribute(pos as T.BufferAttribute, idx.getX(i + 2));
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.dot(a) < -1e-6) inside++;
    }
    return inside;
  };
  it('keeps its size, faces outward, and still does after mirroring', () => {
    const g = new T.Group();
    const m = plump(g, 20, 6, 30, new T.MeshBasicMaterial(), 5, 3, 0, {});
    m.geometry.computeBoundingBox();
    const s = m.geometry.boundingBox!.getSize(new T.Vector3());
    [20, 6, 30].forEach((v, i) => expect(s.getComponent(i)).toBeCloseTo(v, 3));
    expect(outward(m)).toBe(0);
    mirrorX(g);
    expect(m.position.x).toBe(-5);
    expect(outward(m)).toBe(0);
  });
});
