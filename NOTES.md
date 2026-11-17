# Apartment planner: project notes

3D walkthrough and furniture planner for Portofino Place Apartments (West Palm Beach, FL), plan B1: 2 bed / 2 bath, 1,109 sq ft.

## Files

- `index.html`: page markup and styles. Loads three.js 0.147 (classic scripts from jsDelivr, no build step).
- `floorplans/portofino-b1.js`: the floor plan as data, in feet (walls, openings, rooms, fixtures). Traced from the leasing image at about 12.8 px/ft, so allow about 6 in either way. A new apartment is a new file here.
- `furniture/catalog.js`: furniture items in inches (independent of any floor plan), plus the starting layout per plan.
- `js/materials.js`: procedural textures and shared materials.
- `js/builder.js`: turns a floor plan into 3D (walls, doors, windows, fixtures) and builds the outdoor scene.
- `js/furniture.js`: one model builder per furniture item (`models.<name>`), in inches.
- `js/placement.js`: select, drag, rotate, sizes, clearances, placing from the catalog. Layouts save to the browser's localStorage per plan.
- `js/catalog-ui.js`: the Furnish tray (thumbnails, tabs, search, drag and drop).
- `js/visuals.js`: sky, time-of-day presets, sunbeams, ambient occlusion, bloom, tone mapping.
- `js/app.js`: views (3D, floor plan, walk), collisions, doors, measure tool, minimap, main loop.

## Adding a furniture item

1. Research real dimensions; note in the item's `notes` what is published and what is estimated. Use `estimate:` when the overall size is not confirmed.
2. Add an entry to `furniture/catalog.js` and a model builder in `js/furniture.js`.
3. Optionally add it to `DEFAULT_LAYOUTS` with a new unique `id` so it appears for existing saved layouts.

## Current furniture

CB2 Drommen queen bed (primary bedroom), IKEA STOCKHOLM oval coffee table, wall TVs with 55/65/75 in sizes (living room 65, primary 55), curved boucle sofa and stacked swivel chair from an OfferUp listing (maker unknown, sizes estimated; ask seller for measurements), Secretlab MAGNUS Pro desk and TITAN Evo chair (guest bedroom).

## Open items

- Sofa and swivel chair dimensions are estimates until the seller measures them.
- Real room dimensions from the leasing office would improve the floor plan.
- The building's compass orientation is unknown; the sun is aimed through the windows for looks.
- Layouts are per browser. Shared layouts (so two people see the same arrangement and can upload photos) are not built yet.
- Possible next steps: 85 in TV option, more furniture, rounded edges on cabinets, shared catalog.
