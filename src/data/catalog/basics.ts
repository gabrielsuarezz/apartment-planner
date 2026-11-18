/*
  Stand-ins: generic pieces at typical sizes, for sketching a room before the real thing is
  picked. None of these is a specific product. Sizes are common retail dimensions in inches
  (mattress sizes are the US standards), every item is tagged `generic`, and the app labels
  them "Typical size". Swap one for a real piece, or correct its size in the app.
*/
import type { CatalogItem, FinishMap, ItemGroup, Variant } from '../../model/types';

const NOTE = 'A stand-in at a typical size, not a specific product. Measure the real piece before relying on the fit.';

type Basic = Omit<CatalogItem, 'generic' | 'notes'> & { notes?: string };
const basic = (b: Basic): CatalogItem => ({ ...b, generic: true, notes: b.notes ? `${b.notes} ${NOTE}` : NOTE });

const v = (id: string, name: string, swatch: string, finish: FinishMap): Variant => ({ id, name, swatch, finish });

const FABRICS: [string, string, string][] = [
  ['oatmeal', 'Oatmeal', '#d8d0c0'],
  ['ivory', 'Ivory bouclé', '#ece6d9'],
  ['gray', 'Warm gray', '#9a968f'],
  ['charcoal', 'Charcoal', '#4a4a4c'],
  ['sage', 'Sage', '#93a48c'],
  ['navy', 'Navy', '#2c3e57'],
  ['rust', 'Rust', '#a65a3c']
];
const upholstery = (partName = 'body'): Variant[] => [
  ...FABRICS.map(([id, name, c]) => v(id, name, c, { [partName]: `fabric:${c}:${id === 'ivory' ? 'boucle' : 'linen'}` })),
  v('cognac', 'Cognac leather', '#8a5a3a', { [partName]: 'leather:#8a5a3a' })
];

const WOODS: [string, string, string][] = [
  ['oak', 'Oak', '#c9a878'],
  ['walnut', 'Walnut', '#7b5034'],
  ['white', 'White', '#ece9e2'],
  ['black', 'Black', '#262220'],
  ['ash', 'Ash', '#dccba9']
];
const woods = (...parts: string[]): Variant[] =>
  WOODS.map(([id, name, c]) => v(id, name, c, Object.fromEntries(parts.map((p) => [p, `wood:${id}`]))));

const g = (group: ItemGroup, category: string) => ({ group, category });

