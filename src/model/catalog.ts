/* Catalog resolution: turns a placed piece into the exact spec its model is built from. */
import { canRecolor, cleanColors } from './colors';
import type { CatalogItem, Entry, ItemGroup, ItemOverride, Placement, Spec } from './types';

export type Catalog = Record<string, CatalogItem>;

export const GROUPS: [ItemGroup, string][] = [
  ['seating', 'Seating'],
  ['beds', 'Beds'],
  ['tables', 'Tables & desks'],
  ['storage', 'Storage'],
  ['lighting', 'Lighting'],
  ['decor', 'Decor'],
  ['rugs', 'Rugs'],
  ['tv', 'TVs'],
  ['other', 'Other']
];

const BY_CATEGORY: Record<string, ItemGroup> = {
  Bed: 'beds',
  Sofa: 'seating',
  'Accent chair': 'seating',
  'Desk chair': 'seating',
  'Coffee table': 'tables',
  Desk: 'tables',
  TV: 'tv'
};

export const groupOf = (s: CatalogItem): ItemGroup => s.group || BY_CATEGORY[s.category] || 'other';

export const placementOf = (s: CatalogItem): Placement => s.placement || (s.mount === 'wall' ? 'wall' : 'floor');

export const isMounted = (s: CatalogItem): boolean => placementOf(s) === 'wall';

/** Only floor-standing pieces get in each other's way. Rugs lie under them and the rest are off the floor. */
export const standsOnFloor = (s: CatalogItem): boolean => placementOf(s) === 'floor';

/**
 * Height in inches of the flat top of a piece that small things can be set on: tables, desks,
 * dressers, shelves and ottomans. Null for everything else.
 */
export function topOf(s: CatalogItem): number | null {
  if (placementOf(s) !== 'floor') return null;
  const g = groupOf(s);
  return g === 'tables' || g === 'storage' || s.kind === 'ottoman' ? s.h : null;
}

/** Seating and tables that usually stand with their back to a wall; the rest of those groups float. */
const BACKED_CATEGORIES = ['Sofa', 'Accent chair', 'Desk', 'Console table'];

/**
 * True for pieces that usually back onto a wall: sofas, beds, storage, desks, anything
 * wall-hung. When one is swapped for another its back edge stays where it was; everything
 * else (chairs, stools, tables, rugs, decor) keeps its center.
 */
export function keepsBack(s: CatalogItem): boolean {
  if (isMounted(s)) return true;
  if (placementOf(s) !== 'floor') return false;
  const g = groupOf(s);
  return g === 'beds' || g === 'storage' || g === 'tv' || BACKED_CATEGORIES.includes(s.category);
}

/**
 * What a piece can be swapped for, itself included: the same kind of thing (other sofas for a
 * sofa), or failing that the rest of its group. Real pieces come before stand-ins.
 */
export function swapOptions(s: CatalogItem, catalog: Catalog): CatalogItem[] {
  const where = placementOf(s);
  const all = Object.values(catalog).filter((x) => placementOf(x) === where);
  let list = all.filter((x) => x.category === s.category);
  if (list.length < 2) list = all.filter((x) => groupOf(x) === groupOf(s));
  if (!list.some((x) => x.id === s.id)) return [];
  return list.filter((x) => !x.generic).concat(list.filter((x) => x.generic));
}

/** First dollar figure in the free-text price, for the tray tile. */
export function priceOf(s: CatalogItem): string {
  const m = (s.price || '').match(/\$[\d,]+(?:\.\d{2})?/);
  return m ? m[0] : '';
}

/** The first dollar figure as a number, or null when the price text has none. */
export function priceNumber(s: CatalogItem): number | null {
  const p = priceOf(s);
  return p ? Number(p.replace(/[$,]/g, '')) : null;
}

/** How far the stated size can be trusted. */
export type SizeTrust = 'published' | 'estimated' | 'typical' | 'edited';

export function sizeTrust(s: CatalogItem): SizeTrust {
  if (s.original) return 'edited';
  if (s.generic) return 'typical';
  if (s.estimate) return 'estimated';
  return 'published';
}

export const TRUST_LABEL: Record<SizeTrust, string> = {
  published: 'Published size',
  estimated: 'Estimated size',
  typical: 'Typical size',
  edited: 'Size edited by you'
};

/** Placeholder spec for a layout piece whose catalog item is not available. */
export function missingItem(id: string): CatalogItem {
  return { id, name: 'Missing piece', category: 'Unknown', w: 30, d: 30, h: 30, notes: `No catalog item with the id "${id}" is loaded.` };
}

