/*
  Secondhand listings we are considering, each with its own model shaped from the seller's photos
  (engine/kit/listings). Published sizes come from the maker or a retailer; anything measured by
  a seller or judged from photos carries an `estimate` that says what to ask for.
*/
import type { CatalogItem, Variant } from '../../model/types';

const offerup = (id: string) => `https://offerup.com/item/detail/${id}`;
const facebook = (id: string) => `https://www.facebook.com/marketplace/item/${id}/`;

/** The two ways round a reversible chaise can go, as you face the sofa. */
const eitherSide = (swatch: string, first: 'left' | 'right'): Variant[] => {
  const left: Variant = { id: 'left', name: 'Chaise left', swatch, finish: {} }, right: Variant = { id: 'right', name: 'Chaise right', swatch, finish: {} };
  return first === 'left' ? [left, right] : [right, left];
};

/** Rooms To Go's East Side line: curved tub arms, a tufted back and a wooden rail on splayed legs. */
const EAST_SIDE = {
  arm: { w: 5.5, back: 25.5, front: 24.5, tuck: 4.2, ease: 3.2, r: 1.1 },
  back: 'tight', backThick: 7.5, lean: 0.3, legs: 'splay', legHeight: 6.2, rail: 1.5, seatHeight: 18.5, seatThick: 6.2, baseInset: 0.9
};