const seating: CatalogItem[] = [
  basic({ id: 'basic-sofa-3', name: 'Sofa, 3 seats', ...g('seating', 'Sofa'), kind: 'sofa', w: 84, d: 36, h: 33, params: { seats: 3, arms: 'track' }, finish: { legs: 'wood:walnut' }, variants: upholstery() }),
  basic({ id: 'basic-sofa-apartment', name: 'Apartment sofa', ...g('seating', 'Sofa'), kind: 'sofa', w: 72, d: 34, h: 32, params: { seats: 2, arms: 'slim', legs: 'metal' }, finish: { legs: 'metal:black' }, variants: upholstery() }),
  basic({ id: 'basic-loveseat', name: 'Loveseat', ...g('seating', 'Sofa'), kind: 'sofa', w: 60, d: 35, h: 33, params: { seats: 2, arms: 'round' }, finish: { legs: 'wood:walnut' }, variants: upholstery() }),
  basic({ id: 'basic-sectional-right', name: 'Sectional, chaise on the right', ...g('seating', 'Sofa'), kind: 'sofa', w: 104, d: 64, h: 33, params: { seats: 3, arms: 'track', chaise: 'right', bodyDepth: 37, legs: 'block' }, finish: { legs: 'wood:walnut' }, variants: upholstery(), notes: 'Right and left are as you face it.' }),
  basic({ id: 'basic-sectional-left', name: 'Sectional, chaise on the left', ...g('seating', 'Sofa'), kind: 'sofa', w: 104, d: 64, h: 33, params: { seats: 3, arms: 'track', chaise: 'left', bodyDepth: 37, legs: 'block' }, finish: { legs: 'wood:walnut' }, variants: upholstery(), notes: 'Right and left are as you face it.' }),
  basic({ id: 'basic-armchair', name: 'Armchair', ...g('seating', 'Accent chair'), kind: 'sofa', w: 32, d: 34, h: 32, params: { seats: 1, arms: 'track' }, finish: { legs: 'wood:walnut' }, variants: upholstery() }),
  basic({ id: 'basic-lounge-chair', name: 'Armless lounge chair', ...g('seating', 'Accent chair'), kind: 'sofa', w: 27, d: 31, h: 30, params: { seats: 1, arms: 'none', back: 'tight', legs: 'metal', seatHeight: 16 }, finish: { legs: 'metal:black' }, variants: upholstery() }),
  basic({ id: 'basic-ottoman', name: 'Ottoman', ...g('seating', 'Ottoman'), kind: 'ottoman', w: 32, d: 24, h: 17, finish: { legs: 'wood:walnut' }, variants: upholstery() }),
  basic({ id: 'basic-pouf', name: 'Round pouf', ...g('seating', 'Ottoman'), kind: 'ottoman', w: 22, d: 22, h: 16, params: { shape: 'round', legs: 'none' }, variants: upholstery() }),
  basic({ id: 'basic-dining-chair', name: 'Dining chair', ...g('seating', 'Dining chair'), kind: 'chair', w: 18, d: 21, h: 33, params: { style: 'dining', back: 'solid' }, variants: woods('frame') }),
  basic({ id: 'basic-dining-chair-slat', name: 'Dining chair, spindle back', ...g('seating', 'Dining chair'), kind: 'chair', w: 18, d: 20, h: 34, params: { style: 'dining', back: 'slat' }, variants: woods('frame') }),
  basic({ id: 'basic-dining-chair-padded', name: 'Dining chair, upholstered', ...g('seating', 'Dining chair'), kind: 'chair', w: 19, d: 23, h: 33, params: { style: 'dining', back: 'solid', pad: true }, finish: { frame: 'wood:walnut' }, variants: upholstery('seat') }),
  basic({ id: 'basic-counter-stool', name: 'Counter stool', ...g('seating', 'Stool'), kind: 'chair', w: 16, d: 16, h: 26, params: { style: 'stool', seat: 'round' }, variants: woods('frame'), notes: 'Counter height: the seat is 26 in, for a 36 in counter.' }),
  basic({ id: 'basic-counter-stool-back', name: 'Counter stool with back', ...g('seating', 'Stool'), kind: 'chair', w: 17, d: 19, h: 38, params: { style: 'stool', back: 'solid', seatHeight: 26, pad: true }, finish: { frame: 'wood:black' }, variants: upholstery('seat'), notes: 'Counter height: the seat is 26 in, for a 36 in counter.' }),
  basic({ id: 'basic-bar-stool', name: 'Bar stool', ...g('seating', 'Stool'), kind: 'chair', w: 16, d: 16, h: 30, params: { style: 'stool', seat: 'round', legs: 'metal' }, finish: { frame: 'metal:black' }, variants: woods('frame'), notes: 'Bar height: the seat is 30 in, for a 42 in bar.' }),
  basic({ id: 'basic-bench', name: 'Bench', ...g('seating', 'Bench'), kind: 'chair', w: 48, d: 16, h: 18, params: { style: 'bench' }, variants: woods('frame') }),
  basic({ id: 'basic-desk-chair', name: 'Desk chair', ...g('seating', 'Desk chair'), kind: 'chair', w: 25, d: 25, h: 38, params: { style: 'office', seatHeight: 19 }, finish: { frame: 'metal:black' }, variants: upholstery('seat') })
];

const bedSizes: [string, string, number, number, string][] = [
  ['twin', 'Twin bed', 41, 78, '38 × 75 in mattress.'],
  ['full', 'Full bed', 57, 78, '54 × 75 in mattress.'],
  ['queen', 'Queen bed', 63, 83, '60 × 80 in mattress.'],
  ['king', 'King bed', 79, 83, '76 × 80 in mattress.'],
  ['cal-king', 'California king bed', 75, 87, '72 × 84 in mattress.']
];
const beds: CatalogItem[] = [
  ...bedSizes.map(([id, name, w, d, note]) => basic({ id: `basic-bed-${id}`, name, ...g('beds', 'Bed'), kind: 'bed', w, d, h: 44, params: { headboard: 'panel' }, variants: woods('frame'), notes: `${note} The frame adds about 3 in each way.` })),
  basic({ id: 'basic-bed-queen-upholstered', name: 'Queen bed, upholstered', ...g('beds', 'Bed'), kind: 'bed', w: 64, d: 86, h: 50, params: { headboard: 'upholstered', frame: 'legs' }, finish: { frame: 'wood:walnut' }, variants: upholstery('headboard'), notes: '60 × 80 in mattress.' }),
  basic({ id: 'basic-bed-queen-platform', name: 'Queen platform bed, no headboard', ...g('beds', 'Bed'), kind: 'bed', w: 63, d: 81, h: 12, params: { headboard: 'none', railHeight: 10 }, variants: woods('frame'), notes: '60 × 80 in mattress. Height is to the top of the frame.' })
];

