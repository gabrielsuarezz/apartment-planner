/*
  Custom colors for one placed piece. A piece built by the generic kit (engine/kit) reads its
  finishes by part name, so any part can be recolored by putting a finish description under that
  part in the entry's `colors`. Hand-built models of real products keep their own finishes and
  offer their color variants instead.
*/
import type { CatalogItem, FinishMap, Spec } from './types';

export type ColorKind = 'fabric' | 'wood' | 'metal' | 'stone' | 'paint';

/** One recolorable part of a piece, with what it looks like now. */
export interface ColorPart {
  part: string;
  label: string;
  kind: ColorKind;
  value: string;
  /** set when the part's color was picked for this piece rather than coming from the item */
  custom: boolean;
}

/** Upholstery colors: the mid-century brights plus neutrals and a few deeper tones. */
export const FABRIC_COLORS: [string, string][] = [
  ['#ece4d2', 'Cream'], ['#d8cdb6', 'Oatmeal'], ['#b9ab92', 'Sand'], ['#9a9890', 'Stone gray'], ['#45464a', 'Charcoal'],
  ['#c9952e', 'Mustard'], ['#b4562c', 'Burnt orange'], ['#8e3b2c', 'Rust'], ['#6f7140', 'Olive'], ['#8c9a7c', 'Sage'],
  ['#2f4a3a', 'Forest'], ['#2f6f73', 'Teal'], ['#4d6380', 'Slate blue'], ['#263a56', 'Navy'], ['#d9a99a', 'Blush'], ['#6b2f3a', 'Plum']
];
export const LEATHER_COLORS: [string, string][] = [
  ['#8a5a3a', 'Cognac'], ['#5a3b28', 'Chestnut'], ['#2b211c', 'Espresso'], ['#1e1d1c', 'Black'], ['#c9a27a', 'Tan'], ['#e6dccb', 'Ivory']
];
export const WEAVES: [string, string][] = [['linen', 'Woven'], ['boucle', 'Bouclé'], ['velvet', 'Velvet'], ['knit', 'Knit'], ['leather', 'Leather']];

/** Wood tones by the names engine/kit/finishes knows, with the color shown on the chip. */
export const WOOD_TONES: [string, string, string][] = [
  ['oak', 'Oak', '#c2a47c'], ['ash', 'Ash', '#dccba9'], ['maple', 'Maple', '#e2c9a0'], ['pine', 'Pine', '#d9bd8c'],
  ['teak', 'Teak', '#a8713f'], ['cherry', 'Cherry', '#93502f'], ['walnut', 'Walnut', '#7b5034'], ['rosewood', 'Rosewood', '#5c2f22'],
  ['espresso', 'Espresso', '#3b2a22'], ['white', 'White', '#ece9e2'], ['gray', 'Gray', '#8d8a84'], ['black', 'Black', '#262220']
];
export const METALS: [string, string, string][] = [
  ['black', 'Black', '#1d1e20'], ['brass', 'Brass', '#b8935a'], ['gold', 'Gold', '#c9a45a'], ['bronze', 'Bronze', '#6b4a2e'],
  ['chrome', 'Chrome', '#dfe3e6'], ['steel', 'Steel', '#b9bdc0'], ['white', 'White', '#f1f0ec']
];
export const STONES: [string, string, string][] = [
  ['marble', 'Marble', '#f1efea'], ['travertine', 'Travertine', '#d9cdb8'], ['terrazzo', 'Terrazzo', '#e4dfd6'],
  ['concrete', 'Concrete', '#a9aaa6'], ['black', 'Black stone', '#26272a']
];
/** Paint, lacquer and ceramic colors. */
export const PAINT_COLORS: [string, string][] = [
  ['#f3efe6', 'White'], ['#e9e1cf', 'Cream'], ['#d3a03a', 'Mustard'], ['#d2652f', 'Orange'], ['#b8452f', 'Tomato'],
  ['#a9c7b5', 'Sea foam'], ['#6f8a5a', 'Moss'], ['#2f7a7c', 'Teal'], ['#4a6f9a', 'Cornflower'], ['#263a56', 'Navy'],
  ['#e0b2a4', 'Pink'], ['#8d8a84', 'Gray'], ['#222224', 'Black']
];

const LABELS: Record<string, string> = {
  body: 'Body', seat: 'Seat', headboard: 'Headboard', frame: 'Frame', legs: 'Legs', top: 'Top', fronts: 'Fronts',
  base: 'Base', shade: 'Shade', metal: 'Metal', accent: 'Pattern', pot: 'Pot', a: 'Color 1', b: 'Color 2', c: 'Color 3',
  blooms: 'Flowers', tray: 'Tray', shell: 'Shell', handles: 'Handles', bedding: 'Bedding', pillows: 'Pillows',
  stem: 'Stem', rod: 'Rod', fill: 'Fill', light: 'Light'
};

