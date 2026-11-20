/* The shopping list: what a layout needs, how many of each, and what it comes to. Prices are
   read from each item's free-text price (its first dollar figure); stand-ins have none. */
import { colorName, colorParts } from './colors';
import type { Catalog } from './catalog';
import { displayName, GROUPS, groupOf, priceNumber, specFor } from './catalog';
import type { Entry, Status } from './types';

export interface ShoppingRow {
  /** item id plus size option, unique per row */
  key: string;
  item: string;
  name: string;
  brand?: string;
  category: string;
  qty: number;
  /** the first dollar figure of the item's price text, or null when it has none */
  unitPrice: number | null;
  subtotal: number | null;
  /** the item's price as written, for context ("Retailed $899–$1,099, discontinued") */
  priceText?: string;
  status: Status;
  link?: string;
  /** a stand-in at a typical size, not a real product */
  generic: boolean;
  /** one of your own pieces */
  custom: boolean;
  /** the layout uses an item that is no longer in the catalog */
  missing: boolean;
  /** the colors placed, with how many of each ("Navy × 2", "Ivory") */
  colors: string[];
}

export interface ShoppingTotals {
  /** real pieces only, counting each placed copy */
  pieces: number;
  all: number;
  bought: number;
  toBuy: number;
  /** real rows with no price to count */
  unpriced: number;
}

const GROUP_ORDER = new Map(GROUPS.map(([g], i) => [g, i]));

/**
 * One row per item and size option in the layout, with how many are placed. Real pieces come
 * first, in catalog group order then by name; stand-ins and missing items after them.
 */
export function shoppingRows(entries: Entry[], catalog: Catalog): ShoppingRow[] {
  const rows = new Map<string, ShoppingRow & { colorCounts: Map<string, number> }>();
  for (const e of entries) {
    const spec = specFor(e, catalog);
    const missing = !catalog[e.item];
    const key = `${e.item}|${spec.size ?? ''}`;
    let row = rows.get(key);
    if (!row) {
      const unitPrice = missing || spec.generic ? null : priceNumber(spec);
      row = {
        key, item: e.item, name: missing ? `Missing piece (${e.item})` : displayName(spec), category: spec.category,
        qty: 0, unitPrice, subtotal: null, status: spec.status || 'idea',
        generic: !!spec.generic, custom: !!spec.custom, missing, colors: [], colorCounts: new Map()
      };
      if (spec.brand) row.brand = spec.brand;
      if (spec.price && !spec.generic) row.priceText = spec.price;
      if (spec.link && !spec.generic) row.link = spec.link;
      rows.set(key, row);
    }
    row.qty++;
    const variantName = spec.variants && spec.variants.length > 1 ? spec.variants.find((v) => v.id === spec.variant)?.name : undefined;
    const picked = spec.colors ? colorParts(spec, spec.colors).filter((p) => p.custom).map((p) => `${p.label.toLowerCase()} ${colorName(p.value).toLowerCase()}`) : [];
    const color = picked.length ? [variantName, ...picked].filter(Boolean).join(', ') : variantName;
    if (color) row.colorCounts.set(color, (row.colorCounts.get(color) || 0) + 1);
  }
  const list = [...rows.values()].map(({ colorCounts, ...row }) => ({
    ...row,
    subtotal: row.unitPrice == null ? null : Math.round(row.unitPrice * row.qty * 100) / 100,
    colors: [...colorCounts].map(([c, n]) => (n > 1 ? `${c} × ${n}` : c))
  }));
  const real = (r: ShoppingRow) => !r.generic && !r.missing;
  const groupAt = (r: ShoppingRow) => {
    const item = catalog[r.item];
    return item ? GROUP_ORDER.get(groupOf(item)) ?? 99 : 99;
  };
  return list.sort((a, b) => Number(real(b)) - Number(real(a)) || groupAt(a) - groupAt(b) || a.name.localeCompare(b.name));
}

/** Totals over real pieces only: everything, what is bought, what is left, and rows with no price. */
export function shoppingTotals(rows: ShoppingRow[]): ShoppingTotals {
  const out: ShoppingTotals = { pieces: 0, all: 0, bought: 0, toBuy: 0, unpriced: 0 };
  for (const r of rows) {
    if (r.generic || r.missing) continue;
    out.pieces += r.qty;
    if (r.subtotal == null) {
      out.unpriced++;
      continue;
    }
    out.all += r.subtotal;
    if (r.status === 'bought') out.bought += r.subtotal;
  }
  const cents = (v: number) => Math.round(v * 100) / 100;
  out.all = cents(out.all);
  out.bought = cents(out.bought);
  out.toBuy = cents(out.all - out.bought);
  return out;
}

/** $1,299 or $449.99: cents only when there are some. */
export function money(v: number): string {
  const whole = Math.abs(v - Math.round(v)) < 0.005;
  return v.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

export const STATUS_LABEL: Record<Status, string> = { idea: 'Idea', shortlist: 'Shortlisted', bought: 'Bought' };

/** The list as plain text, for pasting into a message or a note. */
export function listText(rows: ShoppingRow[], totals: ShoppingTotals, title: string): string {
  const lines: string[] = [`Shopping list: ${title}`, ''];
  const real = rows.filter((r) => !r.generic && !r.missing);
  const line = (r: ShoppingRow): string => {
    const name = r.qty > 1 ? `${r.name} × ${r.qty}` : r.name;
    const price = r.unitPrice == null ? 'no price yet' : r.qty > 1 ? `${money(r.unitPrice)} each, ${money(r.subtotal!)}` : money(r.unitPrice);
    const colors = r.colors.length ? ` (${r.colors.join(', ')})` : '';
    return `- ${name}${colors}: ${price}${r.link ? ` · ${r.link}` : ''}`;
  };
  const toBuy = real.filter((r) => r.status !== 'bought');
  const bought = real.filter((r) => r.status === 'bought');
  if (toBuy.length) {
    lines.push('Still to buy');
    for (const r of toBuy) lines.push(line(r) + (r.status === 'shortlist' ? ' · shortlisted' : ''));
    lines.push('');
  }
  if (bought.length) {
    lines.push('Bought');
    for (const r of bought) lines.push(line(r));
    lines.push('');
  }
  if (!real.length) lines.push('No real pieces yet.', '');
  const stand = rows.filter((r) => r.generic || r.missing);
  if (stand.length) {
    lines.push('Stand-ins still to choose (typical sizes, not real products)');
    for (const r of stand) lines.push(`- ${r.qty > 1 ? `${r.name} × ${r.qty}` : r.name}`);
    lines.push('');
  }
  let total = `Total ${money(totals.all)} · bought ${money(totals.bought)} · still to buy ${money(totals.toBuy)}`;
  if (totals.unpriced) total += ` · ${totals.unpriced} without a price`;
  lines.push(total);
  return lines.join('\n');
}
