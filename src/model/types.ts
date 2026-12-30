/* Shared data shapes. Plans are in feet; furniture is in inches and never depends on a plan. */

export type Pt = [number, number];
export type Facing = 'n' | 's' | 'e' | 'w';
export type Mode = 'overview' | 'plan' | 'walk';
/** How walls show in the 3D view: full height, cut low where they block the camera, or all cut low. */
export type WallMode = 'up' | 'auto' | 'down';
export type Light = 'morning' | 'midday' | 'sunset' | 'night';

export interface Opening {
  /** 'arch' is a plain drywall opening; with a sill it is a pass-through */
  type: 'window' | 'slider' | 'door' | 'arch';
  id?: string;
  label?: string;
  /** absolute coordinate along the wall's long axis */
  range?: [number, number];
  /** distance in feet from the wall's start point (for angled walls) */
  span?: [number, number];
  sill?: number;
  head?: number;
  hinge?: 'a' | 'b';
  swing?: 1 | -1;
  width?: number;
  double?: boolean;
  /** a closet door that folds in half */
  bifold?: boolean;
  /** arch: radius of the rounded top corners */
  radius?: number;
  /** window: divided into small panes */
  grid?: boolean;
  blinds?: boolean;
}

export interface Wall {
  a: Pt;
  b: Pt;
  /** thickness in feet */
  t: number;
  ext?: boolean;
  balcony?: boolean;
  openings?: Opening[];
}

export interface FloorPatch {
  material: 'carpet' | 'concrete' | 'wood';
  poly: Pt[];
}

export type RoomType =
  | 'living' | 'kitchen' | 'dining' | 'bedroom' | 'bath' | 'closet'
  | 'laundry' | 'hall' | 'office' | 'outdoor' | 'other';

export interface Room {
  id: string;
  name: string;
  type?: RoomType;
  /** [x0, y0, x1, y1] to wall centerlines */
  rect: [number, number, number, number];
  poly?: Pt[];
  /** clear size inside the walls when it has been measured, as [x, y]; otherwise it comes from `rect` */
  size?: [number, number];
  small?: boolean;
  outdoor?: boolean;
}

export interface Fixture {
  type: string;
  x: number;
  y: number;
  w?: number;
  d?: number;
  h?: number;
  facing?: Facing;
  wall?: 'e' | 'w';
  overhang?: 'n';
  sink?: Pt;
  skip?: [number, number];
  rods?: Facing[];
  style?: 'side' | 'top' | 'outlet' | 'switch' | 'thermostat' | 'alarm';
  /** glass tile away from the cabinet lights */
  tone?: 'deep';
  /** one drawer over each pair of doors */
  wide?: boolean;
  /** peninsula: where the dishwasher stands along the front, in plan coordinates */
  dishwasher?: [number, number];
  /** cabinet bays across the front */
  units?: number;
  /** a stack of this many drawers in place of doors */
  drawers?: number;
  /** the stretch of a cabinet's face that is not hidden in a corner, in plan coordinates */
  front?: [number, number];
  /** bottom and top height, or shelf heights */
  z?: number[];
  /** sides that carry a strip of counter stone up the wall */
  splash?: Facing[];
  /** tub: the side you step in from, and the end the shower is on */
  open?: Facing;
  faucet?: Facing;
  /** closet shelf: the side its hanging rod is on */
  rod?: Facing;
  /** track light: length, number of lamps, and direction */
  len?: number;
  lamps?: number;
  along?: 'x' | 'y';
  r?: number;
}

/** A lowered ceiling or soffit: its outline and the height of its underside. */
export interface Drop {
  poly: Pt[];
  z: number;
}

/** Trim run along a path on the walls: height of its center, how tall it is, how deep. */
export interface Molding {
  path: Pt[];
  z: number;
  h: number;
  d: number;
}

export interface Rail { a: Pt; b: Pt }

/** Hand-placed surroundings. Plans without one get a site generated from their outline. */
export interface Site {
  ground?: Pt;
  palms?: [number, number, number, number][];
  hedges?: [number, number, number, number][];
  trees?: [number, number, number][];
  buildings?: [number, number, number, number, number, number][];
  /** side of the outline the entry walkway runs along */
  walkway?: Facing;
}

