/* The kinds of piece you can add in the app. Each one picks a generic builder, a starting
   size (a typical one, meant to be replaced with the real numbers) and which finishes the
   editor offers. */
import type { CatalogItem, FinishMap, ItemGroup, Placement } from './types';

export type FinishKind = 'fabric' | 'wood' | 'paint' | 'metal' | 'ceramic';

export interface FinishSlot {
  /** which part of the model this colors */
  part: string;
  label: string;
  kind: FinishKind;
  /** starting value, a finish description */
  value: string;
}

export interface PieceType {
  id: string;
  label: string;
  category: string;
  group: ItemGroup;
  kind?: string;
  params?: Record<string, unknown>;
  w: number;
  d: number;
  h: number;
  placement?: Placement;
  defaultElev?: number;
  slots: FinishSlot[];
}

const fabric = (part = 'body', label = 'Upholstery'): FinishSlot => ({ part, label, kind: 'fabric', value: 'fabric:#d8d0c0:linen' });
const wood = (part: string, label: string, tone = 'oak'): FinishSlot => ({ part, label, kind: 'wood', value: `wood:${tone}` });
const legs = wood('legs', 'Legs', 'walnut');

export const PIECE_TYPES: PieceType[] = [
  { id: 'sofa', label: 'Sofa', category: 'Sofa', group: 'seating', kind: 'sofa', params: { arms: 'track' }, w: 84, d: 36, h: 33, slots: [fabric(), legs] },
  { id: 'sectional-right', label: 'Sectional, chaise on the right', category: 'Sofa', group: 'seating', kind: 'sofa', params: { chaise: 'right', bodyDepth: 37, legs: 'block' }, w: 104, d: 64, h: 33, slots: [fabric(), legs] },
  { id: 'sectional-left', label: 'Sectional, chaise on the left', category: 'Sofa', group: 'seating', kind: 'sofa', params: { chaise: 'left', bodyDepth: 37, legs: 'block' }, w: 104, d: 64, h: 33, slots: [fabric(), legs] },
  { id: 'armchair', label: 'Armchair', category: 'Accent chair', group: 'seating', kind: 'sofa', params: { seats: 1 }, w: 32, d: 34, h: 32, slots: [fabric(), legs] },
  { id: 'ottoman', label: 'Ottoman', category: 'Ottoman', group: 'seating', kind: 'ottoman', w: 32, d: 24, h: 17, slots: [fabric(), legs] },
  { id: 'dining-chair', label: 'Dining chair', category: 'Dining chair', group: 'seating', kind: 'chair', params: { style: 'dining' }, w: 18, d: 21, h: 33, slots: [wood('frame', 'Frame')] },
  { id: 'stool', label: 'Stool', category: 'Stool', group: 'seating', kind: 'chair', params: { style: 'stool', seat: 'round' }, w: 16, d: 16, h: 26, slots: [wood('frame', 'Frame')] },
  { id: 'bench', label: 'Bench', category: 'Bench', group: 'seating', kind: 'chair', params: { style: 'bench' }, w: 48, d: 16, h: 18, slots: [wood('frame', 'Frame')] },
  { id: 'bed', label: 'Bed', category: 'Bed', group: 'beds', kind: 'bed', params: { headboard: 'panel' }, w: 63, d: 83, h: 44, slots: [wood('frame', 'Frame'), { part: 'bedding', label: 'Bedding', kind: 'fabric', value: 'fabric:#f3f1ec:linen' }] },
  { id: 'bed-upholstered', label: 'Bed, upholstered headboard', category: 'Bed', group: 'beds', kind: 'bed', params: { headboard: 'upholstered', frame: 'legs' }, w: 64, d: 86, h: 50, slots: [fabric('headboard', 'Headboard'), wood('frame', 'Frame', 'walnut')] },
  { id: 'dining-table', label: 'Dining table', category: 'Dining table', group: 'tables', kind: 'table', w: 72, d: 36, h: 30, slots: [wood('top', 'Top'), wood('legs', 'Legs')] },
  { id: 'round-table', label: 'Round table', category: 'Dining table', group: 'tables', kind: 'table', params: { shape: 'round', legs: 'pedestal' }, w: 42, d: 42, h: 30, slots: [wood('top', 'Top'), wood('legs', 'Base')] },
  { id: 'coffee-table', label: 'Coffee table', category: 'Coffee table', group: 'tables', kind: 'table', w: 48, d: 24, h: 17, slots: [wood('top', 'Top'), wood('legs', 'Legs')] },
  { id: 'side-table', label: 'Side table', category: 'Side table', group: 'tables', kind: 'table', params: { shape: 'round', legs: 'pedestal' }, w: 20, d: 20, h: 22, slots: [wood('top', 'Top'), wood('legs', 'Base')] },
  { id: 'console', label: 'Console table', category: 'Console table', group: 'tables', kind: 'table', params: { legs: 'panel' }, w: 48, d: 14, h: 30, slots: [wood('top', 'Top'), wood('legs', 'Sides')] },
  { id: 'desk', label: 'Desk', category: 'Desk', group: 'tables', kind: 'table', params: { apron: false }, w: 48, d: 24, h: 30, slots: [wood('top', 'Top'), wood('legs', 'Legs')] },
  { id: 'nightstand', label: 'Nightstand', category: 'Nightstand', group: 'storage', kind: 'casegood', params: { cols: 1, rows: 2, legs: 'taper' }, w: 22, d: 16, h: 24, slots: [wood('body', 'Body'), wood('fronts', 'Drawer fronts')] },
  { id: 'dresser', label: 'Dresser', category: 'Dresser', group: 'storage', kind: 'casegood', params: { cols: 2, rows: 3, legs: 'taper' }, w: 60, d: 18, h: 32, slots: [wood('body', 'Body'), wood('fronts', 'Drawer fronts')] },
  { id: 'cabinet', label: 'Cabinet or sideboard', category: 'Sideboard', group: 'storage', kind: 'casegood', params: { rows: 1, fronts: 'doors', legs: 'taper' }, w: 64, d: 18, h: 30, slots: [wood('body', 'Body'), wood('fronts', 'Doors')] },
  { id: 'bookcase', label: 'Bookcase', category: 'Bookcase', group: 'storage', kind: 'casegood', params: { fronts: 'open', legs: 'none' }, w: 31, d: 12, h: 72, slots: [wood('body', 'Body')] },
  { id: 'wardrobe', label: 'Wardrobe', category: 'Wardrobe', group: 'storage', kind: 'casegood', params: { cols: 2, rows: 1, fronts: 'doors' }, w: 40, d: 22, h: 78, slots: [wood('body', 'Body'), wood('fronts', 'Doors')] },
  { id: 'rug', label: 'Rug', category: 'Rug', group: 'rugs', kind: 'rug', params: { pattern: 'border' }, placement: 'rug', w: 96, d: 120, h: 0.5, slots: [{ part: 'body', label: 'Color', kind: 'paint', value: 'fabric:#d9d2c3' }, { part: 'accent', label: 'Pattern color', kind: 'paint', value: 'fabric:#a39a88' }] },
  { id: 'floor-lamp', label: 'Floor lamp', category: 'Floor lamp', group: 'lighting', kind: 'lamp', params: { style: 'floor' }, w: 15, d: 15, h: 62, slots: [{ part: 'base', label: 'Base', kind: 'metal', value: 'metal:black' }] },
  { id: 'table-lamp', label: 'Table lamp', category: 'Table lamp', group: 'lighting', kind: 'lamp', params: { style: 'table' }, placement: 'surface', w: 13, d: 13, h: 24, slots: [{ part: 'base', label: 'Base', kind: 'ceramic', value: 'ceramic:#e9e4da' }] },
  // the size is the light without its cord; it starts 36 in above a 30 in dining table
  { id: 'pendant', label: 'Pendant light', category: 'Pendant light', group: 'lighting', kind: 'pendant', params: { style: 'drum' }, placement: 'ceiling', defaultElev: 66, w: 18, d: 18, h: 10, slots: [{ part: 'shade', label: 'Shade', kind: 'fabric', value: 'fabric:#ece6d9:linen' }, { part: 'metal', label: 'Cord and canopy', kind: 'metal', value: 'metal:black' }] },
  { id: 'plant', label: 'Plant', category: 'Plant', group: 'decor', kind: 'plant', w: 24, d: 24, h: 60, slots: [{ part: 'pot', label: 'Pot', kind: 'ceramic', value: 'ceramic:#e9e4da' }] },
  { id: 'tabletop-plant', label: 'Small plant for a table or shelf', category: 'Tabletop', group: 'decor', kind: 'houseplant', placement: 'surface', w: 9, d: 9, h: 11, slots: [{ part: 'pot', label: 'Pot', kind: 'ceramic', value: 'ceramic:#e9e4da' }] },
  { id: 'vase', label: 'Vase', category: 'Tabletop', group: 'decor', kind: 'vase', params: { shape: 'round', stems: 'none' }, placement: 'surface', w: 7, d: 7, h: 11, slots: [{ part: 'body', label: 'Color', kind: 'ceramic', value: 'ceramic:#e9e4da' }] },
  { id: 'tabletop', label: 'Something small for a table or shelf (plain block)', category: 'Tabletop', group: 'decor', placement: 'surface', w: 10, d: 8, h: 6, slots: [{ part: 'body', label: 'Color', kind: 'paint', value: 'paint:#b9b2a6' }] },
  { id: 'art', label: 'Wall art', category: 'Wall art', group: 'decor', kind: 'art', placement: 'wall', defaultElev: 57, w: 30, d: 1.5, h: 40, slots: [wood('frame', 'Frame', 'black'), { part: 'b', label: 'Main color', kind: 'paint', value: 'paint:#2f4858' }] },
  { id: 'mirror', label: 'Wall mirror', category: 'Mirror', group: 'decor', kind: 'mirror', params: { shape: 'rect' }, placement: 'wall', defaultElev: 60, w: 24, d: 1, h: 36, slots: [{ part: 'frame', label: 'Frame', kind: 'metal', value: 'metal:black' }] },
  { id: 'floor-mirror', label: 'Floor mirror', category: 'Mirror', group: 'decor', kind: 'mirror', params: { shape: 'rect', lean: true }, w: 24, d: 8, h: 68, slots: [{ part: 'frame', label: 'Frame', kind: 'metal', value: 'metal:black' }] },
  { id: 'curtains', label: 'Curtains', category: 'Curtains', group: 'decor', kind: 'curtains', placement: 'wall', defaultElev: 48, w: 96, d: 4, h: 94, slots: [fabric('body', 'Fabric')] },
  { id: 'other', label: 'Something else (plain block)', category: 'Other', group: 'other', w: 30, d: 20, h: 30, slots: [{ part: 'body', label: 'Color', kind: 'paint', value: 'paint:#b9b2a6' }] }
];

