/* Catalog resolution: turns a placed piece into the exact spec its model is built from. */
import type { CatalogItem, Entry, ItemGroup, Spec } from './types';

export type Catalog = Record<string, CatalogItem>;

export const GROUPS: [ItemGroup | 'all', string][] = [
  ['all', 'All'],
  ['beds', 'Beds'],
  ['seating', 'Seating'],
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

/** First dollar figure in the free-text price, for the tray tile. */
export function priceOf(s: CatalogItem): string {
  const m = (s.price || '').match(/\$[\d,]+(?:\.\d{2})?/);
  return m ? m[0] : '';
}

/** Placeholder spec for a layout piece whose catalog item is not available. */
export function missingItem(id: string): CatalogItem {
  return { id, name: 'Missing piece', category: 'Unknown', w: 30, d: 30, h: 30, notes: `No catalog item with the id "${id}" is loaded.` };
}

/**
 * Resolves size options (TV sizes, chair sizes) and the adjustable height for one placed piece.
 * A piece with a `heightRange` (a sit-to-stand desk) uses its height setting as its height.
 */
export function specFor(entry: Pick<Entry, 'item' | 'size' | 'elev'>, catalog: Catalog): Spec {
  const s = catalog[entry.item] || missingItem(entry.item);
  let out: Spec = s;
  if (s.sizes) {
    const size = entry.size != null && s.sizes[String(entry.size)] ? entry.size : s.defaultSize;
    out = Object.assign({}, s, s.sizes[String(size)], { size }) as Spec;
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

export const isMounted = (s: CatalogItem): boolean => s.mount === 'wall';

/** A signature that changes whenever the 3D model for a placed piece must be rebuilt. */
export function buildKey(entry: Entry): string {
  return `${entry.item}|${entry.size ?? ''}|${entry.elev ?? ''}`;
}