const tables: CatalogItem[] = [
  basic({ id: 'basic-dining-4', name: 'Dining table, seats 4', ...g('tables', 'Dining table'), kind: 'table', w: 48, d: 30, h: 30, variants: woods('top', 'legs') }),
  basic({ id: 'basic-dining-6', name: 'Dining table, seats 6', ...g('tables', 'Dining table'), kind: 'table', w: 72, d: 36, h: 30, variants: woods('top', 'legs') }),
  basic({ id: 'basic-dining-round', name: 'Round dining table', ...g('tables', 'Dining table'), kind: 'table', w: 42, d: 42, h: 30, params: { shape: 'round', legs: 'pedestal' }, variants: [...woods('top', 'legs'), v('marble', 'Marble top', '#f1efea', { top: 'stone:marble', legs: 'metal:black' })] }),
  basic({ id: 'basic-coffee-rect', name: 'Coffee table', ...g('tables', 'Coffee table'), kind: 'table', w: 48, d: 24, h: 17, params: { shelf: true }, variants: woods('top', 'legs') }),
  basic({ id: 'basic-coffee-round', name: 'Round coffee table', ...g('tables', 'Coffee table'), kind: 'table', w: 36, d: 36, h: 16, params: { shape: 'round' }, variants: [...woods('top', 'legs'), v('marble', 'Marble top', '#f1efea', { top: 'stone:marble', legs: 'metal:brass' })] }),
  basic({ id: 'basic-side-table', name: 'Side table', ...g('tables', 'Side table'), kind: 'table', w: 20, d: 20, h: 22, params: { shape: 'round', legs: 'pedestal' }, variants: [...woods('top', 'legs'), v('black-metal', 'Black metal', '#1d1e20', { top: 'metal:black', legs: 'metal:black' })] }),
  basic({ id: 'basic-console', name: 'Console table', ...g('tables', 'Console table'), kind: 'table', w: 48, d: 14, h: 30, params: { legs: 'panel' }, variants: woods('top', 'legs') }),
  basic({ id: 'basic-desk-48', name: 'Desk, 48 in', ...g('tables', 'Desk'), kind: 'table', w: 48, d: 24, h: 30, params: { apron: false }, variants: [...woods('top', 'legs'), v('white-black', 'White top, black legs', '#ece9e2', { top: 'wood:white', legs: 'metal:black' })] }),
  basic({ id: 'basic-desk-60', name: 'Desk, 60 in', ...g('tables', 'Desk'), kind: 'table', w: 60, d: 30, h: 30, params: { legs: 'trestle' }, variants: woods('top', 'legs') })
];

