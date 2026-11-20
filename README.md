# Home Planner

A 3D planner for furnishing a home at true scale: walk through a floor plan, place real
furniture, try colors and styles, and compare layouts before buying anything.

**Live:** https://apartment-planner-plum.vercel.app/

- Floor plans with true room sizes; orbit, top-down plan and walk-through views.
- A furniture library of real pieces plus generic stand-ins, including a mid-century modern
  collection. Every piece can be resized, swapped in place and recolored part by part.
- Room presets that carry between plans, a shopping list with totals, lamps that light at
  night, and photo mode.

## Running it locally

```
npm install
npm run dev          # http://127.0.0.1:5173
npm test             # logic tests
npm run test:e2e     # browser tests
npm run build        # production bundle in dist/
```

Pushes to `main` deploy to Vercel automatically. Layouts are saved in the browser on each
device for now. Project notes and the roadmap are in `NOTES.md`; developer notes are in
`docs/DEVELOPING.md`.
