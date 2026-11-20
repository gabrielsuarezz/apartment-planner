/*
  Mid-century modern: stand-ins in the style of the 1950s and 60s, for trying the look in a
  room and for ideas. Like the other stand-ins, none of these is a specific product or a copy
  of a named design; sizes are typical for the kind of piece. Each note says what makes the
  piece mid-century and what to search for when shopping for the real thing.

  The marks of the style used here: tapered legs splayed out from the body, warm woods (teak,
  walnut, rosewood), slim arms and tight or button-tufted backs, molded shell seats, tulip-style
  pedestal bases, sliding and slatted credenza doors, brass, and colors like mustard, olive,
  teal and burnt orange against cream.
*/
import type { CatalogItem, FinishMap, ItemGroup, Variant } from '../../model/types';

const NOTE = 'A stand-in at a typical size, not a specific product. Measure the real piece before relying on the fit.';
type Mcm = Omit<CatalogItem, 'generic' | 'notes' | 'style'> & { look: string; notes?: string };
const mcm = ({ look, notes, ...b }: Mcm): CatalogItem => ({
  ...b,
  generic: true,
  style: 'midcentury',
  notes: [notes, `Look for: ${look}.`, NOTE].filter(Boolean).join(' ')
});

const v = (id: string, name: string, swatch: string, finish: FinishMap): Variant => ({ id, name, swatch, finish });
const g = (group: ItemGroup, category: string) => ({ group, category });

// The period's upholstery: earthy brights against cream, plus leather.
const FABRICS: [string, string, string, string][] = [
  ['mustard', 'Mustard', '#c9952e', 'velvet'],
  ['olive', 'Olive', '#6f7140', 'linen'],
  ['teal', 'Teal', '#2f6f73', 'velvet'],
  ['orange', 'Burnt orange', '#b4562c', 'linen'],
  ['cream', 'Cream bouclé', '#ece4d2', 'boucle'],
  ['charcoal', 'Charcoal tweed', '#45464a', 'knit'],
  ['blue', 'Slate blue', '#4d6380', 'linen']
];
const fabrics = (part = 'body'): Variant[] => [
  ...FABRICS.map(([id, name, c, weave]) => v(id, name, c, { [part]: `fabric:${c}:${weave}` })),
  v('cognac', 'Cognac leather', '#8a5a3a', { [part]: 'leather:#8a5a3a' })
];

const WOODS: [string, string, string][] = [
  ['teak', 'Teak', '#a8713f'],
  ['walnut', 'Walnut', '#7b5034'],
  ['rosewood', 'Rosewood', '#5c2f22'],
  ['oak', 'Light oak', '#c9a878']
];
const woods = (...parts: string[]): Variant[] =>
  WOODS.map(([id, name, c]) => v(id, name, c, Object.fromEntries(parts.map((p) => [p, `wood:${id}`]))));

// Molded shells came in bright, glossy colors.
const SHELLS: [string, string, string][] = [
  ['white', 'White', '#efebe2'],
  ['mustard', 'Mustard', '#d3a03a'],
  ['orange', 'Orange', '#d2652f'],
  ['teal', 'Teal', '#2f7a7c'],
  ['seafoam', 'Sea foam', '#a9c7b5'],
  ['black', 'Black', '#222224']
];
const shells = (): Variant[] => SHELLS.map(([id, name, c]) => v(id, name, c, { shell: `paint:${c}:gloss` }));