export interface Plan {
  id: string;
  name: string;
  complex?: string;
  city?: string;
  beds?: number;
  baths?: number;
  sqft?: number;
  ceiling: number;
  doorHeight?: number;
  source?: string;
  note?: string;
  /** true for demo plans that are not a real home */
  sample?: boolean;
  outline: Pt[];
  walls: Wall[];
  floors: FloorPatch[];
  rooms: Room[];
  fixtures: Fixture[];
  railings?: Rail[];
  drops?: Drop[];
  moldings?: Molding[];
  spawn: { x: number; y: number; facing: Facing };
  site?: Site;
  /** room ids lit in the dollhouse view at night */
  nightLights?: string[];
  /** sun direction per time of day, degrees clockwise from plan north */
  sunAz?: Partial<Record<Light, number>>;
}

export interface Bounds { x0: number; y0: number; x1: number; y1: number }

export interface SizeOption {
  label?: string;
  w: number;
  d: number;
  h: number;
  [extra: string]: number | string | undefined;
}

export type ItemGroup = 'beds' | 'seating' | 'tables' | 'storage' | 'lighting' | 'decor' | 'rugs' | 'tv' | 'other';

/** Where a piece lives: on the floor, flat under furniture, on a wall, on top of something, or hung from the ceiling. */
export type Placement = 'floor' | 'rug' | 'wall' | 'surface' | 'ceiling';

/**
 * Finishes by part name. Each value is a short description read by engine/kit/finishes:
 * "fabric:#d8d2c4:linen", "wood:walnut", "metal:brass", "paint:#2f4858", "stone:marble".
 */
export type FinishMap = Record<string, string>;

export interface Variant {
  id: string;
  name: string;
  /** color shown on the swatch button and in color lists */
  swatch: string;
  /** finishes this variant changes; the rest come from the item */
  finish: FinishMap;
}

export type Status = 'idea' | 'shortlist' | 'bought';

export interface CatalogItem {
  id: string;
  name: string;
  brand?: string;
  category: string;
  group?: ItemGroup;
  /** name of a hand-built model in engine/furniture */
  model?: string;
  /** name of a generic builder in engine/kit, used when there is no hand-built model */
  kind?: string;
  /** options for the generic builder (number of seats, leg style, drawer rows and so on) */
  params?: Record<string, unknown>;
  finish?: FinishMap;
  variants?: Variant[];
  /** what the variants change when it is not color ('Layout'); they then show as named buttons */
  variantLabel?: string;
  placement?: Placement;
  /** width (side to side), depth (back to front), height, in inches */
  w: number;
  d: number;
  h: number;
  mount?: 'wall';
  sizes?: Record<string, SizeOption>;
  defaultSize?: string | number;
  defaultElev?: number;
  heightRange?: [number, number];
  /** set when the overall size is not confirmed; shown to the user */
  estimate?: string;
  /** a stand-in at a typical size, not a real product */
  generic?: boolean;
  /** a design style the piece belongs to, for browsing a collection ('midcentury') */
  style?: string;
  /** added in the app rather than shipped with it */
  custom?: boolean;
  /** which kind of piece it was added as (see model/presets), so it can be reopened for editing */
  preset?: string;
  status?: Status;
  /** where to buy or see it */
  link?: string;
  material?: string;
  price?: string;
  designer?: string;
  notes?: string;
  sources?: string[];
  options?: Record<string, unknown>;
  color?: string;
  /** the size as shipped, kept when w/d/h have been edited in the app */
  original?: { w: number; d: number; h: number };
  /** bumped on every edit so 3D models and thumbnails know to rebuild */
  rev?: number;
}

/** What the app lets you change on any item without replacing it. */
export interface ItemOverride {
  w?: number;
  d?: number;
  h?: number;
  status?: Status;
  rev?: number;
}

/** A catalog item with its size option, color variant and adjustable height resolved for one placed piece. */
export interface Spec extends CatalogItem {
  size?: string | number;
  elev?: number;
  variant?: string;
  /** colors picked for this one piece, by part (see model/colors) */
  colors?: FinishMap;
}

export interface Entry {
  uid: string;
  /** id of the starting-layout piece this came from, if any */
  id?: string;
  item: string;
  /** footprint center in plan feet */
  x: number;
  y: number;
  /** degrees; 0 = back toward plan north, -90 = toward east */
  rot: number;
  size?: string | number;
  elev?: number;
  /** id of the chosen color variant */
  variant?: string;
  /** colors picked for this one piece by part, over the item's finishes and variant */
  colors?: FinishMap;
}

export interface Layout {
  id: string;
  planId: string;
  name: string;
  entries: Entry[];
  updatedAt: number;
}

export type SeedEntry = Omit<Entry, 'uid'> & { id: string };