const storage: CatalogItem[] = [
  basic({ id: 'basic-nightstand', name: 'Nightstand', ...g('storage', 'Nightstand'), kind: 'casegood', w: 22, d: 16, h: 24, params: { cols: 1, rows: 2, legs: 'taper' }, variants: woods('body', 'fronts', 'legs') }),
  basic({ id: 'basic-dresser-6', name: 'Dresser, 6 drawers', ...g('storage', 'Dresser'), kind: 'casegood', w: 60, d: 18, h: 32, params: { cols: 2, rows: 3, legs: 'taper' }, variants: woods('body', 'fronts', 'legs') }),
  basic({ id: 'basic-chest-5', name: 'Tall chest, 5 drawers', ...g('storage', 'Dresser'), kind: 'casegood', w: 34, d: 18, h: 48, params: { cols: 1, rows: 5, legs: 'plinth' }, variants: woods('body', 'fronts') }),
  basic({ id: 'basic-sideboard', name: 'Sideboard', ...g('storage', 'Sideboard'), kind: 'casegood', w: 64, d: 18, h: 30, params: { cols: 4, rows: 1, fronts: 'doors', legs: 'taper' }, variants: woods('body', 'fronts', 'legs') }),
  basic({ id: 'basic-media-console', name: 'Media console', ...g('storage', 'Media console'), kind: 'casegood', w: 60, d: 16, h: 22, params: { cols: 3, rows: 1, fronts: 'doors', legs: 'metal', handles: 'none' }, finish: { legs: 'metal:black' }, variants: woods('body', 'fronts') }),
  basic({ id: 'basic-bookcase', name: 'Bookcase', ...g('storage', 'Bookcase'), kind: 'casegood', w: 31, d: 12, h: 72, params: { cols: 1, rows: 5, fronts: 'open', legs: 'none' }, variants: woods('body', 'top') }),
  basic({ id: 'basic-bookcase-wide', name: 'Wide bookcase', ...g('storage', 'Bookcase'), kind: 'casegood', w: 60, d: 13, h: 72, params: { cols: 2, rows: 5, fronts: 'open', legs: 'none' }, variants: woods('body', 'top') }),
  basic({ id: 'basic-cube-shelf', name: 'Cube shelf, 2 × 4', ...g('storage', 'Bookcase'), kind: 'casegood', w: 30, d: 15, h: 58, params: { cols: 2, rows: 4, fronts: 'open', legs: 'none' }, variants: woods('body', 'top') }),
  basic({ id: 'basic-wardrobe', name: 'Wardrobe', ...g('storage', 'Wardrobe'), kind: 'casegood', w: 40, d: 22, h: 78, params: { cols: 2, rows: 1, fronts: 'doors', legs: 'plinth' }, variants: woods('body', 'fronts') })
];

// Hanging lights. Their height setting (elev) is how far the bottom of the light is off the floor;
// the size is the light itself, and the cord runs up to whatever ceiling the room has.
const HANGS = 'Hangs from the ceiling. Raise and Lower set how far its bottom is off the floor: usually 30 to 36 in above a dining tabletop, and at least 7 ft over a walkway.';
const OVER_TABLE = `${HANGS} It starts 36 in above a standard 30 in dining table.`;
const OVERHEAD = `${HANGS} It starts at 7 ft, clear of heads in a living area or walkway.`;
const pendant = { ...g('lighting', 'Pendant light'), kind: 'pendant', placement: 'ceiling' as const };
const pendants: CatalogItem[] = [
  basic({ id: 'basic-pendant-drum', name: 'Drum pendant, 20 in', ...pendant, defaultElev: 84, w: 20, d: 20, h: 11, params: { style: 'drum' }, variants: [
    v('ivory', 'Ivory linen', '#ece6d9', { shade: 'fabric:#ece6d9:linen', metal: 'metal:white' }),
    v('oatmeal', 'Oatmeal linen, brass', '#d8d0c0', { shade: 'fabric:#d8d0c0:linen', metal: 'metal:brass' }),
    v('charcoal', 'Charcoal linen', '#4a4a4c', { shade: 'fabric:#4a4a4c:linen', metal: 'metal:black' }),
    v('navy', 'Navy linen, brass', '#2c3e57', { shade: 'fabric:#2c3e57:linen', metal: 'metal:brass' })
  ], notes: OVERHEAD }),
  basic({ id: 'basic-pendant-globe', name: 'Globe pendant, 12 in', ...pendant, defaultElev: 84, w: 12, d: 12, h: 15, params: { style: 'globe' }, variants: [
    v('opal-brass', 'Opal glass, brass', '#b8935a', { shade: 'paper:#f6f2ea', metal: 'metal:brass' }),
    v('opal-black', 'Opal glass, black', '#1d1e20', { shade: 'paper:#f6f2ea', metal: 'metal:black' }),
    v('opal-chrome', 'Opal glass, chrome', '#dfe3e6', { shade: 'paper:#f6f2ea', metal: 'metal:chrome' }),
    v('clear-brass', 'Clear glass, brass', '#cfe3ea', { shade: 'glass', metal: 'metal:brass' })
  ], notes: `${OVERHEAD} The height includes the fitter that holds the glass.` }),
  basic({ id: 'basic-pendant-dome', name: 'Dome pendant, 16 in', ...pendant, defaultElev: 66, w: 16, d: 16, h: 10, params: { style: 'dome' }, variants: [
    v('black', 'Black', '#1d1e20', { shade: 'metal:black', metal: 'metal:black' }),
    v('white', 'White', '#f1f0ec', { shade: 'metal:white', metal: 'metal:white' }),
    v('brass', 'Brass', '#b8935a', { shade: 'metal:brass', metal: 'metal:brass' }),
    v('sage', 'Sage, brass', '#93a48c', { shade: 'paint:#93a48c', metal: 'metal:brass' })
  ], notes: OVER_TABLE }),
  basic({ id: 'basic-pendant-cone', name: 'Cone pendant, 12 in', ...pendant, defaultElev: 66, w: 12, d: 12, h: 13, params: { style: 'cone' }, variants: [
    v('black', 'Black metal', '#1d1e20', { shade: 'metal:black', metal: 'metal:black' }),
    v('white', 'White metal', '#f1f0ec', { shade: 'metal:white', metal: 'metal:white' }),
    v('brass', 'Brass', '#b8935a', { shade: 'metal:brass', metal: 'metal:brass' }),
    v('paper', 'White paper', '#f4ead8', { shade: 'paper:#f4ead8', metal: 'metal:white' })
  ], notes: `${OVER_TABLE} Over a kitchen island it is often hung in twos or threes.` }),
  basic({ id: 'basic-pendant-linear', name: 'Linear pendant, 48 in', ...pendant, defaultElev: 66, w: 48, d: 5, h: 3, params: { style: 'linear' }, variants: [
    v('black', 'Black', '#1d1e20', { shade: 'metal:black', metal: 'metal:black' }),
    v('brass', 'Brass', '#b8935a', { shade: 'metal:brass', metal: 'metal:brass' }),
    v('white', 'White', '#f1f0ec', { shade: 'metal:white', metal: 'metal:white' })
  ], notes: `${OVER_TABLE} At 48 in long it suits a 72 in table for six. It hangs from two thin cables.` })
];

