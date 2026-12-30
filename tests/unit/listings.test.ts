import * as T from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { listings } from '../../src/data/catalog/listings';
import { BUILTIN_ITEMS } from '../../src/data';
import { KIT } from '../../src/engine/kit/index.js';
import { mirrorX, plump } from '../../src/engine/kit/plump.js';
import { mergeCatalog, priceOf, sizeTrust, specFor } from '../../src/model/catalog';
import { canRecolor, colorParts } from '../../src/model/colors';
import { lampGlow } from '../../src/model/lighting';
import type { CatalogItem, Spec } from '../../src/model/types';

const catalog = mergeCatalog(BUILTIN_ITEMS, [], {});
const spec = (item: CatalogItem, variant?: string, size?: string) => specFor({ item: item.id, variant, size }, catalog);
const build = (item: CatalogItem, variant?: string, size?: string): T.Group =>
  (KIT as unknown as Record<string, (s: Spec) => T.Group>)[item.kind!](spec(item, variant, size));
/** The box around a piece, leaving out light it gives off and throw pillows, whose corners may stand above it. */
const boxOf = (g: T.Group): T.Box3 => {
  const box = new T.Box3();
  g.updateMatrixWorld(true);
  g.traverse((o) => { if ((o as T.Mesh).isMesh && !o.userData.noShadow && !o.userData.loose) box.expandByObject(o, true); });
  return box;
};
/** Pieces with a model of their own in the kit; the used STOCKHOLM shares the one already picked out. */
const drawn = listings.filter((i) => i.kind);

// Textures are painted on a canvas, which Node does not have; the shapes do not need them.
beforeAll(() => {
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});

describe('listings', () => {
  it('has every piece, each linked, priced and drawn by the kit', () => {
    const count = listings.reduce<Record<string, number>>((n, i) => ({ ...n, [i.category]: (n[i.category] || 0) + 1 }), {});
    expect(count).toEqual({ Sofa: 15, Ottoman: 2, Bed: 6, 'Coffee table': 3, Bookcase: 2, Cabinet: 1, Dresser: 1, 'Floor lamp': 2, 'Table lamp': 1, 'Pendant light': 1, 'Wall art': 1, Mirror: 1, Tabletop: 1, Rug: 2 });
    expect(listings.filter((i) => !i.kind).map((i) => i.model)).toEqual(['stockholmOval']);
    expect(new Set(listings.map((i) => i.id)).size).toBe(listings.length);
    for (const i of listings) {
      expect(i.link, i.id).toMatch(/^https:\/\/(offerup\.com\/item\/detail\/\d+|www\.facebook\.com\/marketplace\/item\/\d+\/)$/);
      expect(i.price, i.id).toBeTruthy();
      expect(i.generic, i.id).toBeUndefined();
    }
    for (const i of drawn) {
      expect(KIT, i.id).toHaveProperty(i.kind!);
      expect(canRecolor(i), i.id).toBe(true);
      expect(colorParts(spec(i), undefined).length, i.id).toBeGreaterThan(0);
    }
    expect(priceOf(catalog['listing-allmodern-mayme-blue'])).toBe('$225');
  });
  it('says so when a size is a seller’s or judged from photos', () => {
    const estimated = listings.filter((i) => sizeTrust(i) === 'estimated').map((i) => i.id);
    expect(estimated).toEqual(['listing-green-boucle-sectional', 'listing-brown-sleeper-sectional', 'listing-kevin-charles-grey',
      'listing-mercury-row-orlowski-blue', 'listing-grey-l-shape', 'listing-ikea-sage-sofa', 'listing-mcm-gray-sofa', 'listing-mcm-burnt-orange-sofa',
      'listing-blue-chaise-sectional', 'listing-brown-tufted-ottoman', 'listing-led-headboard-queen', 'listing-walnut-platform-bed', 'listing-pleated-queen',
      'listing-fluted-round-table', 'listing-coaster-geometric-bookcase', 'listing-corner-display-cabinet', 'listing-fabric-drawers', 'listing-ikea-kvartett-lamp',
      'listing-tube-wall-sculpture', 'listing-gold-arch-mirror', 'listing-cream-wave-rug']);
  });
  it('draws every piece, layout and size option at its stated size', () => {
    for (const i of drawn) {
      const kinds = [...(i.variants || [{ id: undefined }]).flatMap((v) => (i.sizes ? Object.keys(i.sizes) : [undefined]).map((z) => [v.id, z] as const))];
      for (const [v, z] of kinds) {
        const s = spec(i, v, z), g = build(i, v, z), box = boxOf(g), at = `${i.id} ${v ?? ''}${z ?? ''}`;
        const size = box.getSize(new T.Vector3());
        expect(Math.abs(size.x - s.w), `${at} width ${size.x}`).toBeLessThan(2);
        expect(Math.abs(size.z - s.d), `${at} depth ${size.z}`).toBeLessThan(2.5);
        if (s.placement === 'ceiling') expect(Math.abs(box.min.y - s.elev!), `${at} bottom ${box.min.y}`).toBeLessThan(1);
        else expect(Math.abs(size.y - s.h), `${at} height ${size.y}`).toBeLessThan(2);
        if (s.placement === 'wall') expect(Math.abs((box.min.y + box.max.y) / 2 - s.elev!), `${at} center`).toBeLessThan(0.5);
        else if (s.placement !== 'ceiling') expect(Math.abs(box.min.y), `${at} floor ${box.min.y}`).toBeLessThan(0.3);
        let tris = 0;
        g.traverse((o) => { const geo = (o as T.Mesh).geometry; if (geo) tris += ((geo.index ? geo.index.count : geo.attributes.position.count) / 3) * ((o as T.InstancedMesh).count ?? 1); });
        expect(tris, `${at} triangles`).toBeLessThan(45000);
      }
    }
  });
  it('faces every turned surface outward, so none looks hollow', () => {
    // the foot of each lamp: normals on its upper side must point up
    for (const id of ['listing-cb2-lobster-lamp-red', 'listing-ikea-kvartett-lamp']) {
      const g = build(catalog[id]);
      let foot: T.Mesh | undefined;
      g.traverse((o) => { const m = o as T.Mesh; if (!foot && m.geometry?.type === 'LatheGeometry') foot = m; });
      const n = foot!.geometry.attributes.normal, p = foot!.geometry.attributes.position;
      let top = 0;
      for (let i = 1; i < p.count; i++) if (p.getY(i) > p.getY(top)) top = i;
      expect(n.getY(top), id).toBeGreaterThan(0.5);
    }
  });
  it('lights the floor lamp under its shade, at the end away from the arm', () => {
    const red = spec(catalog['listing-cb2-lobster-lamp-red']), glow = lampGlow(red)!;
    expect(glow.along).toBeCloseTo(-10.4, 5);
    expect(glow.up).toBeGreaterThan(44);
    expect(glow.up).toBeLessThan(50);
    const table = lampGlow(spec(catalog['listing-ikea-kvartett-lamp']))!;
    expect(table.along).toBe(0);
    expect(table.up).toBeCloseTo(13.9, 1);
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
