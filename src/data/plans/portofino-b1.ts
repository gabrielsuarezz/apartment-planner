/*
  Portofino Place Apartments, West Palm Beach FL: plan B1 (2 bed / 2 bath, 1,109 sq ft).

  Measured from the property's own 3D tour of a B1 (linked in `source`): wall positions from its
  top-down view, checked against its measuring tool (the living room came out 12 ft 2 in wide
  both ways), and heights from the measuring tool. The outline comes to 1,107 sq ft. The toured
  unit is the mirror image of the leasing drawing; this plan is laid out like the drawing, and
  `portofinoB1Tour` below is the same home the way the tour shows it.

  Not in the scan, so estimated: the balcony (its size is from the leasing drawing), and the
  lowered ceilings of the laundry and both baths (judged from photos against the 7 ft 6 in hall).

  Coordinates are in feet. +x runs east (right on the leasing plan), +y runs south (down on the
  plan), and the balcony's rail is at y = 0. Wall points are wall centerlines.

  Opening fields:
    range  [a, b]  absolute coordinate along the wall's long axis
    span   [a, b]  distance in feet from the wall's start point (for angled walls)
    swing  +1 / -1 which side of the wall the leaf opens toward (+1 = your right walking a->b)
    hinge  'a' | 'b' which end of the opening the hinge sits on
*/
import { mirrorPlan } from '../../model/mirror';
import type { Plan } from '../../model/types';

