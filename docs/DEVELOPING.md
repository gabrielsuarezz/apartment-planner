# Developing the planner

Companion to NOTES.md (what the app does, file map, roadmap). This file holds the conventions,
the decisions behind the code, the traps already found, and the detailed plan for the next work.

## Ground rules

- Every size carries a trust tag: Published, Estimated, Typical (stand-ins) or Edited. Never
  guess a dimension silently; say in `notes` which figures are published.
- Furniture is in inches and never depends on a plan. Plans are in feet.
- `src/model/` stays pure (no three.js, no DOM) and every new rule there gets unit tests.
- New logic is TypeScript. The older engine builders are JavaScript with `.d.ts` siblings;
  update the `.d.ts` when a builder's return value changes.
- Commit after each finished piece, with plain messages. Nothing is pushed.
- Node 22.11 is installed, so the toolchain is pinned (Vite 6, Vitest 3). Bump only after a
  Node update.

## Coordinates and conventions

- Plan: x east, y south, feet, wall points on centerlines. Scene: plan x is world x, plan y is
  world z, height is world y.
- An entry's `rot` is degrees: 0 = back toward north (front faces +y, south); positive turns
  the front from south toward east. `frontOf(rot) = (sin, cos)`; width axis `(cos, -sin)`.
  Scene `rotation.y = rot * PI / 180`. `rotateAbout` in `model/geometry.ts` turns points in the
  same sense, so turning a group = rotate positions about a center and add the step to `rot`.
- `wrapRot` keeps angles in -180..180, and a half turn reads -180 (tests should compare
  `Math.abs`).
- Models are built in inches, origin at the footprint center on the floor, back toward -z.
  `FURNITURE.build` scales to feet. Wall pieces and hanging lights are built around
  `spec.elev` (wall: center height; ceiling: bottom height) with the origin still on the
  floor; hanging lights also read `spec.ceilingIn`, which placement.ts passes.

## How the pieces fit

- One zustand store (`src/store/index.ts`). The engine and the React UI read it and change it
  only through `actions`.
- Undo: `commit(next, {history, coalesce})` pushes a snapshot. A drag is one step:
  `beginGesture(id)` ... `moveEntry`/`moveBy` ... `endGesture()`. Quick repeats of the same
  edit (nudges, swaps of one piece) share a `coalesce` key and fold into one step.
- Selection: `selection` (all picked uids, last = primary) and `selected` (the primary,
  whose card shows). Always set both through `choose()` / `NONE` in the store.
- Placement layers (`placementOf`): floor, rug, wall, surface, ceiling. Only floor pieces
  block each other. Fixtures block floor pieces and rugs. Wall, surface and ceiling pieces
  see only walls (`obstacles`).
- Resting: a surface piece rests on the highest top under its center (`supportOf`). Tops come
  from furniture (`topOf`: tables, storage, ottomans) and the plan (`fixtureTops`: counters,
  island, dishwasher, vanities, washer/dryer, heights matching builder.js). Riders move and
  turn with their host (`carried`). During a gesture, what rides on each moved piece is fixed
  when it first moves (`gestureRiders` map), so a table can't scoop up things it passes under.
- Swaps (`swapped` + `swapSelected`): same category, else same group, same placement; real
  pieces before stand-ins. Pieces that back onto walls (`keepsBack`) keep their back edge.
  A carried height is clamped with `elevated`; riders follow a shifted host.
- Walls: each wall is built twice (`full`, `cut` groups) plus a `hung` group for fixtures hung
  high on it. `apt.setWalls(up, hung)` flips them without rebuilding. Cutaway mode keeps an
  outside wall up only while the camera sees its room side (`applyWalls` in engine.ts, with
  hysteresis). Plan view hides hung fixtures.
- Outlines (`engine/outline.ts`): flat stamps into a small mask target, then a full-screen
  rim pass limited by scissor to the objects' screen box. Drawn after `visuals.render`.
- Sounds (`engine/sound.ts`): synthesized, lazy AudioContext, mute from the store's `sound`.
  Placement asks for sounds through `host.cue(name)`.

## Traps already found

- three 0.187: `Sky` outputs raw HDR, so visuals.js patches it with the old film curve
  (`compressSky`); light units changed (see `tune` in visuals.js). PCFSoftShadowMap is gone,
  so the engine asks for PCFShadowMap.
- Frames are drawn on demand (`needsDraw` in engine.ts): when the camera moved, for a second
  after any input, store change or `invalidate()`, at 30 fps while standing in walk mode, and
  once a second otherwise. Anything that changes the picture on its own, without input or the
  store, must call `invalidate()` or it shows up to a second late.