const lighting: CatalogItem[] = [
  basic({ id: 'basic-floor-lamp', name: 'Floor lamp', ...g('lighting', 'Floor lamp'), kind: 'lamp', w: 15, d: 15, h: 62, params: { style: 'floor' }, variants: [v('black', 'Black', '#1d1e20', { base: 'metal:black' }), v('brass', 'Brass', '#b8935a', { base: 'metal:brass' }), v('white', 'White', '#f1f0ec', { base: 'metal:white' })] }),
  basic({ id: 'basic-arc-lamp', name: 'Arc floor lamp', ...g('lighting', 'Floor lamp'), kind: 'lamp', w: 60, d: 14, h: 78, params: { style: 'arc', shade: 'cone' }, variants: [v('brass', 'Brass', '#b8935a', { base: 'stone:marble', shade: 'paper:#f4ead8' }), v('black', 'Black', '#1d1e20', { base: 'stone:black', shade: 'paper:#ece5d6' })], notes: 'The base sits at one end and the shade hangs over the other.' }),
  basic({ id: 'basic-tripod-lamp', name: 'Tripod floor lamp', ...g('lighting', 'Floor lamp'), kind: 'lamp', w: 22, d: 22, h: 60, params: { style: 'tripod' }, variants: woods('base') }),
  basic({ id: 'basic-table-lamp', name: 'Table lamp', ...g('lighting', 'Table lamp'), kind: 'lamp', placement: 'surface', w: 13, d: 13, h: 24, params: { style: 'table' }, variants: [v('cream', 'Cream ceramic', '#e9e4da', { base: 'ceramic:#e9e4da' }), v('navy', 'Navy ceramic', '#2c3e57', { base: 'ceramic:#2c3e57' }), v('sage', 'Sage ceramic', '#93a48c', { base: 'ceramic:#93a48c' })] }),
  ...pendants
];