const seating: CatalogItem[] = [
  mcm({ id: 'mcm-sofa-tufted', name: 'Tufted sofa, bench seat', ...g('seating', 'Sofa'), kind: 'sofa', w: 84, d: 34, h: 31,
    params: { seats: 3, arms: 'slim', back: 'tight', tufted: true, bench: true, legs: 'splay', legHeight: 7, seatHeight: 17 },
    finish: { legs: 'wood:walnut' }, variants: fabrics(),
    look: 'a low, long sofa with a button-tufted back, one bench cushion, slim arms and splayed walnut legs' }),
  mcm({ id: 'mcm-sofa-danish', name: 'Danish sofa, wood arms', ...g('seating', 'Sofa'), kind: 'sofa', w: 78, d: 32, h: 30,
    params: { seats: 3, arms: 'wood', legs: 'splay', legHeight: 7, seatHeight: 17 },
    finish: { legs: 'wood:teak' }, variants: fabrics(),
    look: 'a "Danish" or "Scandinavian" teak sofa: an exposed wooden frame with open arms and loose cushions' }),
  mcm({ id: 'mcm-loveseat', name: 'Tufted loveseat', ...g('seating', 'Sofa'), kind: 'sofa', w: 60, d: 32, h: 31,
    params: { seats: 2, arms: 'slim', back: 'tight', tufted: true, bench: true, legs: 'splay', legHeight: 7, seatHeight: 17 },
    finish: { legs: 'wood:walnut' }, variants: fabrics(),
    look: 'a compact tufted settee on tapered legs, good for a small living room or a bedroom' }),
  mcm({ id: 'mcm-daybed', name: 'Daybed, armless', ...g('seating', 'Sofa'), kind: 'sofa', w: 74, d: 30, h: 29,
    params: { seats: 3, arms: 'none', back: 'tight', tufted: true, bench: true, legs: 'splay', legHeight: 8, seatHeight: 17 },
    finish: { legs: 'wood:walnut' }, variants: fabrics(),
    look: 'an armless tufted daybed or "bench sofa", which also works as a guest bed' }),
  mcm({ id: 'mcm-armchair-danish', name: 'Danish armchair, wood arms', ...g('seating', 'Accent chair'), kind: 'sofa', w: 28, d: 31, h: 30,
    params: { seats: 1, arms: 'wood', legs: 'splay', legHeight: 7, seatHeight: 17 },
    finish: { legs: 'wood:teak' }, variants: fabrics(),
    look: 'a teak lounge chair with open wooden arms and loose seat and back cushions' }),
  mcm({ id: 'mcm-armchair-tufted', name: 'Tufted accent chair', ...g('seating', 'Accent chair'), kind: 'sofa', w: 29, d: 31, h: 31,
    params: { seats: 1, arms: 'slim', back: 'tight', tufted: true, legs: 'splay', legHeight: 7, seatHeight: 17 },
    finish: { legs: 'wood:walnut' }, variants: fabrics(),
    look: 'a small tufted armchair in velvet or bouclé, on tapered splayed legs' }),
  mcm({ id: 'mcm-lounge-chair', name: 'Plywood lounge chair', ...g('seating', 'Accent chair'), kind: 'lounge', w: 33, d: 33, h: 33,
    finish: { shell: 'wood:walnut', body: 'leather:#2b211c', base: 'metal:black' }, variants: [
      v('walnut-black', 'Walnut, black leather', '#2b211c', { shell: 'wood:walnut', body: 'leather:#2b211c' }),
      v('rosewood-black', 'Rosewood, black leather', '#5c2f22', { shell: 'wood:rosewood', body: 'leather:#2b211c' }),
      v('walnut-cognac', 'Walnut, cognac leather', '#8a5a3a', { shell: 'wood:walnut', body: 'leather:#8a5a3a' }),
      v('oak-white', 'Light oak, white leather', '#ece6da', { shell: 'wood:oak', body: 'leather:#e9e3d6' })
    ],
    look: 'a molded plywood lounge chair with leather cushions on a swivel base; often sold with a matching ottoman' }),
  mcm({ id: 'mcm-lounge-ottoman', name: 'Lounge ottoman', ...g('seating', 'Ottoman'), kind: 'lounge', w: 26, d: 22, h: 16, params: { ottoman: true },
    finish: { shell: 'wood:walnut', body: 'leather:#2b211c', base: 'metal:black' }, variants: [
      v('walnut-black', 'Walnut, black leather', '#2b211c', { shell: 'wood:walnut', body: 'leather:#2b211c' }),
      v('rosewood-black', 'Rosewood, black leather', '#5c2f22', { shell: 'wood:rosewood', body: 'leather:#2b211c' }),
      v('walnut-cognac', 'Walnut, cognac leather', '#8a5a3a', { shell: 'wood:walnut', body: 'leather:#8a5a3a' }),
      v('oak-white', 'Light oak, white leather', '#ece6da', { shell: 'wood:oak', body: 'leather:#e9e3d6' })
    ],
    look: 'the footstool that goes with a plywood lounge chair; set it about a foot in front of the chair' }),
  mcm({ id: 'mcm-shell-side', name: 'Shell side chair, dowel legs', ...g('seating', 'Dining chair'), kind: 'shellchair', w: 18.5, d: 22, h: 31,
    params: { base: 'dowel' }, finish: { legs: 'wood:walnut', metal: 'metal:black' }, variants: shells(),
    look: 'a molded plastic or fiberglass "shell" side chair on wooden dowel legs with a wire frame' }),
  mcm({ id: 'mcm-shell-arm', name: 'Shell armchair, dowel legs', ...g('seating', 'Dining chair'), kind: 'shellchair', w: 25, d: 24, h: 31,
    params: { base: 'dowel', arms: true }, finish: { legs: 'wood:walnut', metal: 'metal:black' }, variants: shells(),
    look: 'a molded shell armchair; at the ends of a dining table, or as a desk chair' }),
  mcm({ id: 'mcm-shell-wire', name: 'Shell armchair, wire base', ...g('seating', 'Accent chair'), kind: 'shellchair', w: 25, d: 24, h: 31,
    params: { base: 'wire', arms: true, pad: true }, finish: { metal: 'metal:chrome', seat: 'fabric:#45464a:knit' }, variants: shells(),
    look: 'a shell armchair on a chrome wire base, with a seat pad' }),
  mcm({ id: 'mcm-shell-rocker', name: 'Shell rocker', ...g('seating', 'Accent chair'), kind: 'shellchair', w: 25, d: 27, h: 28,
    params: { base: 'rocker', arms: true }, finish: { legs: 'wood:maple', metal: 'metal:black' }, variants: shells(),
    look: 'a molded shell rocking chair on maple runners, a classic for a nursery or reading corner' }),
  mcm({ id: 'mcm-shell-tulip', name: 'Shell armchair, pedestal base', ...g('seating', 'Dining chair'), kind: 'shellchair', w: 25, d: 23, h: 31,
    params: { base: 'pedestal', arms: true, pad: true }, finish: { metal: 'metal:white', seat: 'fabric:#c9952e:velvet' }, variants: shells(),
    look: 'a "tulip" style chair: a molded seat on one flared pedestal, usually white, with a seat cushion' }),
  mcm({ id: 'mcm-dining-chair', name: 'Dining chair, curved back', ...g('seating', 'Dining chair'), kind: 'chair', w: 21, d: 20, h: 30,
    params: { style: 'dining', back: 'curve', pad: true }, finish: { frame: 'wood:teak', seat: 'fabric:#c9952e:linen' }, variants: woods('frame'),
    look: 'a Danish dining chair with a curved, bent-wood back rail and an upholstered or woven seat' }),
  mcm({ id: 'mcm-counter-stool', name: 'Counter stool, curved back', ...g('seating', 'Stool'), kind: 'chair', w: 18, d: 18, h: 35,
    params: { style: 'stool', back: 'curve', seatHeight: 26, pad: true }, finish: { frame: 'wood:walnut', seat: 'leather:#8a5a3a' }, variants: woods('frame'),
    notes: 'Counter height: the seat is 26 in, for a 36 in counter.',
    look: 'a walnut counter stool with a low curved back and a leather seat' })
];

