/* The generic furniture kit: one builder per kind of piece. A catalog item picks one with
   `kind` and tunes it with `params` and `finish`, so most new pieces need no modeling code. */
import { pendant } from './ceiling.js';
import { art, curtains, lamp, mirror, person, plant, rug } from './decor.js';
import { clothdrawers, cornercase, lowtable, patchrug, recordplayer, staggered, tubeart } from './finds.js';
import { couch, duo, footstool, queenbed } from './listings.js';
import { lounge, shellchair } from './midcentury.js';
import { chair, ottoman, sofa } from './seating.js';
import { bed, casegood, shelf, table } from './surfaces.js';
import { books, bowl, candles, houseplant, vase } from './tabletop.js';

export const KIT = { sofa, ottoman, chair, shellchair, lounge, bed, table, casegood, shelf, rug, lamp, pendant, plant, art, mirror, curtains, person, houseplant, vase, books, bowl, candles, couch, duo, footstool, queenbed, clothdrawers, cornercase, lowtable, patchrug, recordplayer, staggered, tubeart };
