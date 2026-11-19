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
  (`compressSky`); light units changed (see `tune` in visuals.js). PCFSoftShadowMap falls back
  to PCF with a warning; harmless.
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
  `tests/shots/` is git-ignored. Always look at the pictures, not just the exit code.
- Catalog contact sheet: `/?gallery=1&group=decor&variants=1`.
- Test hooks: `window.__app` (store, actions) and `window.__planner.debug` (scene, renderer,
  cameras, apt, placement with `knob` and `highlights()`).

## Next: the rest of stage 4

### Room presets

- `src/model/rooms.ts`, pure, with tests:
  - `PresetPiece { item, size?, variant?, elev?, x, y, rot }`, positions in feet from the frame
    center.
  - `RoomPreset { id, name, roomType?, w, d, pieces, createdAt, from? }`.
  - `presetFromRoom(plan, roomId, entries, catalog, name, id)`: pieces whose center is inside
    the room; the frame is the room's clear interior (`roomBox`: rect inset by half a wall).
  - `presetFromEntries(plan, chosen, catalog, name, id)`: the frame is the box around the
    footprints.
  - `fitPreset(preset, plan, roomId, catalog, { walls, others, makeUid })`: returns
    `PresetFit[]`, best first, one per quarter turn.
- Fitting:
  - Rotate the frame for the turn (90 and 270 swap w and d).
  - Then map each piece axis by axis. A piece within about 1.5 ft of a frame side keeps that
    gap to the matching room side. A piece near both sides of an axis is centered. Anything
    else keeps its proportional position. Never scale furniture.
  - Surface pieces keep their offset from their host. Wall pieces stay anchored and keep
    their height.
- Scoring: count overlaps between floor pieces, overlaps with walls and fixtures (the
  engine's `apt.colliders`), overlaps with furniture already in the room, and pieces sticking
  out of the room or its polygon. Fewer is better; ties go to the closest aspect match, then
  to turn 0. Each problem gets a short note, for example "The Sofa sticks out by 7 in."
- Store and UI:
  - Presets are saved in the library (IndexedDB, `src/store/library.ts`, with validation).
  - "Save as preset" goes on the group card and on each room in the rooms panel.
  - A presets panel offers "apply to room".
  - Applying shows a ghost group (like `placing`, but a list). Drag it, R steps through the
    four fits, Enter or a click places it as one undo step, Esc cancels.

### Shopping list

- `src/model/shopping.ts`:
  - `shoppingRows(entries, catalog)`: one row per item and size option, with qty, unitPrice
    from `priceNumber`, subtotal, status (default idea), link, generic, custom. Real pieces
    come first.
  - `shoppingTotals(rows)`: totals over real pieces only (all, bought, still to buy, and how
    many have no price).
  - `listText(...)`: plain text for copying.
- `src/ui/ShoppingList.tsx`:
  - A dialog with a status select per real piece (`actions.setItemStatus`).
  - Stand-ins listed apart with no prices.
  - Totals, and a Copy list button with a fallback when the clipboard is refused.
  - Opened from a toolbar button.
  - Must fit a 390 px phone screen and both themes.

### Lamps at night, photo mode

- Night lamps:
  - Keep a fixed pool of non-shadow point lights (about 6) for lamp and pendant pieces near
    the view.
  - Placement exposes lamp positions (shade height from the spec).
  - Toggle the pool with the night preset as visuals.js does today; each change of visible
    light count recompiles shaders once.
- Photo mode:
  - Hide the panels (a body data attribute) and keep a small Save / Done overlay.
  - Render a frame at a higher pixel ratio with effects on, take `canvas.toBlob` in the same
    frame, and download it named after the plan and layout.

## Later stages

Stages 5 (calibrate from a measured length, move walls, door-swing and walkway checks) and 6
(shared saving: Vercel functions, Upstash Redis, Vercel Blob, a household passcode,
local-first sync) are described in the approved plan. Deploying to Vercel waits on a one-time
`npx vercel login` by the owner.