/** An item with the user's edits applied. The shipped size is kept in `original` so it can be restored. */
export function applyOverride(item: CatalogItem, o: ItemOverride | undefined): CatalogItem {
  if (!o) return item;
  const out: CatalogItem = { ...item, rev: (item.rev || 0) + (o.rev || 0) };
  if (o.status) out.status = o.status;
  if (!item.sizes && (o.w != null || o.d != null || o.h != null)) {
    const w = o.w ?? item.w, d = o.d ?? item.d, h = o.h ?? item.h;
    if (w !== item.w || d !== item.d || h !== item.h) {
      out.original = { w: item.w, d: item.d, h: item.h };
      out.w = w;
      out.d = d;
      out.h = h;
    }
  }
  return out;
}

/** The catalog the app works with: shipped items plus the user's own, each with their edits applied. */
export function mergeCatalog(shipped: CatalogItem[], own: CatalogItem[], overrides: Record<string, ItemOverride>): Catalog {
  const out: Catalog = {};
  for (const item of shipped) out[item.id] = applyOverride(item, overrides[item.id]);
  for (const item of own) out[item.id] = applyOverride({ ...item, custom: true }, overrides[item.id]);
  return out;
}

/**
 * Resolves size options (TV sizes, chair sizes), the color variant and the adjustable height
 * for one placed piece. A piece with a `heightRange` (a sit-to-stand desk) uses its height
 * setting as its height.
 */
export function specFor(entry: Pick<Entry, 'item' | 'size' | 'elev' | 'variant' | 'colors'>, catalog: Catalog): Spec {
  const s = catalog[entry.item] || missingItem(entry.item);
  let out: Spec = s;
  if (s.sizes) {
    const size = entry.size != null && s.sizes[String(entry.size)] ? entry.size : s.defaultSize;
    out = Object.assign({}, s, s.sizes[String(size)], { size }) as Spec;
  }
  if (s.variants && s.variants.length) {
    const v = s.variants.find((x) => x.id === entry.variant) || s.variants[0];
    out = Object.assign({}, out, { variant: v.id, finish: { ...(s.finish || {}), ...v.finish } }) as Spec;
  }
  if (entry.colors && canRecolor(s)) {
    const colors = cleanColors(entry.colors);
    if (colors) out = Object.assign({}, out, { colors, finish: { ...(out.finish || {}), ...colors } }) as Spec;
  }
  if (s.defaultElev != null) {
    const elev = entry.elev != null ? entry.elev : s.defaultElev;
    out = Object.assign({}, out, { elev }, s.heightRange ? { h: elev } : {}) as Spec;
  }
  return out;
}

export function sizeLabel(s: CatalogItem, k: string | number): string {
  const opt = s.sizes && s.sizes[String(k)];
  return (opt && opt.label) || `${k}"`;
}

/** Card title for a placed piece: plain name, "TITAN Evo · Regular", or "65-inch TV". */
export function displayName(spec: Spec): string {
  if (!spec.sizes || spec.size == null) return spec.name;
  const opt = spec.sizes[String(spec.size)];
  return opt && opt.label ? `${spec.name} · ${opt.label}` : `${spec.size}-inch ${spec.name}`;
}

/** A signature that changes whenever the 3D model for a piece must be rebuilt. */
export function buildKey(spec: Spec): string {
  return [spec.id, spec.size ?? '', spec.elev ?? '', spec.variant ?? '', spec.w, spec.d, spec.h, spec.rev ?? 0, spec.colors ? JSON.stringify(spec.colors) : ''].join('|');
}

/** Lowercase text a search box matches against. */
/** Design styles with a tab of their own in the Furnish tray, and the words that find them. */
export const STYLES: [string, string, string][] = [['midcentury', 'Mid-century', 'mid-century midcentury modern mcm retro danish 1950s 1960s']];

export function searchText(s: CatalogItem): string {
  const style = STYLES.find(([id]) => id === s.style);
  return [s.name, s.brand, s.category, s.material, s.kind, s.generic ? 'typical stand-in' : '', style ? style[2] : ''].join(' ').toLowerCase();
}

/** A fresh id for a piece the user adds, derived from its name. */
export function ownItemId(name: string, taken: (id: string) => boolean): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'piece';
  let id = `own-${slug}`;
  for (let n = 2; taken(id); n++) id = `own-${slug}-${n}`;
  return id;
}
