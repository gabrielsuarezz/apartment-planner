/* The generic furniture kit: one builder per kind of piece. A catalog item picks one with
   `kind` and tunes it with `params` and `finish`, so most new pieces need no modeling code. */
import { art, curtains, lamp, mirror, person, plant, rug } from './decor.js';
import { chair, ottoman, sofa } from './seating.js';
import { bed, casegood, shelf, table } from './surfaces.js';

export const KIT = { sofa, ottoman, chair, bed, table, casegood, shelf, rug, lamp, plant, art, mirror, curtains, person };
