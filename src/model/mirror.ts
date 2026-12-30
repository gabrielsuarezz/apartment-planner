/* The same home built the other way round. Apartment buildings pair their units back to back,
   so a floor plan and the unit you tour are often mirror images of each other. */
import type { Entry, Facing, Plan, Pt, SeedEntry } from './types';

const flipSide = (s: Facing): Facing => (s === 'e' ? 'w' : s === 'w' ? 'e' : s);
const sides = (list?: Facing[]) => list?.map(flipSide);

/** The mirror line's coordinate sum: a point at x lands at `mirrorSum(plan) - x`. */
export function mirrorSum(plan: Pick<Plan, 'outline'>): number {
  const xs = plan.outline.map((p) => p[0]);
  return Math.min(...xs) + Math.max(...xs);
}

/** The plan flipped east to west, with `over` replacing its id, name and anything else. */
export function mirrorPlan(plan: Plan, over: Partial<Plan> & Pick<Plan, 'id' | 'name'>): Plan {
  const sum = mirrorSum(plan);
  const fx = (x: number) => Math.round((sum - x) * 1000) / 1000;
  const pt = (p: Pt): Pt => [fx(p[0]), p[1]];
  const box = (r: [number, number, number, number]): [number, number, number, number] => [fx(r[2]), r[1], fx(r[0]), r[3]];
  const site = plan.site;
  return {
    ...plan,
    outline: plan.outline.map(pt),
    walls: plan.walls.map((w) => {
      const alongX = Math.abs(w.b[0] - w.a[0]) >= Math.abs(w.b[1] - w.a[1]);
      return {
        ...w,
        a: pt(w.a),
        b: pt(w.b),
        openings: w.openings?.map((o) => ({
          ...o,
          // left of the wall's direction becomes right of it
          swing: o.swing ? ((-o.swing) as 1 | -1) : o.swing,
          range: o.range && alongX ? [fx(o.range[1]), fx(o.range[0])] as [number, number] : o.range
        }))
      };
    }),
    floors: plan.floors.map((f) => ({ ...f, poly: f.poly.map(pt) })),
    rooms: plan.rooms.map((r) => ({ ...r, rect: box(r.rect), poly: r.poly?.map(pt) })),
    fixtures: plan.fixtures.map((f) => ({
      ...f,
      // x is a piece's west edge, or its center or back for the ones without a width
      x: fx(f.x + (f.w || 0)),
      facing: f.facing && flipSide(f.facing),
      wall: f.wall && (flipSide(f.wall) as 'e' | 'w'),
      open: f.open && flipSide(f.open),
      faucet: f.faucet && flipSide(f.faucet),
      rod: f.rod && flipSide(f.rod),
      rods: sides(f.rods),
      splash: sides(f.splash),
      sink: f.sink && pt(f.sink),
      dishwasher: f.dishwasher && (f.facing === 'n' || f.facing === 's') ? [fx(f.dishwasher[1]), fx(f.dishwasher[0])] as [number, number] : f.dishwasher,
      front: f.front && (f.facing === 'n' || f.facing === 's') ? [fx(f.front[1]), fx(f.front[0])] as [number, number] : f.front
    })),
    drops: plan.drops?.map((d) => ({ ...d, poly: d.poly.map(pt) })),
    moldings: plan.moldings?.map((m) => ({ ...m, path: m.path.map(pt) })),
    railings: plan.railings?.map((r) => ({ ...r, a: pt(r.a), b: pt(r.b) })),
    spawn: { ...plan.spawn, x: fx(plan.spawn.x), facing: flipSide(plan.spawn.facing) },
    site: site && {
      ...site,
      ground: site.ground && pt(site.ground),
      walkway: site.walkway && flipSide(site.walkway),
      palms: site.palms?.map(([x, y, h, l]) => [fx(x), y, h, l]),
      hedges: site.hedges?.map(box),
      trees: site.trees?.map(([x, y, s]) => [fx(x), y, s]),
      buildings: site.buildings?.map(([x, y, w, d, h, rot]) => [fx(x), y, w, d, h, -rot])
    },
    sunAz: plan.sunAz && (Object.fromEntries(Object.entries(plan.sunAz).map(([k, az]) => [k, (360 - az) % 360])) as Plan['sunAz']),
    ...over
  };
}

/** Placed pieces moved to the mirrored plan: they swap sides and turn the other way. */
export function mirrorEntries<E extends Pick<Entry, 'x' | 'rot'>>(plan: Pick<Plan, 'outline'>, entries: E[]): E[] {
  const sum = mirrorSum(plan);
  return entries.map((e) => ({ ...e, x: Math.round((sum - e.x) * 1000) / 1000, rot: e.rot === 180 || !e.rot ? e.rot : -e.rot }));
}

/** A starting layout moved to the mirrored plan, with ids of its own. */
export function mirrorLayout(plan: Plan, seeds: SeedEntry[], id: (id: string) => string): SeedEntry[] {
  return mirrorEntries(plan, seeds).map((s) => ({ ...s, id: id(s.id) }));
}
