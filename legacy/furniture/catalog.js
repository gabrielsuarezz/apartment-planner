/*
  Furniture catalog. Sizes are in inches and never depend on a floor plan, so every
  item works in any apartment. w = width (side to side), d = depth (head/back to
  foot/front), h = height. `model` names a builder in js/furniture.js; items without
  a dedicated model render as a block at true size.
*/
window.FURNITURE_CATALOG = window.FURNITURE_CATALOG || [];
window.FURNITURE_CATALOG.push({
  id: 'cb2-drommen-queen',
  name: 'Drommen Queen Bed',
  brand: 'CB2',
  category: 'Bed',
  model: 'drommen',
  w: 65.25,
  d: 91.5,
  h: 33.5,
  material: 'Solid acacia frame, ivory poly/linen headboard cushion',
  price: 'Retailed $899–$1,099 (discontinued; look for it used)',
  designer: 'Jannis Ellenberger',
  notes: 'Overall size from CB2’s listing. Rail height (about 9.5 in), leg angles and cushion size are estimated from listing photos. The extra depth beyond the 80 in mattress comes from the backward-leaning headboard posts. Shown with a 10 in queen mattress and bedding.',
  sources: [
    'https://www.cb2.com/drommen-acacia-wood-platform-queen-bed/s213816',
    'https://www.spacejoy.com/product-view/queen-beds/drommen-acacia-wood-queen-bed-5ed7a627b9652a001d489c5a'
  ],
  options: { bedding: true }
});

window.FURNITURE_CATALOG.push({
  id: 'ikea-stockholm-oval-walnut',
  name: 'STOCKHOLM Oval Coffee Table',
  brand: 'IKEA',
  category: 'Coffee table',
  model: 'stockholmOval',
  w: 70.875,
  d: 23.25,
  h: 15.75,
  material: 'Fiberboard top with walnut veneer, solid walnut legs, unbleached paper-cord shelf panel, powder-coated steel underframe',
  price: '$449.99 at IKEA US (article 702.397.10)',
  designer: 'Ola Wihlborg',
  notes: 'Length, width and height are IKEA’s published figures (180 × 59 × 40 cm). IKEA does not publish the shelf height, top thickness, or leg size and placement, so those are estimated from listing photos: shelf about 10 in off the floor, top about 3/4 in thick, legs inset about 14 in from each end. Max load on the top is 44 lb (20 kg).',
  sources: [
    'https://www.ikea.com/us/en/p/stockholm-coffee-table-walnut-veneer-70239710/',
    'https://www.ikea.com/gb/en/p/-70239710/'
  ]
});

window.FURNITURE_CATALOG.push({
  id: 'tv-4k-led',
  name: 'TV',
  brand: 'Sized like Samsung DU7200',
  category: 'TV',
  model: 'tv',
  mount: 'wall',
  sizes: {
    55: { w: 48.6, h: 28.0, d: 2.4 },
    65: { w: 57.2, h: 32.8, d: 2.4 },
    75: { w: 66.0, h: 37.9, d: 2.4 }
  },
  defaultSize: 65,
  defaultElev: 42,
  w: 57.2,
  d: 2.4,
  h: 32.8,
  material: 'Slim LED panel, wall-mounted',
  notes: 'Sizes are the screen diagonal. Body dimensions are Samsung’s 2024 Crystal UHD DU7200 without its stand (55": 48.6 × 28 × 2.4 in, 65": 57.2 × 32.8 × 2.4 in, 75": 66 × 37.9 × 2.4 in). Most current LED TVs of the same size are within about an inch; the 75" figures came from a single listing. Height is measured to the center of the screen.',
  sources: [
    'https://www.displayspecifications.com/en/model/acb13ab0',
    'https://www.hdtvmagazine.com/equipment/tvs/samsung/un65du7200fxza/',
    'https://www.hdtvmagazine.com/equipment/tvs/samsung/un75du7200fxza/'
  ]
});

window.FURNITURE_CATALOG.push({
  id: 'offerup-curved-boucle-sofa',
  name: 'Curved Bouclé Sofa',
  brand: 'OfferUp listing · maker unknown',
  category: 'Sofa',
  model: 'crescentBoucle',
  w: 96,
  d: 38,
  h: 30,
  estimate: 'Size estimated from listing photos, not confirmed. Likely range: 90–100" wide, 36–40" deep, 29–31" high. Ask the seller to measure width, depth and height.',
  material: 'Ivory bouclé, smooth curved back, single bench seat, arms built from three stacked rolls, plinth base',
  notes: 'Maker not identified. Ruled out after comparing photos: Saloni Bibendum (channelled all over), 6ixth Sense Croissant (vertical channels), Love Decors crescent sofa (smooth arms). Comes with one square and two round flecked pillows in the listing photos.',
  sources: ['https://offerup.com/item/detail/d20305a8-80d2-3d7c-8c07-017e65a2f85f']
});