- Static meshes are merged per material (`merge.ts`, called at the end of `buildApartment` and
  `buildSurroundings`), group by group: each wall's full, cut and hung groups, the fixtures,
  the ceiling. Doors stay separate. A new part that moves, is clicked, or is looked up later
  needs a `userData` entry or a place in `keep`, or it gets folded away. In Chrome on Windows
  every draw call goes through ANGLE to Direct3D, so the count of meshes, not the triangles,
  decides the frame time; the scene is drawn several times a frame.
- n8ao's `transparencyAware` (on by itself once it sees glass) walks the scene four times and
  draws it twice more every frame. It is turned off.
- Chrome can lose the WebGL context (a driver reset) or fall back to drawing on the processor
  (SwiftShader) after a GPU process crash. App.tsx rebuilds the engine when the context comes
  back, and `engine.gpu.software` turns the effects off and shows how to fix it. A stuck Chrome
  GPU process also slows every WebGL page on the machine with regular ~90 ms stalls; only a
  Chrome restart clears it (compare with a bare WebGL page before blaming the app). Headless
  test runs draw on SwiftShader too, so `?fresh=1` counts as hardware unless `?gpu=software`.
- Sunbeam shader NaNs under MSAA blackened the walk view; keep its clamps.
- postprocessing's EffectComposer leaves `renderer.autoClear = false`; anything that renders
  afterwards must save and restore renderer state (outline.ts does).
- `setPointerCapture` throws right after `requestPointerLock`; engine.ts returns before it.
- Native number-input validation (min/step) silently blocks form submits; forms use
  `noValidate` and `step="any"`.
- PowerShell redirection writes a byte-order mark that breaks JSON; write job files with a
  file tool. In PowerShell, pass a multi-line commit message with `-F file`, not a here-string
  argument.
- Vite reloads the page when a module without HMR changes, so browser tests run while other
  files are being edited can fail with "execution context destroyed". Rerun once edits stop.
  The first test after a fresh dev server can also time out while modules compile.
- Alignment snapping still applies on a coarse grid; tests that expect exact grid values must
  pick a spot with nothing to line up with (Alt held mid-drag places freely to the inch).

## Testing and looking at it

- `npx tsc --noEmit`, `npx vitest run`, `npx playwright test` (start the dev server first:
  `npx vite --host 127.0.0.1`). Browser tests share helpers in `tests/e2e/helpers.ts`.
- Screenshots: `node tests/probe.mjs --jobs tests/shots/jobs.json --out tests/shots/probe`.
  Jobs take `query`, `evalFile` (one file or a list sharing one scope; `tests/shots/furnish.js`
  and `tests/shots/tabletop.js` furnish B1), `eval`, `wait`, `settle`, `after`, `size`, `ui`.
  `tests/shots/presets.js` (after those two) saves B1 presets and switches to the sample plan,
  with `tryIn(name, room)`. `tests/shots/` is git-ignored. Always look at the pictures, not
  just the exit code.
- Catalog contact sheet: `/?gallery=1&group=decor&variants=1`.
- Test hooks: `window.__app` (store, actions) and `window.__planner.debug` (scene, renderer,
  cameras, apt, placement with `knob` and `highlights()`).

## Room presets (done)

- `src/model/rooms.ts` is pure and tested (`tests/unit/rooms.test.ts`). A `RoomPreset` is
  `kind: 'room'` (frame = the room's clear floor) or `'group'` (frame = the box around the
  picked footprints). Pieces are in feet from the frame center. A tabletop piece names its
  host by index (`on`). Floor, rug and wall pieces record `walls`: the gap to each wall of
  their own room they stood within 1.5 ft of (`NEAR`), on the plan's sides n/e/s/w.
- `roomBox(plan, room)` is the clear floor measured from `plan.walls`: each side comes in by
  half the thickness of the wall covering most of it, and a side with no wall stays at the
  rect line (`walled[side]` false). `roomInterior`'s flat 0.45 ft trim was off by up to
  1.3 in against B1's 0.67 ft exterior walls. A short stub of thick wall must not decide a
  side: B1's living room east side is 1.1 ft of 0.67 ft wall, then 13.6 ft of 0.375 ft wall.
- Fitting (`fitPreset`, all four turns, best first):
  - Positions and `walls` sides rotate with the turn (`turnSide`).
  - Pieces less than 9 in apart move as one cluster (union-find; rugs never join). Riders
    follow their host.
  - Per axis, a cluster against both walls is centered between the gaps, against one wall it
    keeps that gap. A free cluster facing an anchored one (overlapping across the axis, within
    3 ft) keeps its distance to it; that keeps the coffee table in front of the sofa. Otherwise
    a room preset keeps the proportional position and a group stays centered as a block.
  - Negative saved gaps (a piece saved slightly into a wall) count as flush.
  - Wall pieces then snap to the real wall face (`snapToWall`, reach 1 ft) when one faces the
    same way.
