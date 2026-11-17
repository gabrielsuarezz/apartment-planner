/*
  A made-up one-bedroom, 30 ft x 24 ft (720 sq ft). It is not a real apartment: it exists to
  try layouts and room presets in a second floor plan, and to show the shape a plan takes.

  Coordinates are in feet, +x east and +y south, wall points on wall centerlines.
  See portofino-b1.ts for the meaning of the opening fields.
*/
import type { Plan } from '../../model/types';

export const sample1Bed: Plan = {
  id: 'sample-1bed',
  name: 'One-bed',
  sample: true,
  beds: 1,
  baths: 1,
  sqft: 720,
  ceiling: 9,
  doorHeight: 6.67,
  note: 'A made-up plan for trying things out, not a real apartment. Every size here is invented.',

  outline: [[0, 0], [30, 0], [30, 24], [0, 24]],

  walls: [
    // exterior
    { a: [0, 0], b: [30, 0], t: 0.67, ext: true, openings: [
      { type: 'window', range: [4, 10], sill: 2.5, head: 7.0 },
      { type: 'window', range: [21.5, 26.5], sill: 2.5, head: 7.0 }
    ] },
    { a: [30, 0], b: [30, 24], t: 0.67, ext: true },
    { a: [0, 24], b: [30, 24], t: 0.67, ext: true, openings: [{ type: 'door', id: 'entry', label: 'Front door', range: [12.5, 15.5], hinge: 'a', swing: 1 }] },
    { a: [0, 0], b: [0, 24], t: 0.67, ext: true, openings: [{ type: 'window', range: [5, 9], sill: 2.5, head: 7.0 }] },

    // bedroom, bath and closet
    { a: [18, 0], b: [18, 13], t: 0.375, openings: [{ type: 'door', label: 'Bedroom', range: [9.6, 12.2], hinge: 'b', swing: -1 }] },
    { a: [18, 13], b: [30, 13], t: 0.375, openings: [{ type: 'door', label: 'Closet', range: [26.2, 28.6], hinge: 'a', swing: -1 }] },
    { a: [18, 13], b: [18, 24], t: 0.375, openings: [{ type: 'door', label: 'Bath', range: [14.2, 16.8], hinge: 'a', swing: -1 }] },
    { a: [25, 13], b: [25, 24], t: 0.375 }
  ],

  floors: [
    { material: 'carpet', poly: [[18, 0], [30, 0], [30, 13], [18, 13]] },
    { material: 'carpet', poly: [[25, 13], [30, 13], [30, 24], [25, 24]] }
  ],

  rooms: [
    { id: 'living', name: 'Living Room', type: 'living', rect: [0, 0, 18, 14] },
    { id: 'kitchen', name: 'Kitchen', type: 'kitchen', rect: [0, 14, 10, 24] },
    { id: 'dining', name: 'Dining', type: 'dining', rect: [10, 14, 18, 24] },
    { id: 'bedroom', name: 'Bedroom', type: 'bedroom', rect: [18, 0, 30, 13] },
    { id: 'bath', name: 'Bath', type: 'bath', rect: [18, 13, 25, 24] },
    { id: 'closet', name: 'Closet', type: 'closet', rect: [25, 13, 30, 24], small: true }
  ],

  fixtures: [
    // kitchen: a run along the south wall and an island with seating toward the living room
    { type: 'fridge', x: 0.4, y: 20.96, w: 3.0, d: 2.64, facing: 'n' },
    { type: 'counter', x: 3.4, y: 21.6, w: 2.0, d: 2.0 },
    { type: 'range', x: 5.4, y: 21.1, w: 2.0, d: 2.5, facing: 'n' },
    { type: 'counter', x: 7.4, y: 21.6, w: 2.2, d: 2.0 },
    { type: 'uppers', x: 3.4, y: 22.4, w: 6.2, d: 1.2, skip: [5.4, 7.4] },
    { type: 'microwave', x: 5.4, y: 22.2, w: 2.0, d: 1.4, facing: 'n' },
    { type: 'island', x: 3.4, y: 15.0, w: 5.6, d: 2.9, overhang: 'n', sink: [6.2, 16.7] },

    // bath
    { type: 'vanity', x: 18.2, y: 17.6, w: 1.8, d: 3.6, wall: 'w' },
    { type: 'toilet', x: 20.2, y: 23.8, facing: 'n' },
    { type: 'tub', x: 22.3, y: 13.4, w: 2.5, d: 5.0 },

    // closet
    { type: 'closet', x: 25.3, y: 13.3, w: 4.4, d: 10.4, rods: ['e', 's'] }
  ],

  spawn: { x: 14, y: 21.5, facing: 'n' }
};