export const portofinoB1: Plan = {
  id: 'portofino-b1',
  name: 'B1',
  complex: 'Portofino Place',
  city: 'West Palm Beach',
  beds: 2,
  baths: 2,
  sqft: 1109,
  ceiling: 9.15,
  doorHeight: 6.75,
  source: 'https://my.matterport.com/show/?m=byYBCxS6f6b&brand=0',
  note: 'Laid out like the leasing drawing, with the laundry on the right as you come in. Measured from the 3D tour to about an inch on walls and openings. The balcony is estimated.',

  outline: [[0.32, 1.15], [14.1, 1.15], [14.1, 7.86], [27.3, 7.86], [27.3, 8.96], [38.71, 8.96], [38.71, 34.39], [8.64, 34.39], [8.64, 33.87], [-0.74, 33.87], [-0.74, 28.41], [-1.26, 28.41], [-1.26, 24.08], [0.32, 24.08]],

  walls: [
    // outside walls
    { a: [0.32, 1.15], b: [0.32, 23.98], t: 0.67, ext: true },
    { a: [0.32, 1.15], b: [14.1, 1.15], t: 0.67, ext: true, openings: [{ type: 'window', range: [5.27, 9.22], sill: 2.7, head: 7.8, blinds: true, grid: true }] },
    { a: [14.1, 1.15], b: [14.1, 7.86], t: 0.67, ext: true },
    { a: [14.1, 7.86], b: [27.3, 7.86], t: 0.67, ext: true, openings: [{ type: 'slider', range: [16.61, 24.62], head: 8, blinds: true }] },
    { a: [27.3, 8.96], b: [38.71, 8.96], t: 0.67, ext: true, openings: [{ type: 'window', range: [31.56, 34.59], sill: 2.7, head: 7.8, blinds: true }] },
    { a: [38.71, 8.96], b: [38.71, 34.39], t: 0.67, ext: true },
    { a: [8.64, 34.39], b: [38.71, 34.39], t: 0.67, ext: true },
    { a: [-0.74, 33.87], b: [8.52, 33.87], t: 0.67, ext: true },
    { a: [-0.74, 28.51], b: [-0.74, 33.87], t: 0.67, ext: true },
    { a: [-1.26, 24.06], b: [-1.26, 28.41], t: 0.67, ext: true, openings: [{ type: 'door', id: 'entry', label: 'Front door', range: [24.63, 27.62], hinge: 'a', swing: -1 }] },
    // guest bedroom, its closet and the hall bath
    { a: [14.38, 9.27], b: [14.38, 12.87], t: 0.55, openings: [{ type: 'door', label: 'Guest bedroom', range: [9.4, 12.36], hinge: 'b', swing: 1 }] },
    { a: [14.22, 7.99], b: [14.22, 8.82], t: 0.93 },
    { a: [0.32, 12.87], b: [14.38, 12.87], t: 0.56, openings: [{ type: 'door', label: 'Guest closet', range: [2.18, 5.2], hinge: 'a', swing: -1, bifold: true }, { type: 'door', label: 'Guest bedroom to bath', range: [6.3, 9.12], hinge: 'a', swing: 1 }] },
    { a: [0.32, 18.36], b: [4.45, 18.36], t: 0.58 },
    { a: [4.45, 18.36], b: [5.68, 17.15], t: 0.5 },
    { a: [5.68, 12.87], b: [5.68, 17.15], t: 0.48 },
    { a: [9.17, 20.38], b: [9.17, 24.06], t: 0.36, openings: [{ type: 'door', label: 'Bath linen closet', range: [21.02, 23.25], hinge: 'b', swing: 1, bifold: true }] },
    { a: [9.17, 20.38], b: [11.66, 20.38], t: 0.38 },
    { a: [11.66, 12.94], b: [11.66, 22.93], t: 0.67 },
    { a: [-1.26, 24.06], b: [10.56, 24.06], t: 0.51, openings: [{ type: 'door', label: 'Hall bath', range: [5.37, 8.26], hinge: 'a', swing: -1 }] },
    { a: [10.56, 24.06], b: [11.66, 22.93], t: 0.51 },
    // laundry
    { a: [-1.26, 28.41], b: [8.64, 28.41], t: 0.46, openings: [{ type: 'door', label: 'Laundry', range: [2.21, 5.06], hinge: 'b', swing: 1 }] },
    { a: [8.64, 28.41], b: [8.64, 34.39], t: 0.42 },
    // desk nook
    { a: [11.66, 17.94], b: [14.24, 17.94], t: 0.86 },
    { a: [14.48, 13.11], b: [14.48, 17.51], t: 0.4, openings: [{ type: 'arch', range: [13.11, 17.51], head: 7.78, radius: 1 }] },
    // kitchen
    { a: [17.82, 32.19], b: [17.82, 34.39], t: 0.55 },
    { a: [23.57, 26.09], b: [27.25, 26.09], t: 0.38 },
    { a: [23.57, 23.22], b: [23.57, 25.95], t: 0.65, openings: [{ type: 'arch', range: [24.56, 25.8], sill: 4.17, head: 7.33, radius: 0.62 }] },
    // primary suite
    { a: [27.25, 22.88], b: [27.25, 34.39], t: 0.72 },
    { a: [27.13, 19.13], b: [27.13, 22.88], t: 0.48, openings: [{ type: 'door', label: 'Primary bedroom', range: [19.4, 22.33], hinge: 'b', swing: -1 }] },
    { a: [27.3, 7.93], b: [27.3, 18.99], t: 0.82 },
    { a: [27.25, 22.88], b: [38.71, 22.88], t: 0.45, openings: [{ type: 'door', label: 'Primary bath', range: [32.15, 34.97], hinge: 'b', swing: 1 }] },
    { a: [27.85, 30.51], b: [27.85, 34.39], t: 0.55 },
    { a: [33.44, 30.27], b: [33.44, 34.39], t: 0.72 },
    { a: [33.44, 30.27], b: [35.91, 27.79], t: 0.48, openings: [{ type: 'door', label: 'Primary closet', span: [0.47, 2.97], hinge: 'a', swing: -1, bifold: true }] },
    { a: [35.91, 27.79], b: [38.71, 27.79], t: 0.55 },
    { a: [36.68, 22.88], b: [36.68, 25.04], t: 0.38, openings: [{ type: 'door', label: 'Linen closet', span: [0.25, 1.9], hinge: 'a', swing: 1, bifold: true }] },
    { a: [36.68, 25.04], b: [38.71, 25.04], t: 0.3 },
    // balcony side
    { a: [14.1, 0], b: [14.1, 1.15], t: 0.67, ext: true, balcony: true },
    { a: [27.1, 0], b: [27.1, 2.4], t: 0.5, ext: true, balcony: true }
  ],

  // floor finishes; anything not covered here gets the default plank floor
  floors: [
    { material: 'carpet', poly: [[0.32, 1.15], [14.1, 1.15], [14.1, 9.27], [14.38, 9.27], [14.38, 12.87], [0.32, 12.87]] },
    { material: 'carpet', poly: [[27.3, 8.96], [38.71, 8.96], [38.71, 22.88], [27.13, 22.88], [27.13, 19.13], [27.3, 19.13]] },
    { material: 'carpet', poly: [[0.32, 12.87], [5.68, 12.87], [5.68, 17.14], [4.45, 18.36], [0.32, 18.36]] },
    { material: 'concrete', poly: [[14.1, 0], [27.3, 0], [27.3, 7.86], [14.1, 7.86]] }
  ],

  // rect = [x0, y0, x1, y1] used for labels, the room list and camera framing
  rooms: [
    { id: 'living', name: 'Living Room', type: 'living', rect: [14.38, 7.86, 27.3, 22.88], size: [12.2, 14.7] },
    { id: 'kitchen', name: 'Kitchen', type: 'kitchen', rect: [17.82, 22.88, 27.25, 34.39] },
    { id: 'dining', name: 'Dining', type: 'dining', rect: [8.64, 24.08, 17.82, 34.39] },
    { id: 'bed1', name: 'Guest Bedroom', type: 'bedroom', rect: [0.32, 1.15, 14.1, 12.87], size: [13.1, 11.1] },
    { id: 'bath1', name: 'Hall Bath', type: 'bath', rect: [0.32, 12.87, 11.66, 24.08] },
    { id: 'closet1', name: 'Closet 1', type: 'closet', rect: [0.32, 12.87, 5.68, 18.37], small: true },
    { id: 'primary', name: 'Primary Bedroom', type: 'bedroom', rect: [27.3, 8.96, 38.71, 22.88], size: [10.7, 13.4] },
    { id: 'bath2', name: 'Primary Bath', type: 'bath', rect: [27.25, 22.88, 38.71, 34.39] },
    { id: 'closet2', name: 'Closet 2', type: 'closet', rect: [33.42, 27.79, 38.71, 34.39], small: true },
    { id: 'laundry', name: 'Laundry', type: 'laundry', rect: [-0.74, 28.41, 8.64, 33.87] },
    { id: 'hall', name: 'Hall', type: 'hall', rect: [-1.26, 24.08, 8.64, 28.41], small: true },
    { id: 'nook', name: 'Desk Nook', type: 'other', rect: [11.66, 12.87, 14.48, 17.93], small: true },
    { id: 'balcony', name: 'Balcony', type: 'outdoor', rect: [14.1, 0, 27.1, 7.86], outdoor: true }
  ],

  // lowered ceilings and soffits; everywhere else is the full 9 ft 2 in
  drops: [
    // hall, laundry and baths: 7 ft 6 in
    { poly: [[-1.26, 28.41], [8.84, 28.41], [8.84, 24.08], [-1.26, 24.08]], z: 7.5 },
    { poly: [[-0.74, 33.87], [8.64, 33.87], [8.64, 28.41], [-0.74, 28.41]], z: 7.5 },
    { poly: [[0.32, 24.08], [10.49, 24.08], [11.66, 22.88], [11.66, 12.87], [5.68, 12.87], [5.68, 17.14], [4.45, 18.37], [0.32, 18.37]], z: 7.5 },
    { poly: [[27.27, 34.39], [33.42, 34.39], [33.42, 30.27], [35.86, 27.79], [38.71, 27.79], [38.71, 22.88], [27.27, 22.88]], z: 7.5 },
    // the low soffit across the dining nook, 6 ft 1 in underneath
    { poly: [[8.64, 34.39], [17.82, 34.39], [17.82, 32.81], [9.67, 32.81], [8.64, 31.81]], z: 6.07 },
    // over the kitchen cabinets
    { poly: [[17.82, 34.39], [21.18, 34.39], [21.18, 31.95], [17.82, 31.95]], z: 8 },
    { poly: [[21.18, 34.39], [27.23, 34.39], [27.23, 32.77], [21.18, 32.77]], z: 8 },
    { poly: [[25.69, 32.77], [27.23, 32.77], [27.23, 26.11], [25.69, 26.11]], z: 8 },
    // coffee bar and desk nook
    { poly: [[23.59, 26.11], [27.13, 26.11], [27.13, 22.91], [23.59, 22.91]], z: 7.55 },
    { poly: [[11.66, 17.93], [14.48, 17.93], [14.48, 12.87], [11.66, 12.87]], z: 8 },
    // along the bedroom walls, 8 ft underneath
    { poly: [[12.66, 12.87], [14.38, 12.87], [14.38, 9.27], [14.1, 9.27], [14.1, 1.15], [12.66, 1.15]], z: 8.04 },
    { poly: [[0.32, 12.87], [1.8, 12.87], [1.8, 1.15], [0.32, 1.15]], z: 8.04 },
    { poly: [[27.13, 22.88], [28.81, 22.88], [28.81, 8.96], [27.3, 8.96], [27.3, 19.13], [27.13, 19.13]], z: 8.04 }
  ],

  moldings: [
    // the picture rail around the living, dining and kitchen
    { path: [[26.89, 22.91], [26.89, 8.2], [14.67, 8.2], [14.67, 14.11]], z: 8.27, h: 0.16, d: 0.12 },
    { path: [[14.67, 15.97], [14.67, 18.37], [12.01, 18.37], [12.01, 22.94], [10.67, 24.32], [8.83, 24.32], [8.83, 32.02], [9.67, 32.81], [17.54, 32.81], [17.54, 31.88], [18.12, 31.88]], z: 8.27, h: 0.16, d: 0.12 },
    { path: [[23.25, 26.28], [23.25, 22.89], [26.89, 22.89]], z: 8.27, h: 0.16, d: 0.12 },
    // the chair rail in the dining nook
    { path: [[8.83, 28.2], [8.83, 29.34]], z: 3.1, h: 0.2, d: 0.14 },
    { path: [[8.83, 31.64], [8.83, 34.05], [17.54, 34.05], [17.54, 31.92]], z: 3.1, h: 0.2, d: 0.14 }
  ],

  // built-ins that come with the unit (x, y = north-west corner; w along x, d along y)
  fixtures: [
    // kitchen
    { type: 'base', x: 24.72, y: 30.4, w: 2.17, d: 3.61, facing: 'w', units: 1, front: [30.4, 31.88] },
    { type: 'base', x: 21.18, y: 31.88, w: 3.54, d: 2.13, facing: 'n', units: 2 },
    { type: 'base', x: 24.72, y: 26.28, w: 2.17, d: 1.61, facing: 'w', units: 1 },
    { type: 'range', x: 24.59, y: 27.89, w: 2.3, d: 2.51, facing: 'w' },
    { type: 'fridge', x: 18.16, y: 31.4, w: 2.95, d: 2.54, facing: 'n', h: 5.84, style: 'side' },
    { type: 'uppers', x: 18.09, y: 31.95, w: 3.09, d: 2.06, facing: 'n', z: [5.95, 8], units: 2 },
    { type: 'uppers', x: 21.18, y: 32.81, w: 4.54, d: 1.2, facing: 'n', z: [4.5, 8], units: 4 },
    { type: 'uppers', x: 25.69, y: 30.4, w: 1.2, d: 2.41, facing: 'w', z: [4.5, 8], units: 2 },
    { type: 'uppers', x: 25.69, y: 27.89, w: 1.2, d: 2.51, facing: 'w', z: [6.05, 8], units: 2 },
    { type: 'uppers', x: 25.69, y: 26.28, w: 1.2, d: 1.61, facing: 'w', z: [4.5, 8], units: 1 },
    { type: 'microwave', x: 25.48, y: 27.89, w: 1.41, d: 2.51, facing: 'w', z: [4.6, 6.03] },
    { type: 'tiles', x: 21.18, y: 33.96, w: 5.71, d: 0.05, z: [3, 4.5] },
    { type: 'tiles', x: 26.84, y: 26.28, w: 0.05, d: 7.73, z: [3, 4.5] },
    { type: 'peninsula', x: 17.33, y: 22.81, w: 5.92, d: 3.5, facing: 's', splash: ['e'], dishwasher: [18.1, 20.12], sink: [21.63, 25.14] },
    // coffee bar beside it
    { type: 'base', x: 23.93, y: 23.6, w: 2.96, d: 2.3, facing: 'n', units: 2, splash: ['s', 'e', 'w'] },
    { type: 'tiles', x: 23.93, y: 25.85, w: 2.96, d: 0.05, z: [3.3, 7.55], tone: 'deep' },
    // desk nook off the living room
    { type: 'base', x: 12.02, y: 13.11, w: 2.19, d: 4.39, facing: 'e', units: 4, wide: true },
    { type: 'ledge', x: 12.02, y: 13.11, w: 1.19, d: 4.4, z: [6.1, 6.5] },

    // dining nook: the air handler's panel and return grille
    { type: 'grille', x: 8.81, y: 29.34, w: 0.09, d: 2.3, facing: 'e', z: [2.1, 6.15] },
    // air vents over the hall, the desk nook and the two bedroom doors
    { type: 'grille', x: 8.84, y: 24.46, w: 0.06, d: 1.3, facing: 'e', z: [8.5, 9] },
    { type: 'grille', x: 14.65, y: 9.78, w: 0.05, d: 1.24, facing: 'e', z: [7.2, 8] },
    { type: 'grille', x: 14.65, y: 14.35, w: 0.07, d: 1.38, facing: 'e', z: [8.05, 9.02] },
    { type: 'grille', x: 26.84, y: 20.16, w: 0.05, d: 1.38, facing: 'w', z: [7.25, 7.75] },

    // outlets, switches, the thermostat and the smoke alarm
    { type: 'plate', x: 15.17, y: 8.2, facing: 's', style: 'switch', z: [4] },
    { type: 'plate', x: 15.31, y: 8.2, facing: 's', style: 'outlet', z: [1.25] },
    { type: 'plate', x: 14.65, y: 8.75, facing: 'e', style: 'alarm', z: [8.6] },
    { type: 'plate', x: 12.01, y: 13.73, facing: 'e', style: 'outlet', z: [3.4] },
    { type: 'plate', x: 12.01, y: 14.35, facing: 'e', style: 'outlet', z: [3.4] },
    { type: 'plate', x: 12.01, y: 15.93, facing: 'e', style: 'outlet', z: [3.4] },
    { type: 'plate', x: 12.01, y: 19.47, facing: 'e', style: 'outlet', z: [1.25] },
    { type: 'plate', x: 12.01, y: 20.85, facing: 'e', style: 'outlet', z: [1.25] },
    { type: 'plate', x: 26.89, y: 14.15, facing: 'w', style: 'outlet', z: [1.25] },
    { type: 'plate', x: 8.36, y: 28.18, facing: 'n', style: 'thermostat', z: [5] },
    { type: 'plate', x: 8.84, y: 28.86, facing: 'e', style: 'switch', z: [4] },
    { type: 'plate', x: 23.9, y: 23.25, facing: 'e', style: 'switch', z: [4] },
    { type: 'plate', x: 20.29, y: 22.88, facing: 'n', style: 'outlet', z: [1.6] },
    { type: 'plate', x: 22.46, y: 33.94, facing: 'n', style: 'outlet', z: [3.75] },
    { type: 'plate', x: 26.83, y: 31.12, facing: 'w', style: 'outlet', z: [3.75] },
    { type: 'plate', x: 26.83, y: 27.14, facing: 'w', style: 'outlet', z: [3.75] },

    // hall bath
    { type: 'vanity', x: 9.46, y: 13.18, w: 1.88, d: 4.27, wall: 'e' },
    { type: 'toilet', x: 11.34, y: 18.79, facing: 'w' },
    { type: 'tub', x: 0.67, y: 18.65, w: 3.47, d: 4.88, open: 'e', faucet: 's' },
    { type: 'wires', x: 9.39, y: 20.61, w: 1.93, d: 2.27, z: [1.5, 2.8, 4.1, 5.4, 6.6] },

    // primary bath
    { type: 'vanity', x: 27.61, y: 23.12, w: 1.81, d: 4.22, wall: 'w' },
    { type: 'toilet', x: 27.61, y: 28.68, facing: 'e' },
    { type: 'tub', x: 28.13, y: 30.51, w: 4.95, d: 3.5, open: 'n', faucet: 'e' },
    { type: 'base', x: 36.48, y: 25.18, w: 1.89, d: 2.34, facing: 'w', units: 1, drawers: 3 },
    { type: 'wires', x: 36.89, y: 23.12, w: 1.48, d: 1.75, z: [1.5, 2.8, 4.1, 5.4, 6.6] },

    // closets and laundry
    { type: 'wires', x: 0.67, y: 13.18, w: 1.2, d: 4.88, z: [6.9], rod: 'e' },
    { type: 'wires', x: 1.87, y: 16.93, w: 2.44, d: 1.13, z: [6.9], rod: 'n' },
    { type: 'wires', x: 37.17, y: 28.1, w: 1.2, d: 5.91, z: [3.5, 6.9], rod: 'w' },
    { type: 'wires', x: 33.8, y: 32.81, w: 3.37, d: 1.2, z: [6.9], rod: 'n' },
    { type: 'wires', x: -0.4, y: 28.68, w: 1, d: 4.85, z: [6] },
    { type: 'washer', x: -0.33, y: 28.68, w: 2.58, d: 2.41, facing: 'e', style: 'top' },
    { type: 'dryer', x: -0.33, y: 31.12, w: 2.58, d: 2.38, facing: 'e', style: 'top' },
    { type: 'waterheater', x: 7.4, y: 32.64 },
    { type: 'airhandler', x: 6.58, y: 29.2, w: 1.85, d: 2.27 },

    // ceiling lights and fans
    { type: 'fan', x: 20.74, y: 16.04 },
    { type: 'fan', x: 7.16, y: 7.27 },
    { type: 'fan', x: 33.18, y: 16.38 },
    { type: 'tracklight', x: 13.18, y: 30.64, len: 1.8, lamps: 3, along: 'x' },
    { type: 'tracklight', x: 22.46, y: 29.61, len: 3.4, lamps: 6, along: 'x' },
    { type: 'drumlight', x: 3.59, y: 26.21 },
    { type: 'flushlight', x: 3.69, y: 31.09 },
    { type: 'flushlight', x: 7.16, y: 21.98 },
    { type: 'flushlight', x: 33.11, y: 26.35 },
    { type: 'flushlight', x: 25.41, y: 24.46, r: 0.25 }
  ],

  railings: [
    { a: [14.44, 0.25], b: [26.85, 0.25] },
    { a: [27.1, 2.4], b: [27.1, 7.52] }
  ],

  spawn: { x: 0.05, y: 26.21, facing: 'e' },

  // Surroundings placed by hand for this building.
  site: {
    ground: [18.7, 17.2],
    walkway: 'w',
    palms: [[-16, 2, 21, 2.5], [-18, 18, 25, 2], [6, -17, 23, 3], [36, -16, 26, 2.5], [56, 6, 22, 2], [57, 28, 25, 3], [26, 52, 23, 2], [-12, 48, 20, 2.5], [-30, -22, 27, 3], [70, -20, 24, 2]],
    hedges: [[40.3, 11.1, 43.3, 32.4], [1.3, -3.35, 12.8, -0.35], [2, 36, 36, 39]],
    trees: [[-42, 10, 1.2], [-38, 44, 1], [84, 40, 1.3], [20, -46, 1.1], [92, -10, 1]],
    buildings: [[-70, -55, 110, 46, 40, 0.15], [55, -95, 120, 50, 50, -0.05], [140, 15, 50, 120, 40, 0], [-110, 55, 50, 100, 30, 0.1], [40, 120, 130, 50, 40, 0.05], [-60, 140, 80, 50, 50, -0.2]]
  },

  nightLights: ['living', 'kitchen', 'primary'],

  // The building's real compass orientation is unknown, so the sun is aimed through the windows.
  sunAz: { morning: 24, midday: 12, sunset: 38, night: 30 }
};

export const portofinoB1Tour: Plan = mirrorPlan(portofinoB1, {
  id: 'portofino-b1-tour',
  name: 'B1 mirrored',
  note: 'The way round the 3D tour shows it, with the laundry on the left as you come in. Measured from that tour to about an inch on walls and openings. The balcony is estimated.'
});