const beds: CatalogItem[] = [
  mcm({ id: 'mcm-bed-queen', name: 'Queen bed, splayed legs', ...g('beds', 'Bed'), kind: 'bed', w: 64, d: 86, h: 38,
    params: { headboard: 'panel', frame: 'splay' }, variants: woods('frame'), notes: '60 × 80 in mattress.',
    look: 'a low walnut or teak platform bed with a simple panel headboard and tapered splayed legs' }),
  mcm({ id: 'mcm-bed-cane', name: 'Queen bed, cane headboard', ...g('beds', 'Bed'), kind: 'bed', w: 65, d: 86, h: 44,
    params: { headboard: 'cane', frame: 'splay' }, variants: woods('frame'), notes: '60 × 80 in mattress.',
    look: 'a bed with a woven cane (rattan) headboard in a wooden frame' }),
  mcm({ id: 'mcm-bed-king', name: 'King bed, splayed legs', ...g('beds', 'Bed'), kind: 'bed', w: 80, d: 86, h: 38,
    params: { headboard: 'panel', frame: 'splay' }, variants: woods('frame'), notes: '76 × 80 in mattress.',
    look: 'a low king platform bed in walnut with tapered legs' })
];

const tulipTops = (): Variant[] => [
  v('marble', 'Marble, white base', '#f1efea', { top: 'stone:marble', legs: 'metal:white' }),
  v('white', 'White, white base', '#efebe2', { top: 'paint:#efebe2:gloss', legs: 'metal:white' }),
  v('walnut', 'Walnut, white base', '#7b5034', { top: 'wood:walnut', legs: 'metal:white' }),
  v('black-marble', 'Black marble, black base', '#26272a', { top: 'stone:black', legs: 'metal:black' })
];

