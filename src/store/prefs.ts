/* Per-device settings (view, lighting, doors, where the walker stands) and URL options. */

const PREFIX = 'planner:';
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

/** `?fresh=1` ignores everything saved on this device and saves nothing. Used by tests. */
export const fresh = params.get('fresh') === '1';

export const urlOption = (name: string): string | null => params.get(name);

export const prefs = {
  get<T>(key: string, fallback: T): T {
    if (fresh) return fallback;
    try {
      const v = localStorage.getItem(PREFIX + key);
      return v == null ? fallback : (JSON.parse(v) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    if (fresh) return;
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  }
};