const rugColors = (): Variant[] => [
  v('natural', 'Natural', '#d9d2c3', { body: 'fabric:#d9d2c3', accent: 'fabric:#a39a88' }),
  v('gray', 'Gray', '#a8a6a1', { body: 'fabric:#a8a6a1', accent: 'fabric:#6f6d69' }),
  v('navy', 'Navy', '#2c3e57', { body: 'fabric:#2c3e57', accent: 'fabric:#d9d2c3' }),
  v('rust', 'Rust', '#a65a3c', { body: 'fabric:#a65a3c', accent: 'fabric:#e4d6bf' }),
  v('sage', 'Sage', '#93a48c', { body: 'fabric:#93a48c', accent: 'fabric:#e9e4d8' })
];
const rugSizes: [string, string, number, number, string][] = [
  ['5x8', 'Rug, 5 × 8 ft', 60, 96, 'border'],
  ['6x9', 'Rug, 6 × 9 ft', 72, 108, 'solid'],
  ['8x10', 'Rug, 8 × 10 ft', 96, 120, 'medallion'],
  ['9x12', 'Rug, 9 × 12 ft', 108, 144, 'grid'],
  ['runner', 'Runner, 2.5 × 8 ft', 30, 96, 'stripe']
];
const rugs: CatalogItem[] = [
  ...rugSizes.map(([id, name, w, d, pattern]) => basic({ id: `basic-rug-${id}`, name, ...g('rugs', 'Rug'), kind: 'rug', placement: 'rug' as const, w, d, h: 0.5, params: { pattern }, variants: rugColors() })),
  basic({ id: 'basic-rug-round', name: 'Round rug, 6 ft', ...g('rugs', 'Rug'), kind: 'rug', placement: 'rug', w: 72, d: 72, h: 0.5, params: { shape: 'round', pattern: 'solid' }, variants: rugColors() })
];