export const pieceType = (id: string | undefined): PieceType => PIECE_TYPES.find((t) => t.id === id) || PIECE_TYPES[PIECE_TYPES.length - 1];

export interface PieceDraft {
  id?: string;
  type: string;
  name: string;
  brand: string;
  w: number;
  d: number;
  h: number;
  confirmed: boolean;
  finish: FinishMap;
  price: string;
  link: string;
  notes: string;
}

export function draftFor(type: PieceType): PieceDraft {
  return {
    type: type.id, name: '', brand: '', w: type.w, d: type.d, h: type.h, confirmed: true,
    finish: Object.fromEntries(type.slots.map((s) => [s.part, s.value])), price: '', link: '', notes: ''
  };
}

/** Reopens one of your own pieces for editing. */
export function draftFromItem(item: CatalogItem): PieceDraft {
  const type = pieceType(item.preset);
  return {
    id: item.id, type: type.id, name: item.name, brand: item.brand || '',
    w: item.original?.w ?? item.w, d: item.original?.d ?? item.d, h: item.original?.h ?? item.h,
    confirmed: !item.estimate,
    finish: { ...Object.fromEntries(type.slots.map((s) => [s.part, s.value])), ...(item.finish || {}) },
    price: item.price || '', link: item.link || '', notes: item.notes || ''
  };
}