const tables: CatalogItem[] = [
  mcm({ id: 'mcm-coffee-surfboard', name: 'Surfboard coffee table', ...g('tables', 'Coffee table'), kind: 'table', w: 58, d: 22, h: 15,
    params: { shape: 'oval', legs: 'splay', topThickness: 1.2 }, variants: woods('top', 'legs'),
    look: 'a long, narrow oval "surfboard" coffee table in teak or walnut on splayed legs' }),
  mcm({ id: 'mcm-coffee-glass', name: 'Round coffee table, glass top', ...g('tables', 'Coffee table'), kind: 'table', w: 36, d: 36, h: 16,
    params: { shape: 'round', legs: 'splay', shelf: true }, finish: { top: 'glass', legs: 'wood:walnut' }, variants: [
      v('walnut', 'Walnut', '#7b5034', { top: 'glass', legs: 'wood:walnut' }),
      v('teak', 'Teak', '#a8713f', { top: 'glass', legs: 'wood:teak' }),
      v('brass', 'Brass', '#b8935a', { top: 'glass', legs: 'metal:brass' })
    ],
    look: 'a round glass-topped coffee table on a wooden or brass base, which keeps a small room open' }),
  mcm({ id: 'mcm-coffee-tulip', name: 'Oval tulip coffee table', ...g('tables', 'Coffee table'), kind: 'table', w: 42, d: 28, h: 15,
    params: { shape: 'oval', legs: 'tulip' }, variants: tulipTops(),
    look: 'an oval marble coffee table on a single flared "tulip" pedestal' }),
  mcm({ id: 'mcm-dining-tulip-round', name: 'Round tulip dining table', ...g('tables', 'Dining table'), kind: 'table', w: 42, d: 42, h: 29,
    params: { shape: 'round', legs: 'tulip' }, variants: tulipTops(), notes: 'Seats 4. A 48 in top seats 4 to 5.',
    look: 'a round "tulip" pedestal dining table; the single stem leaves room for legs and chairs' }),
  mcm({ id: 'mcm-dining-tulip-oval', name: 'Oval tulip dining table', ...g('tables', 'Dining table'), kind: 'table', w: 72, d: 42, h: 29,
    params: { shape: 'oval', legs: 'tulip' }, variants: tulipTops(), notes: 'Seats 6.',
    look: 'an oval pedestal dining table for six in marble or laminate' }),
  mcm({ id: 'mcm-dining-teak', name: 'Teak dining table, splayed legs', ...g('tables', 'Dining table'), kind: 'table', w: 66, d: 36, h: 29.5,
    params: { legs: 'splay' }, variants: woods('top', 'legs'), notes: 'Seats 6. Many vintage ones have leaves that extend them.',
    look: 'a teak or walnut extension dining table with rounded corners and tapered legs' }),
  mcm({ id: 'mcm-side-tulip', name: 'Tulip side table', ...g('tables', 'Side table'), kind: 'table', w: 20, d: 20, h: 21,
    params: { shape: 'round', legs: 'tulip' }, variants: tulipTops(),
    look: 'a small round pedestal side table with a marble top' }),
  mcm({ id: 'mcm-side-splay', name: 'Round side table with shelf', ...g('tables', 'Side table'), kind: 'table', w: 22, d: 22, h: 22,
    params: { shape: 'round', legs: 'splay', shelf: true }, variants: woods('top', 'legs'),
    look: 'a two-tier round side table in walnut or teak on tapered legs' }),
  mcm({ id: 'mcm-desk', name: 'Writing desk, splayed legs', ...g('tables', 'Desk'), kind: 'table', w: 48, d: 22, h: 30,
    params: { legs: 'splay' }, variants: woods('top', 'legs'),
    look: 'a slim walnut writing desk on splayed legs, sometimes with a drawer or two under the top' })
];

