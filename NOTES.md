# Home planner: project notes

A 3D planner for furnishing a home at true scale: walk through a floor plan, place real
furniture, and compare layouts. It started with Portofino Place Apartments (West Palm
Beach, FL), plan B1: 2 bed / 2 bath, 1,109 sq ft.

Live at https://apartment-planner-plum.vercel.app/ (Vercel, deployed from the `main` branch
of the private GitHub repo; every push to `main` redeploys).

## Running it

```
npm install
npm run dev          # http://127.0.0.1:5173
npm test             # logic tests
npm run test:e2e     # browser smoke tests (uses the installed Chrome; starts the dev server if needed)
npm run build        # type check + production bundle in dist/
```

Node 22.11 is installed on the development machine, which is just below what Vite 7+ and
Vitest 4+ need, so the toolchain is pinned to Vite 6 and Vitest 3. After a Node update,
bump both in package.json.

Useful URL options: `?plan=<id>`, `?view=overview|plan|walk`, `?light=morning|midday|sunset|night`,
`?room=<room id>`, `?hq=0|1`, `?walls=up|auto|down`, `?tray=0|1`, `?gpu=software|hardware`
(act as if Chrome is or is not drawing without the graphics card), and `?fresh=1` (ignore and
do not write anything saved on this device; used by tests).

If it is slow or choppy in Chrome: the app draws only while something changes, so a still
view costs nothing. Lasting stutter usually means Chrome's own graphics process is stuck after
a driver crash, which slows every 3D page; restart Chrome fully (`chrome://restart`). The app
says so when Chrome has fallen back to drawing on the processor.

Conventions, design decisions, known traps and the detailed plan for the next work are in
`docs/DEVELOPING.md`. Read it before changing code.

## How it is put together

One store holds everything. The 3D engine and the interface both read it and change it
through the same actions.

- `src/model/`: pure logic with unit tests. `types.ts` (data shapes), `plan.ts` (openings,
  bounds, rooms, ceiling heights, surroundings), `mirror.ts` (a plan and its starting layout
  flipped east to west), `catalog.ts` (resolving a placed piece to its exact spec:
  size option, color variant, your size edits), `layout.ts` (footprints, clearances,
  snapping, edits), `presets.ts` (the kinds of piece you can add in the app), `rooms.ts`
  (room presets: saving a room or a group, and fitting it into any room), `shopping.ts`
  (the shopping list's rows, totals and text), `lighting.ts` (where each lamp's light comes
  from, and which lamps get one), `units.ts`.