/** Checks a draft. Returns a message for the first problem, or null when it can be saved. */
export function draftProblem(d: PieceDraft): string | null {
  if (!d.name.trim()) return 'Give the piece a name.';
  for (const [label, v] of [['Width', d.w], ['Depth', d.d], ['Height', d.h]] as const) {
    if (!Number.isFinite(v) || v <= 0) return `${label} needs to be a number above zero.`;
    if (v > 600) return `${label} is over 50 feet. Sizes are in inches.`;
  }
  if (d.link.trim() && !/^https?:\/\//i.test(d.link.trim())) return 'The link should start with http:// or https://.';
  return null;
}

/** Turns a checked draft into a catalog item. */
export function itemFromDraft(d: PieceDraft): Omit<CatalogItem, 'id'> & { id?: string } {
  const t = pieceType(d.type);
  const item: Omit<CatalogItem, 'id'> & { id?: string } = {
    id: d.id,
    preset: t.id,
    name: d.name.trim(),
    category: t.category,
    group: t.group,
    w: d.w, d: d.d, h: d.h,
    finish: { ...d.finish }
  };
  if (d.brand.trim()) item.brand = d.brand.trim();
  if (t.kind) item.kind = t.kind;
  if (t.params) item.params = t.params;
  if (t.placement) item.placement = t.placement;
  if (t.placement === 'wall') item.mount = 'wall';
  if (t.defaultElev != null) item.defaultElev = t.defaultElev;
  if (!t.kind) item.color = (d.finish.body || '').split(':')[1];
  if (!d.confirmed) item.estimate = 'Size not confirmed yet. Measure it, or ask the seller for the width, depth and height.';
  if (d.price.trim()) item.price = d.price.trim();
  if (d.link.trim()) item.link = d.link.trim();
  if (d.notes.trim()) item.notes = d.notes.trim();
  return item;
}