const storage: CatalogItem[] = [
  mcm({ id: 'mcm-credenza-sliding', name: 'Credenza, sliding doors', ...g('storage', 'Sideboard'), kind: 'casegood', w: 66, d: 18, h: 30,
    params: { cols: 3, fronts: 'sliding', legs: 'splay', handles: 'finger' }, variants: woods('body', 'fronts', 'legs'),
    look: 'a teak or walnut credenza with sliding doors and routed finger pulls, on tapered legs' }),
  mcm({ id: 'mcm-credenza-mixed', name: 'Credenza, doors and drawers', ...g('storage', 'Sideboard'), kind: 'casegood', w: 72, d: 18, h: 30,
    params: { cols: 4, rows: 3, fronts: 'mixed', legs: 'frame', handles: 'tab' }, finish: { handles: 'metal:brass' }, variants: woods('body', 'fronts', 'legs'),
    look: 'a long sideboard with a door at each end, a bank of drawers in the middle, small brass pulls and an open base' }),
  mcm({ id: 'mcm-sideboard-slat', name: 'Slatted sideboard', ...g('storage', 'Sideboard'), kind: 'casegood', w: 60, d: 18, h: 30,
    params: { cols: 3, fronts: 'slats', legs: 'splay', handles: 'none' }, variants: woods('body', 'fronts', 'legs'),
    look: 'a sideboard with vertical slatted (fluted) doors; push-to-open doors keep the front clean' }),
  mcm({ id: 'mcm-media', name: 'Low media credenza', ...g('storage', 'Media console'), kind: 'casegood', w: 70, d: 17, h: 22,
    params: { cols: 3, fronts: 'sliding', legs: 'frame', handles: 'finger' }, finish: { legs: 'metal:black' }, variants: woods('body', 'fronts'),
    look: 'a long, low media console in walnut on a slim black or brass stand, under a wall TV' }),
  mcm({ id: 'mcm-dresser-6', name: 'Lowboy dresser, 6 drawers', ...g('storage', 'Dresser'), kind: 'casegood', w: 60, d: 18, h: 32,
    params: { cols: 2, rows: 3, legs: 'splay', handles: 'finger' }, variants: woods('body', 'fronts', 'legs'),
    look: 'a six- or nine-drawer "lowboy" dresser with sculpted finger pulls and tapered legs' }),
  mcm({ id: 'mcm-highboy', name: 'Tall chest, 6 drawers', ...g('storage', 'Dresser'), kind: 'casegood', w: 34, d: 18, h: 48,
    params: { cols: 1, rows: 6, legs: 'splay', handles: 'tab' }, finish: { handles: 'metal:brass' }, variants: woods('body', 'fronts', 'legs'),
    look: 'a "highboy" tall chest with small brass tab pulls' }),
  mcm({ id: 'mcm-nightstand', name: 'Nightstand, 2 drawers', ...g('storage', 'Nightstand'), kind: 'casegood', w: 20, d: 16, h: 24,
    params: { cols: 1, rows: 2, legs: 'splay', handles: 'finger' }, variants: woods('body', 'fronts', 'legs'),
    look: 'a small walnut nightstand with finger-pull drawers on splayed legs; often sold in pairs' }),
  mcm({ id: 'mcm-bar-cabinet', name: 'Bar cabinet', ...g('storage', 'Sideboard'), kind: 'casegood', w: 36, d: 18, h: 40,
    params: { cols: 2, rows: 1, fronts: 'slats', legs: 'splay', handles: 'tab' }, finish: { handles: 'metal:brass' }, variants: woods('body', 'fronts', 'legs'),
    look: 'a raised bar cabinet with fluted doors, brass pulls and space for glasses inside' }),
  mcm({ id: 'mcm-bookcase', name: 'Open bookcase on legs', ...g('storage', 'Bookcase'), kind: 'casegood', w: 36, d: 13, h: 60,
    params: { cols: 1, rows: 4, fronts: 'open', legs: 'splay', legHeight: 6 }, variants: woods('body', 'top', 'legs'),
    look: 'an open walnut bookcase on legs, or a wall-mounted shelving system with brackets' })
];

