/* Shared data shapes. Plans are in feet; furniture is in inches and never depends on a plan. */

export type Pt = [number, number];
export type Facing = 'n' | 's' | 'e' | 'w';
export type Mode = 'overview' | 'plan' | 'walk';
export type Light = 'morning' | 'midday' | 'sunset' | 'night';

export interface Opening {
  type: 'window' | 'slider' | 'door';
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

export interface CatalogItem {
  id: string;
  name: string;
  brand?: string;
  category: string;
  group?: ItemGroup;
  /** name of a hand-built model in engine/furniture */
  model?: string;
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
  material?: string;
  price?: string;
  designer?: string;
  notes?: string;
  sources?: string[];
  options?: Record<string, unknown>;
  color?: string;
}

/** A catalog item with its size option and adjustable height resolved for one placed piece. */
export interface Spec extends CatalogItem {
  size?: string | number;
  elev?: number;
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
}

export interface Layout {
  id: string;
  planId: string;
  name: string;
  entries: Entry[];
  updatedAt: number;
}

export type SeedEntry = Omit<Entry, 'uid'> & { id: string };