/** What kind of picker a finish description gets, or null for finishes with no color to pick (glass, mirror). */
export function colorKind(desc: string): ColorKind | null {
  const kind = desc.split(':')[0];
  if (kind === 'fabric' || kind === 'leather') return 'fabric';
  if (kind === 'wood' || kind === 'metal' || kind === 'stone') return kind;
  if (kind === 'paint' || kind === 'ceramic' || kind === 'paper' || kind === 'wicker') return 'paint';
  return null;
}

/**
 * Parts the kit reads with a built-in default even when the item lists no finish for them, so they
 * can be recolored too. A function default follows another part, as the builder does.
 */
const IMPLIED: Record<string, [string, string | ((f: FinishMap) => string)][]> = {
  sofa: [['body', 'fabric:#d8d2c4:linen'], ['legs', 'wood:walnut']],
  ottoman: [['body', 'fabric:#d8d2c4:linen'], ['legs', 'wood:walnut']],
  bed: [['frame', 'wood:oak'], ['bedding', 'fabric:#f3f1ec:linen'], ['pillows', 'fabric:#fbfaf7:linen']],
  table: [['top', 'wood:oak'], ['legs', (f) => f.top || 'wood:oak']],
  casegood: [['body', 'wood:oak'], ['fronts', (f) => f.body || 'wood:oak'], ['handles', 'metal:black']],
  lounge: [['shell', 'wood:walnut'], ['body', 'leather:#2b211c'], ['base', 'metal:black']],
  rug: [['body', 'fabric:#d9d2c3'], ['accent', 'fabric:#a39a88']],
  curtains: [['body', 'fabric:#e9e4d8:linen'], ['rod', 'metal:black']]
};

/** Whether a piece can take custom colors: only pieces drawn by the generic kit read their finishes by part. */
export function canRecolor(item: CatalogItem | undefined): boolean {
  return !!item && !!item.kind && !item.model;
}

/**
 * The parts of a placed piece a person can recolor, in the order the item lists them. `spec` is the
 * resolved piece (with its variant and custom colors applied); `colors` the entry's own picks.
 */
export function colorParts(spec: Spec, colors: FinishMap | undefined): ColorPart[] {
  if (!canRecolor(spec)) return [];
  const f = spec.finish || {};
  const seen = new Map<string, string>();
  for (const [k, v] of Object.entries(f)) if (typeof v === 'string') seen.set(k, v);
  for (const [k, d] of IMPLIED[spec.kind!] || []) if (!seen.has(k)) seen.set(k, typeof d === 'function' ? d(f) : d);
  // open shelves have no doors or drawers to color
  if (spec.kind === 'casegood' && spec.params?.fronts === 'open') { seen.delete('fronts'); seen.delete('handles'); }
  const out: ColorPart[] = [];
  for (const [part, value] of seen) {
    const kind = colorKind(value);
    if (!kind) continue;
    const base = (spec.kind === 'couch' && part === 'accent' && 'Other pillows') || LABELS[part] || part.charAt(0).toUpperCase() + part.slice(1);
    const label = part === 'body' && kind === 'fabric' && spec.kind !== 'rug' ? 'Upholstery' : spec.kind === 'rug' && part === 'body' ? 'Main color' : base;
    out.push({ part, label, kind, value, custom: !!colors && colors[part] != null });
  }
  return out;
}

const HEX = /^#[0-9a-f]{6}$/i;
const SAFE = /^[a-z]+(:[#a-z0-9]+){0,2}$/i;

/** Keeps only well-formed finish descriptions, so a damaged save cannot break a model. */
export function cleanColors(v: unknown): FinishMap | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: FinishMap = {};
  for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
    if (/^[a-z]{1,16}$/i.test(k) && typeof d === 'string' && d.length <= 40 && SAFE.test(d) && colorKind(d)) out[k] = d;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The chip color for a finish description. */
export function swatchOf(desc: string): string {
  const [kind, a] = desc.split(':');
  if (HEX.test(a || '')) return a;
  const named = kind === 'wood' ? WOOD_TONES : kind === 'metal' ? METALS : kind === 'stone' ? STONES : null;
  return named?.find(([id]) => id === a)?.[2] || '#b9b2a6';
}

/** A short name for a picked finish, for the card and the shopping list. */
export function colorName(desc: string): string {
  const [kind, a, b] = desc.split(':');
  const find = (list: [string, string][] | [string, string, string][], key: string) => list.find((x) => x[0].toLowerCase() === key.toLowerCase())?.[1];
  if (kind === 'wood') return find(WOOD_TONES, a) || 'Custom wood';
  if (kind === 'metal') return find(METALS, a) || 'Metal';
  if (kind === 'stone') return find(STONES, a) || 'Stone';
  if (kind === 'leather') return `${find(LEATHER_COLORS, a) || 'Custom'} leather`;
  if (kind === 'fabric') {
    const weave = b && b !== 'linen' ? ` ${WEAVES.find((w) => w[0] === b)?.[1].toLowerCase() || ''}` : '';
    return `${find(FABRIC_COLORS, a) || 'Custom'}${weave}`;
  }
  return find(PAINT_COLORS, a) || find(FABRIC_COLORS, a) || 'Custom';
}