const metals = (part: string): Variant[] => [
  v('brass', 'Brass', '#b8935a', { [part]: 'metal:brass' }),
  v('black', 'Black', '#1d1e20', { [part]: 'metal:black' }),
  v('chrome', 'Chrome', '#dfe3e6', { [part]: 'metal:chrome' })
];
const HANGS = 'Hangs from the ceiling. Raise and Lower set how far its bottom is off the floor.';
const lighting: CatalogItem[] = [
  mcm({ id: 'mcm-sputnik', name: 'Sputnik chandelier', ...g('lighting', 'Pendant light'), kind: 'pendant', placement: 'ceiling', defaultElev: 78, w: 26, d: 26, h: 22,
    params: { style: 'sputnik' }, finish: { shade: 'metal:brass', metal: 'metal:brass' }, variants: [
      v('brass', 'Brass', '#b8935a', { shade: 'metal:brass', metal: 'metal:brass' }),
      v('black', 'Black', '#1d1e20', { shade: 'metal:black', metal: 'metal:black' }),
      v('chrome', 'Chrome', '#dfe3e6', { shade: 'metal:chrome', metal: 'metal:chrome' })
    ], notes: `${HANGS} Over a dining table, lower it to about 30 in above the top.`,
    look: 'a "sputnik" chandelier: a center ball with arms ending in bare globe bulbs' }),
  mcm({ id: 'mcm-saucer', name: 'Saucer pendant, 24 in', ...g('lighting', 'Pendant light'), kind: 'pendant', placement: 'ceiling', defaultElev: 84, w: 24, d: 24, h: 11,
    params: { style: 'saucer' }, finish: { shade: 'paper:#f6f2ea', metal: 'metal:white' }, notes: HANGS,
    look: 'a "saucer" or "bubble" pendant, a wide soft-white shade that spreads an even glow' }),
  mcm({ id: 'mcm-cone-pendant', name: 'Cone pendant, brass', ...g('lighting', 'Pendant light'), kind: 'pendant', placement: 'ceiling', defaultElev: 66, w: 12, d: 12, h: 13,
    params: { style: 'cone' }, finish: { shade: 'metal:brass', metal: 'metal:brass' }, variants: [
      v('brass', 'Brass', '#b8935a', { shade: 'metal:brass', metal: 'metal:brass' }),
      v('mustard', 'Mustard', '#d3a03a', { shade: 'paint:#d3a03a', metal: 'metal:brass' }),
      v('teal', 'Teal', '#2f7a7c', { shade: 'paint:#2f7a7c', metal: 'metal:brass' }),
      v('orange', 'Orange', '#d2652f', { shade: 'paint:#d2652f', metal: 'metal:brass' })
    ], notes: `${HANGS} Over a kitchen island, hang two or three in a row.`,
    look: 'enameled metal cone pendants in a period color, with brass fittings' }),
  mcm({ id: 'mcm-mushroom-lamp', name: 'Mushroom table lamp', ...g('lighting', 'Table lamp'), kind: 'lamp', placement: 'surface', w: 13, d: 13, h: 16,
    params: { style: 'mushroom' }, finish: { shade: 'paint:#efebe2:gloss', base: 'metal:brass' }, variants: [
      v('white', 'White', '#efebe2', { shade: 'paint:#efebe2:gloss' }),
      v('orange', 'Orange', '#d2652f', { shade: 'paint:#d2652f:gloss' }),
      v('mustard', 'Mustard', '#d3a03a', { shade: 'paint:#d3a03a:gloss' }),
      v('teal', 'Teal', '#2f7a7c', { shade: 'paint:#2f7a7c:gloss' })
    ], notes: 'Sits on whatever is under it: a table, a shelf, a counter.',
    look: 'a "mushroom" lamp with a glossy domed shade, in glass or enameled metal' }),
  mcm({ id: 'mcm-tripod-lamp', name: 'Teak tripod floor lamp', ...g('lighting', 'Floor lamp'), kind: 'lamp', w: 22, d: 22, h: 60,
    params: { style: 'tripod', shade: 'drum' }, finish: { base: 'wood:teak', shade: 'paper:#ece4d2' }, variants: woods('base'),
    look: 'a tripod floor lamp with teak legs and a linen drum shade' }),
  mcm({ id: 'mcm-arc-lamp', name: 'Arc lamp, brass dome', ...g('lighting', 'Floor lamp'), kind: 'lamp', w: 64, d: 15, h: 78,
    params: { style: 'arc', shade: 'cone' }, finish: { base: 'stone:marble', shade: 'metal:brass' }, variants: [
      v('brass', 'Brass, white marble', '#b8935a', { base: 'stone:marble', shade: 'metal:brass' }),
      v('chrome', 'Chrome, white marble', '#dfe3e6', { base: 'stone:marble', shade: 'metal:chrome' }),
      v('black', 'Black, black marble', '#1d1e20', { base: 'stone:black', shade: 'metal:black' })
    ], notes: 'The base sits at one end and the shade hangs over the other, over a sofa or a reading chair.',
    look: 'an arc floor lamp with a marble base and a metal dome shade' }),
  mcm({ id: 'mcm-globe-floor', name: 'Globe floor lamp', ...g('lighting', 'Floor lamp'), kind: 'lamp', w: 14, d: 14, h: 62,
    params: { style: 'floor', shade: 'globe' }, finish: { shade: 'paper:#f6f2ea' }, variants: metals('base'),
    look: 'a slim floor lamp topped with an opal glass globe' })
];

