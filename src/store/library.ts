/* Saves the library (layouts for now; furniture, presets and plans later) on this device. */
import { get, set } from 'idb-keyval';
import type { Layout } from '../model/types';

const KEY = 'planner:library:v1';

export interface Library {
  layouts: Record<string, Layout>;
  seeded: Record<string, string[]>;
}

function isLayout(v: unknown): v is Layout {
  const l = v as Layout;
  return !!l && typeof l.id === 'string' && typeof l.planId === 'string' && Array.isArray(l.entries);
}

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
    return { layouts, seeded: raw.seeded && typeof raw.seeded === 'object' ? raw.seeded : {} };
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
