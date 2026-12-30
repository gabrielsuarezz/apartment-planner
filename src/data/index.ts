/* Everything that ships with the app: floor plans, the catalog, and a starting layout per plan. */
import type { CatalogItem, Plan, SeedEntry } from '../model/types';
import { basics } from './catalog/basics';
import { listings } from './catalog/listings';
import { midcentury } from './catalog/midcentury';
import { ours } from './catalog/ours';
import { portofinoB1 } from './plans/portofino-b1';
import { sample1Bed } from './plans/sample-1bed';

export const BUILTIN_PLANS: Plan[] = [portofinoB1, sample1Bed];

/** The real pieces first (picked out, then secondhand listings), then the generic stand-ins. */
export const BUILTIN_ITEMS: CatalogItem[] = [...ours, ...listings, ...basics, ...midcentury];

/*
  Starting layouts: x, y = footprint center in plan feet; rot in degrees, 0 = back/head toward
  plan north, -90 = toward east. A plan's first layout is created from these.
*/
export const STARTING_LAYOUTS: Record<string, SeedEntry[]> = {
  'portofino-b1': [
    { id: 'b1-bed', item: 'cb2-drommen-queen', x: 34.42, y: 15.98, rot: -90 },
    { id: 'b1-coffee', item: 'ikea-stockholm-oval-walnut', x: 21.5, y: 15.0, rot: 90 },
    { id: 'b1-tv-living', item: 'tv-4k-led', size: 65, elev: 42, x: 26.7125, y: 15.0, rot: -90 },
    { id: 'b1-tv-primary', item: 'tv-4k-led', size: 55, elev: 48, x: 27.2875, y: 15.98, rot: 90 },
    { id: 'b1-sofa', item: 'offerup-curved-boucle-sofa', x: 17.4, y: 15.6, rot: 90 },
    { id: 'b1-desk', item: 'secretlab-magnus-pro', x: 7.6, y: 2.615, rot: 0 },
    { id: 'b1-desk-chair', item: 'secretlab-titan-evo', size: 'Regular', x: 7.6, y: 4.95, rot: 180 }
  ],
  'sample-1bed': [
    { id: 's1-bed', item: 'cb2-drommen-queen', x: 25.85, y: 6.5, rot: -90 },
    { id: 's1-sofa', item: 'offerup-curved-boucle-sofa', x: 2.6, y: 6.0, rot: 90 },
    { id: 's1-coffee', item: 'ikea-stockholm-oval-walnut', x: 6.7, y: 6.0, rot: 90 },
    { id: 's1-tv', item: 'tv-4k-led', size: 65, elev: 42, x: 17.7125, y: 6.0, rot: -90 }
  ]
};