const PALETTES: [string, string, string, FinishMap][] = [
  ['sunny', 'Mustard and teal', '#c9952e', { a: 'paint:#efe6d2', b: 'paint:#c9952e', c: 'paint:#2f6f73' }],
  ['earth', 'Olive and orange', '#b4562c', { a: 'paint:#e9dfc8', b: 'paint:#6f7140', c: 'paint:#b4562c' }],
  ['night', 'Navy and coral', '#2c3e57', { a: 'paint:#efe8da', b: 'paint:#2c3e57', c: 'paint:#d9765a' }],
  ['mono', 'Black and cream', '#2a2a2a', { a: 'paint:#efe8da', b: 'paint:#2a2a2a', c: 'paint:#a39a88' }]
];
const palettes = (): Variant[] => PALETTES.map(([id, name, c, f]) => v(id, name, c, f));
const RUGS: [string, string, string, string][] = [
  ['mustard', 'Mustard on cream', '#e9dfc8', '#c9952e'],
  ['teal', 'Cream on teal', '#2f6f73', '#e9dfc8'],
  ['orange', 'Orange on cream', '#ece4d2', '#b4562c'],
  ['charcoal', 'Cream on charcoal', '#45464a', '#e2d8c3']
];
const rugColors = (): Variant[] => RUGS.map(([id, name, a, b]) => v(id, name, a, { body: `fabric:${a}`, accent: `fabric:${b}` }));

