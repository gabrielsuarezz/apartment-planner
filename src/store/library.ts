/* Saves the library on this device: layouts, your own pieces, and your edits to any piece. */
import { get, set } from 'idb-keyval';
import type { CatalogItem, ItemOverride, Layout } from '../model/types';

const KEY = 'planner:library:v1';

export interface Library {
  layouts: Record<string, Layout>;
  seeded: Record<string, string[]>;
  ownItems: CatalogItem[];
  overrides: Record<string, ItemOverride>;
}

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function isLayout(v: unknown): v is Layout {
  const l = v as Layout;
  return !!l && typeof l.id === 'string' && typeof l.planId === 'string' && Array.isArray(l.entries);
}

function isItem(v: unknown): v is CatalogItem {
  const i = v as CatalogItem;
  return !!i && typeof i.id === 'string' && typeof i.name === 'string' && typeof i.category === 'string' && positive(i.w) && positive(i.d) && positive(i.h);
}

/** Reads what was saved, dropping anything malformed instead of failing. */
export async function loadLibrary(): Promise<Library | null> {
  try {
    const raw = (await get(KEY)) as Partial<Library> | undefined;
    if (!raw || typeof raw !== 'object') return null;
    const layouts: Record<string, Layout> = {};
    for (const [id, l] of Object.entries(raw.layouts || {})) {
      if (!isLayout(l)) continue;
      layouts[id] = {
        ...l,
        name: typeof l.name === 'string' && l.name ? l.name : 'Main',
        updatedAt: typeof l.updatedAt === 'number' ? l.updatedAt : 0,
        entries: l.entries.filter((e) => e && typeof e.uid === 'string' && typeof e.item === 'string' && Number.isFinite(e.x) && Number.isFinite(e.y))
      };
    }
    const overrides: Record<string, ItemOverride> = {};
    for (const [id, o] of Object.entries(raw.overrides || {})) {
      if (o && typeof o === 'object') overrides[id] = o;
    }
    return {
      layouts,
      seeded: raw.seeded && typeof raw.seeded === 'object' ? raw.seeded : {},
      ownItems: Array.isArray(raw.ownItems) ? raw.ownItems.filter(isItem) : [],
      overrides
    };
  } catch {
    return null;
  }
}

export async function saveLibrary(lib: Library): Promise<void> {
  try {
    await set(KEY, lib);
  } catch {
    /* storage unavailable: the session still works, it just will not be remembered */
  }
}