const palettes = (): Variant[] => [
  v('warm', 'Warm', '#b86b4b', { a: 'paint:#e6d5bd', b: 'paint:#b86b4b', c: 'paint:#3d4a52' }),
  v('cool', 'Cool', '#2f4858', { a: 'paint:#dfe6e3', b: 'paint:#2f4858', c: 'paint:#7fa3a0' }),
  v('mono', 'Black and white', '#2a2a2a', { a: 'paint:#f1efea', b: 'paint:#2a2a2a', c: 'paint:#8d8a84' }),
  v('green', 'Botanical', '#55834a', { a: 'paint:#eae6d6', b: 'paint:#55834a', c: 'paint:#c9a45a' })
];
const plantPots = (): Variant[] => [
  v('cream', 'Cream pot', '#e9e4da', { pot: 'ceramic:#e9e4da' }),
  v('terracotta', 'Terracotta pot', '#b86b4b', { pot: 'paint:#b86b4b' }),
  v('basket', 'Basket', '#c9a66b', { pot: 'wicker:#c9a66b' }),
  v('black', 'Black pot', '#26272a', { pot: 'ceramic:#26272a' })
];
const decor: CatalogItem[] = [
  basic({ id: 'basic-plant-fiddle', name: 'Fiddle-leaf fig', ...g('decor', 'Plant'), kind: 'plant', w: 28, d: 28, h: 66, params: { style: 'fiddle' }, variants: plantPots() }),
  basic({ id: 'basic-plant-palm', name: 'Indoor palm', ...g('decor', 'Plant'), kind: 'plant', w: 36, d: 36, h: 72, params: { style: 'palm' }, variants: plantPots() }),
  basic({ id: 'basic-plant-snake', name: 'Snake plant', ...g('decor', 'Plant'), kind: 'plant', w: 14, d: 14, h: 34, params: { style: 'snake' }, variants: plantPots() }),
  basic({ id: 'basic-plant-bush', name: 'Leafy floor plant', ...g('decor', 'Plant'), kind: 'plant', w: 22, d: 22, h: 30, params: { style: 'bush' }, variants: plantPots() }),
  basic({ id: 'basic-art-large', name: 'Wall art, 36 × 48 in', ...g('decor', 'Wall art'), kind: 'art', placement: 'wall', mount: 'wall', defaultElev: 57, w: 36, d: 1.5, h: 48, params: { style: 'abstract' }, variants: palettes(), notes: 'Hung with its center 57 in off the floor, the usual gallery height.' }),
  basic({ id: 'basic-art-landscape', name: 'Wall art, 40 × 28 in', ...g('decor', 'Wall art'), kind: 'art', placement: 'wall', mount: 'wall', defaultElev: 57, w: 40, d: 1.5, h: 28, params: { style: 'landscape' }, variants: palettes() }),
  basic({ id: 'basic-art-small', name: 'Wall art, 18 × 24 in', ...g('decor', 'Wall art'), kind: 'art', placement: 'wall', mount: 'wall', defaultElev: 57, w: 18, d: 1.2, h: 24, params: { style: 'lines', frame: 'thin' }, variants: palettes() }),
  basic({ id: 'basic-mirror-round', name: 'Round wall mirror, 30 in', ...g('decor', 'Mirror'), kind: 'mirror', placement: 'wall', mount: 'wall', defaultElev: 60, w: 30, d: 1, h: 30, params: { shape: 'round' }, variants: [v('black', 'Black', '#1d1e20', { frame: 'metal:black' }), v('brass', 'Brass', '#b8935a', { frame: 'metal:brass' }), v('oak', 'Oak', '#c9a878', { frame: 'wood:oak' })] }),
  basic({ id: 'basic-mirror-arch', name: 'Arched wall mirror', ...g('decor', 'Mirror'), kind: 'mirror', placement: 'wall', mount: 'wall', defaultElev: 54, w: 24, d: 1, h: 36, params: { shape: 'arch' }, variants: [v('black', 'Black', '#1d1e20', { frame: 'metal:black' }), v('brass', 'Brass', '#b8935a', { frame: 'metal:brass' })] }),
  basic({ id: 'basic-mirror-floor', name: 'Leaning floor mirror', ...g('decor', 'Mirror'), kind: 'mirror', w: 24, d: 8, h: 68, params: { shape: 'rect', lean: true }, variants: [v('black', 'Black', '#1d1e20', { frame: 'metal:black' }), v('oak', 'Oak', '#c9a878', { frame: 'wood:oak' }), v('brass', 'Brass', '#b8935a', { frame: 'metal:brass' })] }),
  basic({ id: 'basic-curtains', name: 'Curtains, pair', ...g('decor', 'Curtains'), kind: 'curtains', placement: 'wall', mount: 'wall', defaultElev: 48, w: 96, d: 4, h: 94, variants: [v('ivory', 'Ivory', '#e9e4d8', { body: 'fabric:#e9e4d8:linen' }), v('gray', 'Gray', '#9a968f', { body: 'fabric:#9a968f:linen' }), v('navy', 'Navy', '#2c3e57', { body: 'fabric:#2c3e57:velvet' }), v('sage', 'Sage', '#93a48c', { body: 'fabric:#93a48c:linen' })], notes: 'A 96 in rod covers a window up to about 7 ft wide. Raise or lower it to sit above the window.' }),
  basic({ id: 'basic-person', name: 'Person, 5 ft 6', ...g('decor', 'For scale'), kind: 'person', w: 20, d: 12, h: 66, notes: 'A figure to judge scale by.' }),
  basic({ id: 'basic-person-tall', name: 'Person, 6 ft', ...g('decor', 'For scale'), kind: 'person', w: 21, d: 12, h: 72, notes: 'A figure to judge scale by.' })
];