- Scoring (`scoreFit`, also used live while dragging): overlaps between floor pieces except
  the pairs that overlapped when saved (`allowed`, for tucked-in chairs), walls, built-ins,
  furniture that stays, wall pieces with no wall behind them (an open side), and sticking out
  of the room box or polygon. Ties go to the closest shape match (room presets only), then
  the smaller turn.
- Store: `presets` (saved in the library; `cleanPreset` drops a preset whose pieces are
  malformed rather than renumbering hosts), `presetSave` (the dialog), `group` (the tried
  preset: fits, index, drag offset, live report, and `replace`). The store scores with the
  colliders the engine registers through `setColliderSource`; without an engine (unit tests)
  only the room's shape counts. `groupEntries(s)` gives the ghost pieces where they are now.
- Engine: ghosts are built like `placing` (see-through, tinted red when in `report.bad`),
  with floor outlines. What `replace` would take away is hidden while trying. Pressing on a
  ghost drags the group (grid-snapped offset, Alt free). A press without moving, Enter or
  the card's Place it puts it down in one commit. R and Shift+R step through the fits.
- A room's pieces are those whose center `roomAt` gives as that room. B1's living room rect
  runs to the island, so its counter stools count as living room pieces; save a picked group
  to leave them out.

## Shopping list (done)

- `src/model/shopping.ts` (tested in `tests/unit/shopping.test.ts`): `shoppingRows` makes one
  row per item and size option, with the colors placed. Real pieces come first, in catalog
  group order then by name, so rows do not jump when a status changes. Stand-ins and missing
  items come after, with no price or link. `shoppingTotals` counts real pieces only.
  `listText` is the plain text that Copy list puts on the clipboard.
- The unit price is the first dollar figure of the item's free-text `price` (`priceNumber`).
  When the text says more than that ("Retailed $899–$1,099, discontinued"), the row shows it
  too, so a range is never read as a firm price.
- `src/ui/ShoppingList.tsx`: the dialog (`shoppingOpen` in the store, the toolbar's Shopping
  list button). A status change goes through `actions.setItemStatus`, which every copy of the
  item shares. When the clipboard is refused, the text appears in a box to copy by hand.
- Dialogs keep the keyboard: placement's key handler ignores keys while any `.pe-backdrop`
  is open, so R or Delete pressed on a dialog button cannot touch the selected piece.
- The Windows clipboard hands text back with `\r\n`; tests that read it normalize.
- The toolbar in 3D view is about 1,200 px wide (right edge at 1,214 px), so below 1,600 px
  the bottom-right hint sits above the toolbar, and below 1,240 px (where the toolbar wraps)
  it is hidden. A new toolbar button needs another look at those widths (the probe can
  measure `.tools` and `#hint` with `getBoundingClientRect`).

## Lamps at night (done)

- `src/model/lighting.ts` (tested): `lampGlow(spec)` gives where the light sits in a `lamp`
  or `pendant` kit piece, in inches along its width and up. It follows the shade sizes in
  `kit/decor.js` and `kit/ceiling.js`, so change both together. `lampLights` places them in
  the plan, raised by what each piece rests on. `nearestLamps` picks the closest.
- `src/engine/lamps.ts`: a pool of 6 non-shadow point lights (warm, inverse-square, 15 ft
  reach, strengths in `LAMP_TUNE`). The engine sets the pool's size from the time of day and
  quality: 0 by day, 6 at night in HD, 3 otherwise. Unused lights stay visible at zero
  strength, because three.js recompiles every lit material when the number of visible lights
  changes; `tests/e2e/lamps.spec.ts` checks the program count stays put while lamps move.
- `engine.ts` `updateLamps()` runs each frame. It re-reads lamp positions after any layout or
  catalog change and re-picks the nearest lamps when the view's middle (or the walker) moves
  2 ft. The rooms' ceiling night lights stay as they were.
- The shades did not need their own glow: the light inside lights them, and the bulb meshes
  bloom at night.

## Photo mode (done)

- `photo` in the store sets `body[data-photo="on"]`, which hides every panel except
  `#photo-bar`. Entering it lets go of the selection, a piece being placed, a tried preset and
  the measure tool, and placement ignores the pointer, so no editing aid is in the picture.
- `engine.takePhoto()` renders one frame at twice the screen's pixel ratio (at most 3200 px
  on the long side) with the effects on, then calls `canvas.toBlob` in the same task: the
  renderer has no `preserveDrawingBuffer`, and the buffer stays valid until the browser
  composites. Resolution and quality are put back right after. The floor plan view (an
  orthographic camera) never runs the effects, so its photos are plain renders.
- `photoName(plan, layout, date)` in `model/plan.ts` names the file, in local time.

## Later stages

Stages 5 (calibrate from a measured length, move walls, door-swing and walkway checks) and 6
(shared saving: Vercel functions, Upstash Redis, Vercel Blob, a household passcode,
local-first sync) are described in the approved plan. Deploying to Vercel waits on a one-time
`npx vercel login` by the owner.