window.FURNITURE_CATALOG.push({
  id: 'offerup-stacked-swivel-chair',
  name: 'Stacked Bouclé Swivel Chair',
  brand: 'Seen in the same listing · maker unknown',
  category: 'Accent chair',
  model: 'stackedSwivel',
  w: 34,
  d: 32,
  h: 29,
  estimate: 'Size estimated from listing photos, not confirmed. Likely range: 32–36" wide, 30–34" deep, 28–31" high.',
  material: 'Ivory bouclé, three stacked rolls around a round seat, swivel base',
  notes: 'Shown in the sofa listing photos; check with the seller whether it is included.',
  sources: ['https://offerup.com/item/detail/d20305a8-80d2-3d7c-8c07-017e65a2f85f']
});

window.FURNITURE_CATALOG.push({
  id: 'secretlab-magnus-pro',
  name: 'MAGNUS Pro Sit-to-Stand Desk',
  brand: 'Secretlab',
  category: 'Desk',
  model: 'magnusPro',
  w: 59.1,
  d: 27.6,
  h: 29,
  heightRange: [25.6, 49.2],
  defaultElev: 29,
  material: 'All-metal sit-to-stand desk, steel desktop and frame',
  price: 'About $799 for the standard 59.1" size',
  notes: 'Desktop size (59.1 × 27.6 in) and height range (25.6–49.2 in) are Secretlab’s published figures. Weight rating 265 lb. Column and foot positions are not published and are estimated from photos. The “BATMN” in the linked SKU most likely refers to the Batman (Dark Knight) desk mat; the product page did not load, so the model shows a plain dark mat.',
  sources: [
    'https://secretlab.co/products/magnus-pro?sku=4MPB2-B15B-BATMN',
    'https://secretlab.co/magnuspro',
    'https://secretlab.eu/products/magnus-pro'
  ],
  options: { mat: true }
});

window.FURNITURE_CATALOG.push({
  id: 'secretlab-titan-evo',
  name: 'TITAN Evo',
  brand: 'Secretlab',
  category: 'Desk chair',
  model: 'titanEvo',
  sizes: {
    Small: { label: 'Small', w: 27.6, d: 27.6, h: 50.6, wheel: 27.6, seatH: 19.1, seatW: 20.9, seatD: 18.9, backL: 32.3, backW: 20.0, arm: 27.6 },
    Regular: { label: 'Regular', w: 29.1, d: 27.6, h: 52.1, wheel: 27.6, seatH: 19.1, seatW: 22.0, seatD: 19.3, backL: 33.5, backW: 21.0, arm: 29.1 },
    XL: { label: 'XL', w: 31.5, d: 31.5, h: 54.0, wheel: 31.5, seatH: 19.8, seatW: 22.8, seatD: 19.7, backL: 35.0, backW: 22.0, arm: 30.5 }
  },
  defaultSize: 'Regular',
  w: 29.1,
  d: 27.6,
  h: 52.1,
  material: 'Steel frame, cold-cure foam, NEO Hybrid Leatherette (shown in black), aluminum wheelbase',
  notes: 'Sizes come from Secretlab’s TITAN Evo spec sheet. Footprint is the wider of the armrest span (max) and the wheelbase. Seat shown at mid height (Small/Regular 17.7–20.5 in, XL 18.1–21.9 in). Regular fits 5’7”–6’2” and under 220 lb; Small under 5’6”; XL 5’11”–6’9”. No specific model was picked, so this is the TITAN Evo, Secretlab’s main chair.',
  sources: ['https://assets.secretlab.co/assets/secretlab_titan_evo_nano_gen_technical_spec_24_02_2025.pdf']
});

/* Starting layouts per floor plan: x, y = footprint center in plan feet; rot in degrees,
   0 = back/head toward plan north, -90 = toward east. Saved edits replace these. */
window.DEFAULT_LAYOUTS = window.DEFAULT_LAYOUTS || {};
window.DEFAULT_LAYOUTS['portofino-b1'] = [
  { id: 'b1-bed', item: 'cb2-drommen-queen', x: 34.42, y: 15.98, rot: -90 },
  { id: 'b1-coffee', item: 'ikea-stockholm-oval-walnut', x: 21.5, y: 15.0, rot: 90 },
  { id: 'b1-tv-living', item: 'tv-4k-led', size: 65, elev: 42, x: 26.7125, y: 15.0, rot: -90 },
  { id: 'b1-tv-primary', item: 'tv-4k-led', size: 55, elev: 48, x: 27.2875, y: 15.98, rot: 90 },
  { id: 'b1-sofa', item: 'offerup-curved-boucle-sofa', x: 17.4, y: 15.6, rot: 90 },
  { id: 'b1-desk', item: 'secretlab-magnus-pro', x: 7.6, y: 2.615, rot: 0 },
  { id: 'b1-desk-chair', item: 'secretlab-titan-evo', size: 'Regular', x: 7.6, y: 4.95, rot: 180 }
];