// Small things that rest on a table, shelf or counter (or on the floor when nothing is under them).
const SITS = 'Sits on whatever is under it: a table, a shelf, a counter.';
const vessels = (): Variant[] => [
  v('cream', 'Cream', '#e9e4da', { body: 'ceramic:#e9e4da' }),
  v('black', 'Matte black', '#26272a', { body: 'paint:#26272a' }),
  v('terracotta', 'Terracotta', '#b86b4b', { body: 'paint:#b86b4b' }),
  v('sage', 'Sage', '#93a48c', { body: 'ceramic:#93a48c' }),
  v('glass', 'Clear glass', '#cfe3ea', { body: 'glass' })
];
const tabletop: CatalogItem[] = [
  basic({ id: 'basic-plant-small', name: 'Small potted plant', ...g('decor', 'Tabletop'), kind: 'houseplant', placement: 'surface', w: 9, d: 9, h: 11, variants: plantPots(), notes: SITS }),
  basic({ id: 'basic-vase-branches', name: 'Vase with branches', ...g('decor', 'Tabletop'), kind: 'vase', placement: 'surface', w: 14, d: 14, h: 26, params: { shape: 'bottle', stems: 'branches' }, variants: vessels(), notes: SITS }),
  basic({ id: 'basic-vase-flowers', name: 'Vase of flowers', ...g('decor', 'Tabletop'), kind: 'vase', placement: 'surface', w: 10, d: 10, h: 15, params: { shape: 'round', stems: 'flowers' }, variants: [
    v('white', 'White blooms', '#f1ede4', { blooms: 'paint:#f1ede4' }),
    v('pink', 'Pink blooms', '#e3a6a6', { blooms: 'paint:#e3a6a6' }),
    v('yellow', 'Yellow blooms', '#e6c35a', { blooms: 'paint:#e6c35a' }),
    v('red', 'Red blooms', '#b3423a', { blooms: 'paint:#b3423a', body: 'paint:#26272a' })
  ], notes: SITS }),
  basic({ id: 'basic-vase-pampas', name: 'Vase with pampas grass', ...g('decor', 'Tabletop'), kind: 'vase', placement: 'surface', w: 14, d: 14, h: 30, params: { shape: 'cylinder', stems: 'grass' }, variants: vessels(), notes: SITS }),
  basic({ id: 'basic-vase', name: 'Vase, empty', ...g('decor', 'Tabletop'), kind: 'vase', placement: 'surface', w: 7, d: 7, h: 11, params: { shape: 'round', stems: 'none' }, variants: vessels(), notes: SITS }),
  basic({ id: 'basic-books', name: 'Stack of books', ...g('decor', 'Tabletop'), kind: 'books', placement: 'surface', w: 12, d: 9, h: 4.5, params: { count: 3 }, variants: [
    v('neutral', 'Neutral', '#e6d5bd', { a: 'paint:#3d4a52', b: 'paint:#e6d5bd', c: 'paint:#8a8f7a' }),
    v('blue', 'Blues', '#2f4858', { a: 'paint:#2f4858', b: 'paint:#7fa3a0', c: 'paint:#dfe6e3' }),
    v('warm', 'Warm', '#b86b4b', { a: 'paint:#b86b4b', b: 'paint:#e6c9a0', c: 'paint:#6a3a26' }),
    v('mono', 'Black and white', '#2a2a2a', { a: 'paint:#2a2a2a', b: 'paint:#f1efea', c: 'paint:#8d8a84' })
  ], notes: SITS }),
  basic({ id: 'basic-bowl', name: 'Decorative bowl', ...g('decor', 'Tabletop'), kind: 'bowl', placement: 'surface', w: 12, d: 12, h: 4, variants: [
    v('walnut', 'Walnut', '#7b5034', { body: 'wood:walnut' }),
    v('marble', 'Marble', '#f1efea', { body: 'stone:marble' }),
    v('black', 'Black', '#26272a', { body: 'ceramic:#26272a' }),
    v('cream', 'Cream', '#e9e4da', { body: 'ceramic:#e9e4da' })
  ], notes: SITS }),
  basic({ id: 'basic-fruit-bowl', name: 'Fruit bowl', ...g('decor', 'Tabletop'), kind: 'bowl', placement: 'surface', w: 12, d: 12, h: 6.5, params: { fill: 'fruit' }, variants: [
    v('walnut', 'Walnut', '#7b5034', { body: 'wood:walnut' }),
    v('cream', 'Cream', '#e9e4da', { body: 'ceramic:#e9e4da' }),
    v('marble', 'Marble', '#f1efea', { body: 'stone:marble' })
  ], notes: SITS }),
  basic({ id: 'basic-candles', name: 'Candles on a tray', ...g('decor', 'Tabletop'), kind: 'candles', placement: 'surface', w: 11, d: 5, h: 8, params: { count: 3 }, variants: [
    v('brass', 'Brass tray', '#b8935a', { tray: 'metal:brass' }),
    v('black', 'Black tray', '#1d1e20', { tray: 'metal:black' }),
    v('marble', 'Marble tray', '#f1efea', { tray: 'stone:marble' })
  ], notes: SITS })
];

export const basics: CatalogItem[] = [...seating, ...beds, ...tables, ...storage, ...lighting, ...rugs, ...decor, ...tabletop];