const decor: CatalogItem[] = [
  mcm({ id: 'mcm-sunburst', name: 'Sunburst mirror, 34 in', ...g('decor', 'Mirror'), kind: 'mirror', placement: 'wall', mount: 'wall', defaultElev: 60, w: 34, d: 1.5, h: 34,
    params: { shape: 'sunburst' }, finish: { frame: 'metal:brass' }, variants: [
      v('brass', 'Brass', '#b8935a', { frame: 'metal:brass' }),
      v('gold', 'Gold', '#c9a45a', { frame: 'metal:gold' }),
      v('black', 'Black', '#1d1e20', { frame: 'metal:black' })
    ],
    look: 'a starburst or sunburst mirror (or clock) over a credenza or sofa' }),
  mcm({ id: 'mcm-art-shapes', name: 'Wall art, shapes, 24 × 36 in', ...g('decor', 'Wall art'), kind: 'art', placement: 'wall', mount: 'wall', defaultElev: 57, w: 24, d: 1.2, h: 36,
    params: { style: 'shapes', frame: 'thin' }, finish: { frame: 'wood:walnut' }, variants: palettes(),
    look: 'mid-century abstract prints: bold circles, arcs and half moons in two or three colors' }),
  mcm({ id: 'mcm-art-shapes-wide', name: 'Wall art, shapes, 40 × 28 in', ...g('decor', 'Wall art'), kind: 'art', placement: 'wall', mount: 'wall', defaultElev: 57, w: 40, d: 1.5, h: 28,
    params: { style: 'shapes', frame: 'wide' }, finish: { frame: 'wood:walnut' }, variants: palettes(),
    look: 'a wide abstract print over a sofa, about two thirds of the sofa\'s width' }),
  mcm({ id: 'mcm-rug-atomic', name: 'Atomic rug, 8 × 10 ft', ...g('rugs', 'Rug'), kind: 'rug', placement: 'rug', w: 96, d: 120, h: 0.5,
    params: { pattern: 'atomic' }, variants: rugColors(),
    look: 'a rug scattered with starbursts and boomerangs, the "atomic age" pattern' }),
  mcm({ id: 'mcm-rug-diamond', name: 'Diamond rug, 6 × 9 ft', ...g('rugs', 'Rug'), kind: 'rug', placement: 'rug', w: 72, d: 108, h: 0.5,
    params: { pattern: 'diamond' }, variants: rugColors(),
    look: 'a wool rug with a diamond lattice or harlequin pattern' }),
  mcm({ id: 'mcm-rug-scallop', name: 'Scallop rug, 5 × 8 ft', ...g('rugs', 'Rug'), kind: 'rug', placement: 'rug', w: 60, d: 96, h: 0.5,
    params: { pattern: 'scallop' }, variants: rugColors(),
    look: 'a rug with rows of overlapping arcs (a "scallop" or "rainbow" pattern)' }),
  mcm({ id: 'mcm-bowl-teak', name: 'Teak bowl', ...g('decor', 'Tabletop'), kind: 'bowl', placement: 'surface', w: 12, d: 12, h: 4,
    finish: { body: 'wood:teak' }, variants: woods('body'), notes: 'Sits on whatever is under it: a table, a shelf, a counter.',
    look: 'a turned teak or walnut bowl on a coffee table or credenza' }),
  mcm({ id: 'mcm-vase-bottle', name: 'Glazed bottle vase', ...g('decor', 'Tabletop'), kind: 'vase', placement: 'surface', w: 7, d: 7, h: 14,
    params: { shape: 'bottle', stems: 'none' }, variants: [
      v('orange', 'Orange', '#d2652f', { body: 'ceramic:#d2652f' }),
      v('mustard', 'Mustard', '#d3a03a', { body: 'ceramic:#d3a03a' }),
      v('teal', 'Teal', '#2f7a7c', { body: 'ceramic:#2f7a7c' }),
      v('cream', 'Cream', '#efebe2', { body: 'ceramic:#efebe2' })
    ], notes: 'Sits on whatever is under it: a table, a shelf, a counter.',
    look: 'studio pottery bottle vases in glossy glazes, grouped in twos or threes' })
];

export const midcentury: CatalogItem[] = [...seating, ...beds, ...tables, ...storage, ...lighting, ...decor];
