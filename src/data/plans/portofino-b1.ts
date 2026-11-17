/*
  Portofino Place Apartments, West Palm Beach FL: plan B1 (2 bed / 2 bath, 1,109 sq ft).

  Coordinates are in feet. Origin is the north-west corner of the balcony line,
  +x runs east (right on the leasing plan), +y runs south (down on the plan).
  Wall points are wall centerlines. Traced from the leasing-office render and
  scaled so the conditioned footprint equals the advertised 1,109 sq ft
  (about 12.8 px per foot), so expect roughly +/- 6 inches on any dimension.

  Opening fields:
    range  [a, b]  absolute coordinate along the wall's long axis
    span   [a, b]  distance in feet from the wall's start point (for angled walls)
    swing  +1 / -1 which side of the wall the leaf opens toward (+1 = left of a->b)
    hinge  'a' | 'b' which end of the opening the hinge sits on
*/
import type { Plan } from '../../model/types';

export const portofinoB1: Plan = {
  id: 'portofino-b1',
  name: 'B1',
  complex: 'Portofino Place',
  city: 'West Palm Beach',
  beds: 2,
  baths: 2,
  sqft: 1109,
  ceiling: 9,
  doorHeight: 6.67,
  source: 'https://www.portofinoplaceapartments.com/fl/west-palm-beach/floorplans/b1---live-local',
  note: 'Traced from the leasing floor plan and scaled to the listed 1,109 sq ft. Allow about 6 inches either way, and confirm key walls with a tape measure on move-in day.',

  outline: [[0.33, 1.13], [14.9, 1.13], [14.9, 8.0], [27.0, 8.0], [27.0, 9.13], [38.57, 9.13], [38.57, 33.87], [0.33, 33.87]],

  walls: [
    // exterior
    { a: [0.33, 1.13], b: [0.33, 33.87], t: 0.67, ext: true },
    { a: [0.33, 1.13], b: [14.9, 1.13], t: 0.67, ext: true, openings: [{ type: 'window', range: [5.6, 9.6], sill: 2.5, head: 7.0 }] },
    { a: [14.9, 0.0], b: [14.9, 8.0], t: 0.67, ext: true },
    { a: [14.9, 8.0], b: [27.0, 8.0], t: 0.67, ext: true, openings: [{ type: 'slider', range: [17.5, 23.5], head: 6.83 }] },
    { a: [27.0, 8.0], b: [27.0, 9.13], t: 0.67, ext: true },
    { a: [27.0, 9.13], b: [38.57, 9.13], t: 0.67, ext: true, openings: [{ type: 'window', range: [30.2, 34.6], sill: 2.5, head: 7.0 }] },
    { a: [38.57, 9.13], b: [38.57, 33.87], t: 0.67, ext: true },
    { a: [0.33, 33.87], b: [38.57, 33.87], t: 0.67, ext: true, openings: [{ type: 'door', id: 'entry', label: 'Front door', range: [11.1, 14.1], hinge: 'a', swing: 1 }] },
    { a: [26.8, 0.0], b: [26.8, 2.4], t: 0.5, ext: true, balcony: true },

    // bedroom 1 and its bath
    { a: [0.33, 12.84], b: [14.9, 12.84], t: 0.375, openings: [{ type: 'door', label: 'Bedroom 1 to bath', range: [6.6, 9.2], hinge: 'a', swing: -1 }] },
    { a: [14.9, 8.0], b: [14.9, 12.84], t: 0.375, openings: [{ type: 'door', label: 'Bedroom 1', range: [9.9, 12.5], hinge: 'b', swing: -1 }] },
    { a: [4.86, 12.84], b: [4.86, 17.7], t: 0.375, openings: [{ type: 'door', label: 'Closet 1', range: [13.3, 15.6], hinge: 'a', swing: -1 }] },
    { a: [0.33, 17.7], b: [4.86, 17.7], t: 0.375 },
    { a: [12.37, 12.84], b: [12.37, 22.2], t: 0.375 },
    { a: [12.37, 22.2], b: [10.5, 23.96], t: 0.375, openings: [{ type: 'door', label: 'A/C closet', span: [0.2, 2.35], hinge: 'a', swing: 1, width: 2.0 }] },
    { a: [0.33, 23.96], b: [10.5, 23.96], t: 0.375, openings: [{ type: 'door', label: 'Hall bath', range: [5.6, 8.2], hinge: 'b', swing: -1 }] },
    { a: [8.7, 19.6], b: [12.37, 19.6], t: 0.375 },
    { a: [8.7, 19.6], b: [8.7, 23.96], t: 0.375 },

    // hall, linen and laundry
    { a: [2.0, 23.96], b: [2.0, 28.85], t: 0.375, openings: [{ type: 'door', label: 'Linen closet', range: [24.6, 28.2], hinge: 'a', swing: -1, double: true }] },
    { a: [0.33, 28.85], b: [8.9, 28.85], t: 0.375, openings: [{ type: 'door', label: 'Laundry', range: [3.2, 6.0], hinge: 'a', swing: 1 }] },
    { a: [8.9, 27.3], b: [8.9, 33.87], t: 0.375 },

    // kitchen short walls
    { a: [17.75, 30.4], b: [17.75, 33.87], t: 0.375 },

    // primary suite
    { a: [27.0, 9.13], b: [27.0, 33.87], t: 0.375, openings: [{ type: 'door', label: 'Primary bedroom', range: [19.9, 22.4], hinge: 'b', swing: -1 }] },
    { a: [27.0, 22.7], b: [38.57, 22.7], t: 0.375, openings: [{ type: 'door', label: 'Primary bath', range: [30.9, 33.4], hinge: 'b', swing: -1 }] },
    { a: [35.9, 22.7], b: [35.9, 27.6], t: 0.375, openings: [{ type: 'door', label: 'Linen', range: [23.5, 25.7], hinge: 'a', swing: -1 }] },
    { a: [35.1, 27.6], b: [38.57, 27.6], t: 0.375 },
    { a: [33.4, 29.3], b: [33.4, 33.87], t: 0.375 },
    { a: [33.4, 29.3], b: [35.1, 27.6], t: 0.375, openings: [{ type: 'door', label: 'Closet 2', span: [0.15, 2.25], hinge: 'a', swing: -1, width: 2.0 }] }
  ],

  // floor finishes; anything not covered here gets the default plank floor
  floors: [
    { material: 'carpet', poly: [[0.33, 1.13], [14.9, 1.13], [14.9, 12.84], [0.33, 12.84]] },
    { material: 'carpet', poly: [[27.0, 9.13], [38.57, 9.13], [38.57, 22.7], [27.0, 22.7]] },
    { material: 'carpet', poly: [[0.33, 12.84], [4.86, 12.84], [4.86, 17.7], [0.33, 17.7]] },
    { material: 'carpet', poly: [[33.4, 29.3], [35.1, 27.6], [38.57, 27.6], [38.57, 33.87], [33.4, 33.87]] },
    { material: 'concrete', poly: [[14.9, 0.0], [27.0, 0.0], [27.0, 8.0], [14.9, 8.0]] }
  ],

  // rect = [x0, y0, x1, y1] used for labels, the room list and camera framing
  rooms: [
    { id: 'living', name: 'Living Room', type: 'living', rect: [14.9, 8.0, 27.0, 22.7] },
    { id: 'kitchen', name: 'Kitchen', type: 'kitchen', rect: [17.75, 22.7, 27.0, 33.87] },
    { id: 'dining', name: 'Dining', type: 'dining', rect: [8.9, 23.96, 17.75, 33.87] },
    { id: 'bed1', name: 'Guest Bedroom', type: 'bedroom', rect: [0.33, 1.13, 14.9, 12.84] },
    { id: 'bath1', name: 'Hall Bath', type: 'bath', rect: [4.86, 12.84, 12.37, 19.6] },
    { id: 'closet1', name: 'Closet 1', type: 'closet', rect: [0.33, 12.84, 4.86, 17.7], small: true },
    { id: 'primary', name: 'Primary Bedroom', type: 'bedroom', rect: [27.0, 9.13, 38.57, 22.7] },
    { id: 'bath2', name: 'Primary Bath', type: 'bath', rect: [27.0, 22.7, 33.4, 33.87] },
    { id: 'closet2', name: 'Closet 2', type: 'closet', rect: [33.4, 27.6, 38.57, 33.87], small: true },
    { id: 'laundry', name: 'Laundry', type: 'laundry', rect: [0.33, 28.85, 8.9, 33.87] },
    { id: 'hall', name: 'Hall', type: 'hall', rect: [2.0, 23.96, 8.9, 28.85], small: true },
    { id: 'balcony', name: 'Balcony', type: 'outdoor', rect: [14.9, 0.0, 26.8, 8.0], outdoor: true }
  ],

  // built-ins that come with the unit (x, y = north-west corner; w along x, d along y)
  fixtures: [
    // kitchen
    { type: 'island', x: 17.6, y: 22.75, w: 5.4, d: 2.9, overhang: 'n', sink: [20.9, 24.45] },
    { type: 'counter', x: 23.3, y: 22.9, w: 3.51, d: 2.9 },
    { type: 'counter', x: 24.81, y: 25.8, w: 2.0, d: 0.95 },
    { type: 'range', x: 24.81, y: 26.75, w: 2.0, d: 2.5, facing: 'w' },
    { type: 'counter', x: 24.81, y: 29.25, w: 2.0, d: 4.29 },
    { type: 'dishwasher', x: 22.81, y: 31.54, w: 2.0, d: 2.0, facing: 'n' },
    { type: 'counter', x: 20.95, y: 31.54, w: 1.86, d: 2.0 },
    { type: 'fridge', x: 17.95, y: 30.9, w: 3.0, d: 2.64, facing: 'n' },
    { type: 'uppers', x: 25.61, y: 25.8, w: 1.2, d: 7.74, skip: [26.75, 29.25] },
    { type: 'uppers', x: 20.95, y: 32.34, w: 4.66, d: 1.2 },
    { type: 'microwave', x: 25.41, y: 26.75, w: 1.4, d: 2.5, facing: 'w' },

    // hall bath
    { type: 'vanity', x: 10.38, y: 13.4, w: 1.8, d: 4.0, wall: 'e' },
    { type: 'toilet', x: 12.18, y: 18.65, facing: 'w' },
    { type: 'tub', x: 0.5, y: 17.9, w: 4.36, d: 5.88 },
    { type: 'waterheater', x: 10.6, y: 21.5 },

    // primary bath
    { type: 'vanity', x: 27.19, y: 23.1, w: 1.8, d: 3.6, wall: 'w' },
    { type: 'toilet', x: 27.19, y: 28.15, facing: 'e' },
    { type: 'tub', x: 27.19, y: 30.0, w: 6.0, d: 3.54 },

    // closets and laundry
    { type: 'closet', x: 0.5, y: 13.0, w: 4.2, d: 4.5, rods: ['w', 'n'] },
    { type: 'closet', x: 33.6, y: 27.8, w: 4.8, d: 5.9, rods: ['e', 's'] },
    { type: 'shelves', x: 36.1, y: 22.9, w: 2.3, d: 4.5 },
    { type: 'shelves', x: 0.5, y: 24.1, w: 1.35, d: 4.6 },
    { type: 'shelves', x: 0.5, y: 29.1, w: 1.5, d: 4.4 },
    { type: 'washer', x: 3.6, y: 31.2, facing: 'n' },
    { type: 'dryer', x: 6.1, y: 31.2, facing: 'n' },

    // built-in desk nook off the living room
    { type: 'counter', x: 12.56, y: 13.05, w: 2.0, d: 4.7, h: 3.0 }
  ],

  railings: [
    { a: [15.24, 0.25], b: [26.55, 0.25] },
    { a: [26.8, 2.4], b: [26.8, 7.66] }
  ],

  spawn: { x: 12.6, y: 31.6, facing: 'n' },

  // Surroundings placed by hand for this building.
  site: {
    ground: [20, 17],
    walkway: 's',
    palms: [[-16, 2, 21, 2.5], [-18, 22, 25, 2], [6, -17, 23, 3], [36, -16, 26, 2.5], [56, 6, 22, 2], [57, 28, 25, 3], [26, 52, 23, 2], [-12, 48, 20, 2.5], [-30, -22, 27, 3], [70, -20, 24, 2]],
    hedges: [[-4.17, 3.13, -1.17, 31.87], [40.07, 11.13, 43.07, 31.87], [1.33, -3.37, 13.5, -0.37]],
    trees: [[-42, 10, 1.2], [-38, 44, 1], [84, 40, 1.3], [20, -46, 1.1], [92, -10, 1]],
    buildings: [[-70, -55, 110, 46, 40, 0.15], [55, -95, 120, 50, 50, -0.05], [140, 15, 50, 120, 40, 0], [-110, 55, 50, 100, 30, 0.1], [40, 120, 130, 50, 40, 0.05], [-60, 140, 80, 50, 50, -0.2]]
  },

  nightLights: ['living', 'kitchen', 'primary'],

  // The building's real compass orientation is unknown, so the sun is aimed through the windows.
  sunAz: { morning: 24, midday: 12, sunset: 38, night: 30 }
};