export const listings: CatalogItem[] = [
  /* ---------- couches ---------- */
  {
    id: 'listing-green-boucle-sectional',
    name: 'Green Bouclé Sectional',
    brand: 'OfferUp listing · maker unknown',
    category: 'Sofa',
    group: 'seating',
    kind: 'duo',
    w: 100,
    d: 62,
    h: 32,
    estimate: 'The listing gives no size and has one photo, so this is judged from that photo. Likely range: 94–106" wide, 58–66" deep at the chaise, 30–34" high. Ask the seller to measure the sofa and the chaise separately.',
    material: 'Dark green bouclé with piped edges, round tapered reddish wood legs',
    price: '$250 on OfferUp',
    link: offerup('1871827144'),
    params: { side: 'left', chaise: 33, bodyDepth: 34, seatHeight: 17, armHeight: 24 },
    finish: { body: 'fabric:#455c53:boucle', pillows: 'fabric:#455c53:boucle', legs: 'wood:mahogany' },
    notes: 'Two separate pieces: a sofa with one arm, and an armless chaise that stands beside it. The chaise looks backless in the photo, but its pillows cover that end, so check. The rear and the outside of the arm are not shown and are guessed.',
    sources: [offerup('1871827144')]
  },
  {
    id: 'listing-allmodern-mayme-blue',
    name: 'Mayme 112" Sofa & Chaise',
    brand: 'AllModern',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 112,
    d: 63,
    h: 31.9,
    material: 'Dust blue velvet, tapered walnut-tone legs, chaise on the right',
    price: '$225 on OfferUp (bought new for $1,754.80)',
    link: offerup('1871450869'),
    params: {
      side: 'right', bodyDepth: 38.5, chaise: 35, seats: 2, seatHeight: 17.5, seatThick: 7, legHeight: 5.5, legs: 'taper', baseInset: 2.6, tee: 5.5,
      arm: { w: 4.2, back: 28, front: 25.5, drop: 1, tuck: 3.4, ease: 1, r: 1.4 }, raked: 3, backTop: 27, cushionThick: 7.5, lean: 0.24, puff: 1.1
    },
    finish: { body: 'fabric:#5b798d:velvet', legs: 'wood:walnut' },
    notes: 'Overall size is the retail figure for this model, found for another color. Arm thickness, seat height (about 17.5 in) and leg height are estimated from the photos. Splits into two pieces for moving.',
    sources: [offerup('1871450869')]
  },
  {
    id: 'listing-brown-sleeper-sectional',
    name: 'Pull-Out Sleeper Sectional',
    brand: 'OfferUp listing · maker unknown',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 82,
    d: 60,
    h: 35,
    estimate: 'Width and height are the seller’s own estimate (82" and 35"). The seller says 50" deep when open, but in the photos the chaise reaches further than that, so it is drawn 60" deep. Ask for the chaise’s length, and the size of the bed when it is pulled out.',
    material: 'Brown-gray woven fabric, dark block feet, pull-out slab on a chrome tube, chaise on the left',
    price: '$350 on OfferUp',
    link: offerup('1873977432'),
    variantLabel: 'Bed',
    variants: [
      { id: 'closed', name: 'Tucked in', swatch: '#5a4a42', finish: {} },
      { id: 'open', name: 'Pulled out', swatch: '#5a4a42', finish: {} }
    ],
    params: {
      side: 'left', bodyDepth: 36, chaise: 29, seats: 1, backs: 2, seatHeight: 18, seatThick: 6, legHeight: 3.2, legs: 'wedge', baseInset: 0.8, tee: 6, teeChaise: true, pullout: true,
      arm: { w: 6, back: 28.5, front: 22.5, drop: 1.7, tuck: 2.4, ease: 1, r: 2.3 }, backTop: 30, backThick: 4.5, cushionThick: 7, lean: 0.14, puff: 0.9,
      pillows: [
        { at: -0.36, size: 18, part: 'pillows', turn: 0.25, roll: 0.1, forward: 0.5 }, { at: -0.24, size: 17, part: 'pillows', turn: 0.1, roll: -0.12, forward: 5 },
        { at: 0.36, size: 18, part: 'accent', turn: -0.2, roll: 0.12, forward: 0.5 }, { at: 0.25, size: 17, part: 'accent', turn: -0.2, roll: -0.08, forward: 5 }
      ]
    },
    finish: { body: 'fabric:#786358:linen', legs: 'wood:espresso', pillows: 'fabric:#e8e0d0:linen', accent: 'fabric:#efe8da:boucle', metal: 'metal:chrome' },
    notes: 'The listing calls it gray; the photos show a warm brown-gray. Two of the three photos look computer-staged, so the shape follows the real one. Pull it out to check it clears the coffee table.',
    sources: [offerup('1873977432')]
  },
  {
    id: 'listing-kevin-charles-grey',
    name: 'Gray Sectional with Chaise',
    brand: 'Kevin Charles, from City Furniture',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 115,
    d: 65,
    h: 34,
    estimate: 'All three figures are the seller’s own estimate; no published size was found. Ask them to measure the full width and the chaise, since 115" is a tight fit on most walls.',
    material: 'Gray-beige tweed, sloped track arms, loose back cushions, base down to the floor, chaise on the right',
    price: '$350 on OfferUp',
    link: offerup('1872159100'),
    params: {
      side: 'right', bodyDepth: 40, chaise: 38, seats: 2, seatHeight: 19, seatThick: 7.5, legHeight: 0.2, legs: 'none', baseInset: 1.4,
      arm: { w: 5.5, back: 28, front: 23.5, drop: 1, r: 1 }, backTop: 28, cushionThick: 8.5, lean: 0.2, puff: 1.5, cushionRound: 2.8
    },
    finish: { body: 'fabric:#aba59b:linen' },
    notes: 'The red and cream pillows and the throw in the photos are not modeled; ask whether they are included.',
    sources: [offerup('1872159100')]
  },
  {
    id: 'listing-rtg-east-side-orange',
    name: 'East Side Apartment Sofa',
    brand: 'Rooms To Go',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 77,
    d: 37,
    h: 34.25,
    material: 'Russet chenille, curved arms, tufted back, dark wood rail and splayed legs',
    price: '$275 on Facebook Marketplace',
    link: facebook('1702686851190095'),
    params: {
      ...EAST_SIDE, seats: 2, channels: 8,
      pillows: [
        { at: -0.36, size: 18, part: 'pillows', turn: 0.3 }, { at: 0.36, size: 18, part: 'pillows', turn: -0.3 },
        { at: -0.24, size: 17, part: 'accent', turn: 0.2, roll: -0.08, forward: 3.5 }, { at: 0.24, size: 17, part: 'accent', turn: -0.2, roll: 0.08, forward: 3.5 }
      ]
    },
    finish: { body: 'fabric:#ba6339:linen', legs: 'wood:espresso', base: 'wood:espresso', pillows: 'fabric:#33607a:linen', accent: 'fabric:#ffffff:ikat' },
    notes: 'The listing shows the size chart of the 91.25" sofa, but that one has three seat cushions and this one has two, which matches the 77" Apartment Sofa. Ask the seller to measure the width before counting on it.',
    sources: [facebook('1702686851190095'), 'https://www.roomstogo.com/furniture/product/east-side-russet-apartment-sofa/1014195P']
  },
  {
    id: 'listing-rtg-east-side-chaise-teal',
    name: 'East Side Chaise Sofa, Teal',
    brand: 'Rooms To Go',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 91.25,
    d: 64.5,
    h: 34.25,
    material: 'Teal chenille, curved arms, tufted back, medium brown rail and splayed legs, reversible chaise',
    price: '$350 on Facebook Marketplace',
    link: facebook('4479315232319522'),
    variantLabel: 'Layout',
    variants: eitherSide('#2c6f7a', 'left'),
    params: { ...EAST_SIDE, bodyDepth: 37, chaise: 26.5, seats: 2, channels: 9 },
    finish: { body: 'fabric:#3e767b:linen', legs: 'wood:#6b4630', base: 'wood:#6b4630' },
    notes: 'Overall size is Rooms To Go’s. The chaise can go on either side. How far the sofa part reaches (37 in) comes from the matching sofa.',
    sources: [facebook('4479315232319522'), 'https://www.roomstogo.com/furniture/product/east-side-teal-2-pc-sectional/1074181P']
  },
  {
    id: 'listing-rtg-east-side-chaise-blue',
    name: 'East Side Chaise Sofa, Blue',
    brand: 'Rooms To Go',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 91.25,
    d: 64.5,
    h: 34.25,
    material: 'Blue-teal woven fabric, curved arms, tufted back, walnut-tone rail and splayed legs, reversible chaise',
    price: '$375 on Facebook Marketplace',
    link: facebook('2087212595243174'),
    variantLabel: 'Layout',
    variants: eitherSide('#3c5f70', 'right'),
    params: {
      ...EAST_SIDE, bodyDepth: 37, chaise: 26.5, seats: 2, channels: 9,
      pillows: [{ at: 0.37, size: 18, part: 'accent', turn: -0.15 }, { at: -0.37, size: 18, part: 'accent', turn: 0.15 }]
    },
    finish: { body: 'fabric:#4f7184:linen', legs: 'wood:walnut', base: 'wood:walnut', accent: 'fabric:#ffffff:cubes' },
    notes: 'The same model as the teal one, but older, with light fraying on the chaise cushion. Overall size is Rooms To Go’s; this seller measured 93 in long. The chaise can go on either side.',
    sources: [facebook('2087212595243174'), 'https://www.roomstogo.com/furniture/product/east-side-teal-2-pc-sectional/1074181P']
  },
  {
    id: 'listing-mercury-row-orlowski-blue',
    name: 'Orlowski Sectional, Royal Blue',
    brand: 'Mercury Row, from Wayfair',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 102.3,
    d: 67,
    h: 31,
    estimate: 'Width and depth are the retail figures for this model with the chaise on the other side. Shops disagree on the height (24" or 31"), so ask the seller to measure floor to the top of the back.',
    material: 'Royal blue velvet, draped pillow arms, big loose cushions, thin chrome legs, chaise on the left',
    price: '$100 on Facebook Marketplace (the description asks $350 or best offer)',
    link: facebook('1138775435607051'),
    params: {
      side: 'left', bodyDepth: 38, chaise: 30, seats: 2, seatHeight: 18, seatThick: 7.5, legHeight: 5, legs: 'bar', baseInset: 0.8, tee: 6, teeChaise: true,
      arm: { w: 8.5, back: 26, front: 23, drop: 1, r: 1.2, pillow: 6 }, backTop: 25, cushionThick: 9, lean: 0.2, puff: 1.9, cushionRound: 3, seatRound: 2.4
    },
    finish: { body: 'fabric:#2e568f:velvet', legs: 'metal:chrome' },
    notes: 'Confirm the price: the headline and the description do not match.',
    sources: [facebook('1138775435607051')]
  },
  {
    id: 'listing-article-ceni-sofa',
    name: 'Ceni Sofa, Teal Blue',
    brand: 'Article',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 83,
    d: 35,
    h: 31,
    material: 'Teal blue woven fabric, thin angled arms with loose arm cushions, wood plinth and short tapered legs',
    price: '$300 on Facebook Marketplace, with the ottoman',
    link: facebook('1056220540095741'),
    params: {
      seats: 3, seatHeight: 17.5, seatThick: 6.5, legHeight: 4, legs: 'taper', plinth: 1.8, baseInset: 0.8,
      arm: { w: 8, shell: 2.4, back: 24.5, front: 23, drop: 1, tuck: 2.6, ease: 1, r: 0.9 }, backTop: 25.5, backThick: 4, cushionThick: 7, lean: 0.24, puff: 1.3
    },
    finish: { body: 'fabric:#33708b:linen', legs: 'wood:walnut', base: 'wood:walnut' },
    notes: 'Size from a retailer’s listing of the same sofa in another color; the seller measured 82 × 35 × 32 in. The matching ottoman is a separate piece in the catalog.',
    sources: [facebook('1056220540095741'), 'https://havenly.com/products/details/Ceni-83-Sofa-Denim-Blue-Article-134040487']
  },
  {
    id: 'listing-article-ceni-ottoman',
    name: 'Ceni Ottoman, Teal Blue',
    brand: 'Article',
    category: 'Ottoman',
    group: 'seating',
    kind: 'footstool',
    w: 35,
    d: 35,
    h: 17,
    material: 'Teal blue woven fabric on a wood plinth',
    price: 'Included with the Ceni sofa',
    link: facebook('1056220540095741'),
    params: { legHeight: 4, legs: 'taper', plinth: 1.8, seatThick: 6.5 },
    finish: { body: 'fabric:#33708b:linen', legs: 'wood:walnut', base: 'wood:walnut' },
    notes: 'Size of the ottoman in Article’s Ceni lounge set; the seller measured about 33 × 33 in.',
    sources: [facebook('1056220540095741'), 'https://www.article.com/product/32263/ceni-39-lounge-set-denim-blue']
  },
  {
    id: 'listing-west-elm-crosby-grey',
    name: 'Crosby 2-Piece Chaise Sectional',
    brand: 'West Elm',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 93,
    d: 61,
    h: 36,
    material: 'Slate gray fabric, arms that curve up into the back, button-tufted cushions, tapered pecan legs, chaise on the left',
    price: '$100 on Facebook Marketplace',
    link: facebook('2195711494393285'),
    params: {
      side: 'left', bodyDepth: 36, chaise: 28, seats: 1, backs: 2, seatHeight: 19.7, seatThick: 6, legHeight: 7.5, legs: 'taper', baseInset: 0.7,
      arm: { w: 4, back: 35.5, front: 25, drop: 4.5, r: 1.6 }, backTop: 36, backThick: 5, cushionThick: 6, cushionTop: 32, lean: 0.16, puff: 1, tufts: [3, 1]
    },
    finish: { body: 'fabric:#777886:linen', legs: 'wood:#8a5a3c' },
    notes: 'West Elm’s published size (236 × 156 × 91 cm). The seller’s tape photo shows the chaise at about 62 in. Try other fabrics under Custom colors if gray is not it.',
    sources: [facebook('2195711494393285'), 'https://www.westelm.co.uk/crosby-2-piece-chaise-sectional-h067']
  },
  {
    id: 'listing-grey-l-shape',
    name: 'Gray L-Shaped Couch',
    brand: 'Facebook listing · maker unknown',
    category: 'Sofa',
    group: 'seating',
    kind: 'couch',
    w: 102,
    d: 67,
    h: 33,
    estimate: 'Width, chaise length, seat depth (24") and seat height (16") are the seller’s measurements. The overall height was not given and is judged from the photos, likely 31–35". Ask for it if the couch goes under a window.',
    material: 'Dark gray woven fabric, wide low arms, loose back cushions, black block feet, chaise on the left',
    price: '$299 on Facebook Marketplace',
    link: facebook('1414251900642263'),
    params: {
      side: 'left', bodyDepth: 38, chaise: 29, seats: 2, seatHeight: 16, seatThick: 6.5, legHeight: 2, legs: 'block', baseInset: 0.8, tee: 7, teeChaise: true,
      arm: { w: 9, back: 23, front: 22.5, drop: 1, r: 1.6 }, backTop: 27, cushionThick: 8.5, lean: 0.2, puff: 1.5
    },
    finish: { body: 'fabric:#757171:linen', legs: 'wood:black' },
    sources: [facebook('1414251900642263')]
  },

  /* ---------- queen beds ---------- */
  {
    id: 'listing-rtg-gardenia-queen',
    name: 'Gardenia Pecan Queen Bed',
    brand: 'Rooms To Go',
    category: 'Bed',
    group: 'beds',
    kind: 'queenbed',
    w: 66,
    d: 89,
    h: 40,
    material: 'Reddish-brown pecan finish, leaning headboard with reeded boards and square openings',
    price: '$250 on OfferUp',
    link: offerup('1752511162'),
    params: { style: 'planked' },
    finish: { frame: 'wood:#94634a', bedding: 'fabric:#e6ddcd:knit', pillows: 'fabric:#f1ebdf:linen' },
    notes: 'Size as given in the listing; Rooms To Go’s own pages show 85.5 to 89 in long and 39.5 to 40 in high. Rail height is estimated from photos. Mattress and bedding are only for show.',
    sources: [offerup('1752511162'), 'https://www.roomstogo.com/furniture/product/gardenia-pecan-3-pc-queen-platform-bed/3237276P']
  },
  {
    id: 'listing-led-headboard-queen',
    name: 'Lit Headboard Queen Bed',
    brand: 'OfferUp listing · maker unknown',
    category: 'Bed',
    group: 'beds',
    kind: 'queenbed',
    w: 68,
    d: 86,
    h: 48,
    estimate: 'The listing gives no size, so this is judged from the photos against a queen mattress. Likely range: 65–72" wide, 84–88" long, 45–51" high. Ask for the headboard’s width and height.',
    material: 'Gray-brown wood grain, textured gray outer panel, white light around the center panel',
    price: 'Free on OfferUp',
    link: offerup('1847669690'),
    params: { style: 'haloed', railHeight: 13.5, mattress: 12 },
    finish: { frame: 'wood:#807060', headboard: 'wood:#8d8a86', light: 'paint:#fff6e2', bedding: 'fabric:#e4e0d8:linen', pillows: 'fabric:#f4f2ed:linen' },
    notes: 'Mattress and bedding are only for show. The matching nightstands in the photos are not modeled.',
    sources: [offerup('1847669690')]
  },
  {
    id: 'listing-floating-led-queen',
    name: 'Floating Queen Bed with Lights',
    brand: 'OfferUp listing · maker unknown',
    category: 'Bed',
    group: 'beds',
    kind: 'queenbed',
    w: 60.5,
    d: 86,
    h: 38,
    material: 'Walnut-tone boards on black steel, shelf along the headboard, feet hidden under the frame, lights behind the boards and under the bed',
    price: '$160 on OfferUp',
    link: offerup('1867607290'),
    params: { style: 'floating' },
    finish: { frame: 'wood:#93663f', metal: 'metal:black', light: 'paint:#ffd694', bedding: 'fabric:#e9e4da:linen', pillows: 'fabric:#efe9e0:linen' },
    notes: 'Sizes come from the size chart in the listing: 60.5 × 86 × 38 in, frame 6.7 to 11.5 in off the floor, 4 in deep shelf. The lights can be any color; change Light under Custom colors. The seller may be holding this one, so check that it is still for sale.',
    sources: [offerup('1867607290')]
  },
  {
    id: 'listing-ikea-trysil-queen',
    name: 'TRYSIL Queen Bed',
    brand: 'IKEA',
    category: 'Bed',
    group: 'beds',
    kind: 'queenbed',
    w: 61.75,
    d: 86.625,
    h: 38.625,
    material: 'Dark brown foil finish, tilted steel posts, steel bar at the foot',
    price: '$180 on Facebook Marketplace',
    link: facebook('1478543766944098'),
    params: { style: 'leaning', footHeight: 15.75 },
    finish: { frame: 'wood:#493830', metal: 'metal:black', bedding: 'fabric:#ddd8ce:linen', pillows: 'fabric:#f4f2ed:linen' },
    notes: 'IKEA’s published size (discontinued). The seller’s tape photo shows the headboard at about 39 in. Mattress and bedding are only for show.',
    sources: [facebook('1478543766944098')]
  },
  {
    id: 'listing-walnut-platform-bed',
    name: 'Walnut-Tone Platform Bed',
    brand: 'Facebook listing · maker unknown',
    category: 'Bed',
    group: 'beds',
    kind: 'queenbed',
    w: 62,
    d: 83,
    h: 42,
    estimate: 'The listing gives no size, so this is judged from the photos and assumes a queen. Ask the seller to confirm it is a queen, and for the headboard height.',
    material: 'Walnut-tone boards, black corner brackets and small inset black legs',
    price: '$200 on Facebook Marketplace, with the mattress',
    link: facebook('1051259108026840'),
    params: { style: 'slab', railHeight: 8, boardHeight: 21 },
    finish: { frame: 'wood:#7f5a3b', metal: 'metal:black', bedding: 'fabric:#e4e0d8:linen', pillows: 'fabric:#f4f2ed:linen' },
    notes: 'The price includes the mattress. The bedding is only for show.',
    sources: [facebook('1051259108026840')]
  }
];