- `src/data/`: what ships with the app. `plans/` (one file per floor plan, in feet),
  `catalog/ours.ts` (the real pieces we have picked, in inches), `catalog/listings.ts`
  (secondhand furniture and decor we are considering), `catalog/basics.ts`
  (generic stand-ins at typical sizes), `catalog/midcentury.ts` (a mid-century modern
  collection of stand-ins, each with a "Look for" shopping note), `index.ts` (registers plans and items, and holds
  each plan's starting layout).
- `src/store/`: `index.ts` (state and every action, including undo), `library.ts` (saving
  on this device: layouts, your own pieces, your size edits, room presets), `prefs.ts` (per-device
  settings and URL options).
- `src/engine/`: three.js only. `engine.ts` (views, walls, walking, doors, measuring,
  minimap), `placement.ts` (furniture objects, resting heights, selection guides, the rotate
  handle, dragging, placing), `outline.ts` (hover and selection outlines), `sound.ts`
  (synthesized interface sounds), `builder.js` (floor plan to 3D: walls, doors,
  ceilings, trim, surroundings), `builtins.js` (cabinets, appliances, bath fittings, closet
  shelves, fans and ceiling lights), `shapes.js` (mesh helpers both use),
  `furniture.js` (the hand-built models), `materials.js`, `visuals.js` (time of day, sky,
  sunbeams, effects), `lamps.ts` (the pool of lights lamps get at night), `thumbnails.ts`.
- `src/engine/kit/`: the generic furniture kit. `parts.js` (shared building blocks),
  `finishes.js` (fabric, wood, metal, stone and so on from a short description),
  `seating.js`, `surfaces.js` (beds, tables, storage), `decor.js` (rugs, lamps, plants,
  art, mirrors, curtains), `tabletop.js` (vases, books, bowls, candles, small plants),
  `ceiling.js` (pendant lights), `plump.js` (a rounded box that can swell, lean and dimple,
  for cushions and boards), `listings.js` (the listing couches and beds), `finds.js` (the other
  listings: shelves, cabinets, tables, lamps, wall art, a rug, a record player), `index.js`
  (the list of builders).
- `src/ui/`: React panels. `App.tsx`, `panels.tsx`, `CatalogTray.tsx`, `Inspector.tsx`,
  `PieceEditor.tsx` (add or edit your own piece), `Presets.tsx` (the presets list, saving one,
  and the card while one is tried in a room), `ShoppingList.tsx`, `Gallery.tsx` (a contact sheet of every
  model at `/?gallery=1`, with `&group=seating`, `&find=word` to match ids, `&variants=1`, `&big=1`
  and `&from=x,y,z` to look from another side).
- `tests/unit/`, `tests/e2e/`: tests. `tests/capture.mjs` and `tests/probe.mjs` take
  screenshots for comparing the look before and after a change (`npm run shots`).

Units: plans are in feet (x east, y south, wall points on centerlines). Furniture is in
inches and never depends on a plan, so every piece works in any home.

## Decorating controls

- Drag a piece to move it. Its center snaps to the grid picked in the toolbar (1 in, 3 in,
  6 in or 1 ft). Floor pieces then pull flush against walls and furniture within 3 inches,
  and everything lines up with the edges and centers of nearby pieces (the coral lines).
  Hold Alt while moving to place freely, to the inch.
- Turn a piece with the round handle in front of it (15° steps, Alt for 1°), or press R
  for 90° and Shift+R for 15°.
- Swap a piece for another of the same kind with `[` and `]` or the Swap list on its card.
  It keeps its spot and the way it faces; sofas, beds, storage and wall pieces keep their
  back edge where it was. Quick swaps undo in one step.
- E picks up another of the selected piece (same color and size) to put down with a click.
  Ctrl+D makes a copy a foot away; Alt-drag drags off a copy.
- Small things (vases, books, table lamps, bowls) sit on whatever is under them: tables,
  dressers, shelves, ottomans, kitchen counters, vanities. They ride along when that piece
  moves or turns, and drop to the floor if it is taken away.
- Wall pieces snap to the nearest wall and face the room. Hanging lights hang from the
  ceiling; Raise and Lower on the card set how far the bottom is off the floor.
- Walls: Up, Cutaway, Down. In Cutaway outside walls drop while they stand between the camera
  and the rooms. Inside walls are low from afar; zoomed in on a room (`model/cutaway.ts`) they
  stand too, except the ones that would hide that room. Walls rise and sink rather than pop. Upper cabinets and other things hung high on a wall hide
  with it, and in the floor plan.
- Walking: click to look around with the mouse, Esc to let go. Touch keeps the stick.
- Pick several pieces with Shift+click, Shift-drag a box over the floor, or Ctrl+A. Drag
  any of them to move all, R turns them together, Ctrl+D copies them, Delete removes them.
  A click on one of them picks just that one; Esc lets go.
- Room presets: Save next to a furnished room in the Rooms list, or Save as preset on the
  card of several picked pieces. In Presets, "Try in a room" sets it up in any room of any
  plan as see-through pieces, at the best of four turns, and can take away what is in the
  room now. Pieces that stood against a wall go against the matching wall, pieces close
  together (chairs at a table) move as one, and tabletop things stay on their tables. The
  card lists anything that does not fit (red outlines). Drag it, R tries the next turn,
  Enter or a click puts it down as one undo step, Esc lets it go.
- Shopping list (toolbar): every real piece in the layout with how many, its status, price,
  subtotal and link, and totals for all, bought and still to buy. Prices come from each
  piece's price text, and pieces with none are counted apart. Stand-ins are listed separately
  with no prices. Copy list puts it on the clipboard as plain text.
- At night, floor and table lamps and pendants light up: the six nearest the middle of the
  view (three without HD) get a real warm light, which follows them as they move.
- Photo (toolbar) hides the interface so the view can be framed. Save photo downloads a PNG
  at twice the screen's resolution, with the effects on, named after the plan, layout and
  day. Esc or Done brings the interface back.
- Custom colors: the card of any kit-built piece (the stand-ins and the mid-century pieces)
  has a Custom colors section, open by default for sofas, chairs, beds, tables, storage and
  rugs. Each part (upholstery, legs, frame, top, fronts, handles, bedding, rug pattern and
  so on) has a row of palette chips; fabric and paint parts also take any color and fabric
  takes a weave (woven, boucle, velvet, knit, leather). Picks are saved on the placed piece
  (`colors` on the entry, read by `specFor`), so two copies of a sofa can differ. They carry
  over on swaps for the parts the new piece has, travel with presets, show on the shopping
  list, and dragging a picker is one undo step. A preset swatch replaces hand-picked colors
  on the parts it sets. Real products with hand-built models keep their own finishes. The
  palettes and part names are in `model/colors.ts`.
- Sound on or off from the toolbar.

## Mid-century collection

The Furnish tray has a Mid-century tab (search also finds it with "mid-century", "mcm" or
"danish"): about 50 generic pieces in the style of the 1950s and 60s, across seating, beds,
tables, storage, lighting, rugs and decor, in period colors and teak, walnut and rosewood.
Each piece's card notes what to search for when shopping for the real thing. They swap with
the plain stand-ins of the same kind, so `[` and `]` on any sofa or table flips through them
too. See them all at `/?gallery=1&style=midcentury`.

The kit gained what the style needs: splayed tapered legs (sofas, chairs, tables, case
pieces, beds), Danish wood arms, button tufting and bench seats on sofas, a curved-back dining
chair, molded shell chairs (`shellchair`: dowel, wire, pedestal or rocker base) and a plywood
lounge chair and ottoman (`lounge`), both in `kit/midcentury.js`; tulip pedestal tables;
sliding, slatted and mixed door-and-drawer fronts with finger or tab pulls, and an open stand;
a cane headboard; sputnik and saucer pendants, a mushroom table lamp, a sunburst mirror,
diamond, atomic and scallop rug patterns, and abstract "shapes" art. A piece's `style` field
puts it in a collection; `STYLES` in model/catalog.ts lists the collections.

## Secondhand listings

`catalog/listings.ts` holds 39 pieces from OfferUp and Facebook Marketplace: 15 couches, 2
ottomans, 6 queen beds, 3 coffee and side tables, 4 shelves, cabinets and dressers, 3 floor and
table lamps, a chandelier, a wall sculpture, a mirror, 2 rugs and a record player. They were
checked side by side with the sellers' photos in December 2026. They are real pieces, so they show under Ours and come first when swapping. Each has its price, a link
and where its size came from. The site is public: leave out seller names, places and messages.

`kit/listings.js` has four builders: `couch` (any sofa or sectional; its header lists the
options), `duo` (the two-piece green one), `footstool` and `queenbed` (six `style`s).
`kit/finds.js` has one builder per shape: `staggered` (the two geometric shelves), `cornercase`,
`clothdrawers`, `lowtable`, `tubeart`, `patchrug`, `recordplayer` and the two real lamps.
Named size buttons (`sizes`) stand a shelf up or lay it on its side, and open or close the
record player. Throw pillows are tagged `userData.loose` so the size check skips them.

`variantLabel` turns an item's variants from color swatches into named buttons: a reversible
chaise's side, or the sleeper tucked in or pulled out. Fabric colors are a bit lighter than in
the photos on purpose, because rooms darken them. `tests/unit/listings.test.ts` checks that
every model is drawn at its stated size.

When a listing sells, say so in its notes or remove it. A layout that used a removed piece
shows it as missing.

## Adding a furniture piece

The quick way is in the app: Furnish, then "Add your own". That piece is saved on the
device. To ship a piece with the app instead:

1. Find the real dimensions. In the item's `notes`, say which figures are published and
   which are estimated. Set `estimate` when the overall size is not confirmed. Never guess
   a size silently. Every size shows a tag in the app: Published, Estimated, Typical
   (stand-ins) or Edited.
2. Add an entry to `src/data/catalog/ours.ts`. Most pieces need no modeling code: set
   `kind` to a builder from `src/engine/kit/` (sofa, chair, bed, table, casegood, rug,
   lamp, pendant, plant, art, mirror, curtains, vase, books and more), set `placement` for
   anything that is not simply on the floor ('wall', 'surface' for tabletop things,
   'ceiling', 'rug'), tune it with `params`, and color it with
   `finish`, for example `{ body: 'fabric:#2c3e57:velvet', legs: 'wood:walnut' }`. Add
   `variants` to offer several colors. The comments at the top of each kit file list the
   options, and `basics.ts` has an example of every kind.
3. For an unusual shape, add a model to `src/engine/furniture.js` (`models.<name>`, built
   in inches with the origin at the center of the footprint on the floor and the back
   facing -z) and name it in the entry's `model`.
4. Check it at `/?gallery=1`.
5. Optionally add it to a plan's starting layout in `src/data/index.ts` with a new unique
   `id`. Existing saved layouts pick up new starting pieces once.

## Adding a floor plan

1. Copy `src/data/plans/sample-1bed.ts` and describe the new plan: outline, walls with
   their openings, floors, rooms (with a `type`), and built-in fixtures. The header of
   `portofino-b1.ts` explains the opening fields.
2. Register it in `src/data/index.ts`, with a starting layout if wanted.
3. Leave out `site`, `nightLights` and `sunAz` and the surroundings, night lighting and
   sun direction are worked out from the plan. Set them to place things by hand.
4. `npm test` checks every plan for walls of zero length, openings that fall off their
   wall, duplicate room ids and a start position outside every room.

## The B1 plan and the 3D tour

`portofino-b1.ts` is measured from the property's own 3D tour of a B1:
https://my.matterport.com/show/?m=byYBCxS6f6b&brand=0

- Walls and openings come from the tour's top-down view, checked with its measuring tool.
  The living room is 12' 2" wide, the guest bedroom 13' 1" by 11' 1", the primary 10' 8" by
  13' 5". The outline comes to 1,107 sq ft against the listed 1,109.
- Heights come from the measuring tool: ceilings 9' 2", hall 7' 6", the dining nook's soffit
  6' 1" underneath, window sills 2' 8", counters 36".
- Estimated, because the scan does not cover them or could not be measured: the balcony, the
  laundry and bath ceilings (taken as 7' 6", like the hall), and the toilets' exact shape.
- The toured unit is the mirror image of the leasing drawing. `portofino-b1` is laid out like
  the drawing, `portofino-b1-tour` ("B1 mirrored") like the tour; the second is made from the
  first by `mirrorPlan`, so edit only the first. The front door is at the end of the hall,
  not in the dining nook, where the first trace had it.
- Our unit is the mirrored one (laundry on the left as you come in), so the app opens on it.
  Arrangements saved on `portofino-b1` before it existed are copied over, turned around
  (`carryToTurnedPlan` in the store); the originals stay on `portofino-b1`.
- Trim, frames and doors in a cut wall stop just below the wall's top (`piece` and `doorLeaf` in
  `builder.js`): at the same height the two flicker through each other as the view turns.
- The slider's blinds are drawn open and the window blinds are up, so the view shows.
- When a plan's walls are corrected, `rehung` (layout.ts) moves saved TVs and pictures back to
  the wall face as layouts load. Furniture on the floor stays where it was put.

Plan fields added for this: `drops` (lowered ceilings and soffits), `moldings` (picture and chair
rail), `arch` openings, `bifold` doors, `blinds` and `grid` on windows, a room's measured
`size`, and the fixtures in `builtins.js`. All are optional, so simpler plans still work.

## Current furniture

CB2 Drommen queen bed, IKEA STOCKHOLM oval coffee table, wall TVs in 55/65/75 in, curved
boucle sofa and stacked swivel chair from an OfferUp listing (maker unknown, sizes
estimated; $850 and $350 on a moving-sale flyer, though the sofa's own listing is marked sold), Secretlab MAGNUS Pro desk and TITAN Evo chair. Candidates are under
Secondhand listings above.

## Roadmap

Done:
- Stage 0: baseline screenshots, git history.
- Stage 1: rebuilt on Vite, TypeScript and React with a central store; undo and redo;
  named layouts per plan; plans swap at runtime; three.js 0.187 with new effects; a
  sample second plan; unit and smoke tests.

- Stage 2: furniture library. Finishes, 14 generic builders, 65 stand-ins tagged "Typical
  size", color swatches, size corrections with restore, adding and editing your own
  pieces in the app, shopping status per piece.

- Stage 3: decorating controls (see above). Walls built once at both heights; clearances
  and overlap use true rotated shapes and angled walls; outlines on hover and selection;
  lift and settle when moving; soft sounds; tabletop decor and pendant lights (20 builders,
  about 80 stand-ins).

- Stage 4: picking several pieces; room presets that carry between plans; a shopping list
  with totals and a copy; lamps that light at night; photo mode.

- Since stage 4: recovery when Chrome drops the 3D view; smoother drawing (only when the
  view changes, merged static meshes); a mid-century collection of about 50 pieces; custom
  colors by part on any kit-built piece.

- Secondhand listings: 39 pieces modeled from their photos, couches and beds first, then
  tables, shelves, lamps, wall art, a mirror, rugs and a record player.

- B1 rebuilt from the 3D tour (see above), with its real cabinets, soffits, trim, doors and
  finishes, and a mirrored version.

- Softer light close to a lamp or ceiling fixture at night (`lamps.ts` edits the three.js
  falloff; a unit test fails if an upgrade changes the line it replaces).

- Deployed: https://apartment-planner-plum.vercel.app/ from GitHub `main`.

Next:
- Stage 5: calibrate a plan from a measured length, move walls, door-swing and walkway checks.
- Stage 6: shared saving between devices (Vercel functions, Redis for documents, Blob for
  photos, a household passcode).
- Later: in-app floor plan importer from an image, 3D model files for furniture, importing
  from a listing link, printable plans.

## Open items

- Still to ask sellers: overall size of the green sectional, the lit-headboard bed and the
  walnut platform bed (and whether it is a queen); chaise length and opened size of the brown
  sleeper; full width of the gray Kevin Charles and the orange East Side sofa; height of the
  Orlowski and the gray L-shape.
- Also to ask: real width of the sage IKEA sofa (the seller says 111.5", IKEA's own is 89.75");
  depth of the burnt orange sofa (24" is probably the seat); overall size of the gray
  mid-century sofa, the blue chaise sectional, the brown ottoman, the corner cabinet, the wall
  sculpture and the wave rug; headboard height of the pleated bed; height of the fluted table.
- Sold, kept for reference: the LOKALT rug and the Crosley record player.
- Swivel chair dimensions are estimates.
- The balcony's real size, and the laundry and bath ceiling heights, on move-in day.
- B1's compass orientation is unknown; the sun is aimed through the windows for looks.
- Layouts are saved per device (in each browser) until stage 6, so the live site and the
  local dev server do not share layouts.
- If the graphics card drops the 3D view (a driver reset, or too many 3D tabs), a notice
  shows and the view is rebuilt when Chrome gives it back, with a Reload button if it does not.
- Phones: the toolbar is one row that scrolls sideways, and the plan panel steps aside
  while a piece's card is open. The rooms list still takes room when nothing is selected.
