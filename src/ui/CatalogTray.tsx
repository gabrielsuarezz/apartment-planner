/* The Furnish tray: browse the catalog by category, then drag a piece into the room or
   click it and click the floor. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { GROUPS, groupOf, priceOf, searchText, sizeTrust, STYLES } from '../model/catalog';
import type { CatalogItem } from '../model/types';
import { inchesRound } from '../model/units';
import { actions, currentEntries, useApp } from '../store';
import { useEngine } from './App';

function metaLine(s: CatalogItem): string {
  if (s.sizes) return Object.keys(s.sizes).map((k) => s.sizes![k].label || k + '"').join(' · ');
  const size = s.placement === 'wall' || s.mount === 'wall' ? `${inchesRound(s.w)} × ${inchesRound(s.h)}` : `${inchesRound(s.w)} × ${inchesRound(s.d)}`;
  return `${s.brand ? s.brand + ' · ' : ''}${size}`;
}

const BADGE = { published: '', estimated: 'Est. size', typical: 'Typical size', edited: 'Size edited' } as const;

export function CatalogTray() {
  const engine = useEngine();
  const open = useApp((s) => s.trayOpen);
  const mode = useApp((s) => s.mode);
  const items = useApp((s) => s.items);
  const group = useApp((s) => s.trayGroup);
  const thumbs = useApp((s) => s.thumbs);
  const entries = useApp((s) => currentEntries(s));
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const tray = useRef<HTMLElement>(null);

  const list = useMemo(() => Object.values(items), [items]);
  const present = useMemo(() => new Set<string>(list.map(groupOf)), [list]);
  // A style tab (Mid-century) shows its whole collection across every kind of piece.
  const styles = useMemo(() => STYLES.filter(([id]) => list.some((s) => s.style === id)), [list]);
  const tabs: [string, string][] = [['ours', 'Ours'], ...styles.map(([id, label]): [string, string] => ['style:' + id, label]), ...GROUPS.filter(([id]) => present.has(id)), ['all', 'All']];
  const active = tabs.some(([id]) => id === group) ? group : 'ours';
  const counts = useMemo(() => {
    const n: Record<string, number> = {};
    entries.forEach((e) => (n[e.item] = (n[e.item] || 0) + 1));
    return n;
  }, [entries]);
  const q = query.trim().toLowerCase();
  // A search looks through everything; otherwise the tab decides. Real pieces come before stand-ins.
  const visible = useMemo(() => {
    const style = active.startsWith('style:') ? active.slice(6) : null;
    const match = (s: CatalogItem) => (q ? searchText(s).includes(q)
      : active === 'all' || (style ? s.style === style : active === 'ours' ? !s.generic : groupOf(s) === active));
    const order = (s: CatalogItem) => GROUPS.findIndex(([id]) => id === groupOf(s));
    // a collection reads room by room: seating, then beds, tables, storage and so on
    return list.filter(match).sort((a, b) => Number(!!a.generic) - Number(!!b.generic) || (style ? order(a) - order(b) : 0));
  }, [list, q, active]);

  // Other panels move out of the tray's way using its height.
  useEffect(() => {
    const el = tray.current;
    if (!el) return;
    const sizeVar = () => document.body.style.setProperty('--tray-h', (el.hidden ? 0 : el.offsetHeight) + 'px');
    sizeVar();
    const watch = new ResizeObserver(sizeVar);
    watch.observe(el);
    return () => watch.disconnect();
  }, [open, mode]);

  // Pictures are rendered for what is on show, and again when a piece changes.
  useEffect(() => {
    if (engine && open) engine.requestThumbnails(visible.map((s) => s.id));
  }, [engine, open, visible]);

  function pick(id: string, pointerType: string): void {
    if (!engine) return;
    engine.beginPlacing(id, true);
    actions.toast(pointerType === 'key'
      ? 'Arrow keys move it, R rotates, Enter places, Esc cancels.'
      : pointerType === 'mouse' ? 'Click the floor to place it. R rotates, Esc cancels.' : 'Tap the floor to place it.');
  }

  function onTileDown(ev: React.PointerEvent, id: string): void {
    if (ev.button !== 0 || !engine) return;
    const st = { x: ev.clientX, y: ev.clientY, type: ev.pointerType, dragging: false };
    const move = (m: PointerEvent) => {
      if (!st.dragging) {
        if (st.type !== 'mouse' || Math.hypot(m.clientX - st.x, m.clientY - st.y) < 6) return;
        st.dragging = true;
        setDragging(true);
        engine.beginPlacing(id, false);
      }
      if (engine.isOverCanvas(m)) engine.movePlacingTo(m);
    };
    const up = (u: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (st.dragging) {
        setDragging(false);
        if (u.type !== 'pointercancel' && engine.isOverCanvas(u)) {
          engine.movePlacingTo(u);
          engine.commitPlacing();
        } else engine.cancelPlacing();
      } else if (u.type !== 'pointercancel' && Math.hypot(u.clientX - st.x, u.clientY - st.y) < 8) {
        pick(id, st.type);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  return (
    <section id="catalog" ref={tray} className={'panel' + (dragging ? ' dragging' : '')} aria-label="Furniture catalog" hidden={!open}>
      <div className="ct-head">
        <span className="ct-title">Furnish</span>
        <div className="ct-tabs" role="group" aria-label="Category">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={!q && active === id} onClick={() => { setQuery(''); actions.setTrayGroup(id); }}>{label}</button>
          ))}
        </div>
        <input
          type="search"
          id="catalog-search"
          placeholder="Search all furniture"
          aria-label="Search all furniture"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="ct-add" onClick={() => actions.openEditor(null)}>Add your own</button>
        <button type="button" className="ct-close" aria-label="Close catalog" onClick={() => actions.setTrayOpen(false)}>×</button>
      </div>
      <ul className="ct-items">
        {visible.map((s) => {
          const n = counts[s.id] || 0;
          const price = priceOf(s);
          const badge = BADGE[sizeTrust(s)];
          return (
            <li key={s.id}>
              <button
                type="button"
                className={'ct-item' + (thumbs[s.id] ? ' has-thumb' : '')}
                data-item={s.id}
                aria-label={`${s.name}${s.brand ? ', ' + s.brand : ''}. Drag into the room or press to place.`}
                onPointerDown={(e) => onTileDown(e, s.id)}
                onClick={(e) => { if (e.detail === 0) pick(s.id, 'key'); }}
              >
                <span className="ct-thumb">
                  {thumbs[s.id] && <img alt="" draggable={false} src={thumbs[s.id]} />}
                  {n > 0 && <span className="ct-count" title={`${n} in your home`}>{n}</span>}
                  {badge && <span className={'ct-badge' + (s.generic ? ' typical' : '')}>{badge}</span>}
                  {price && <span className="ct-price">{price}</span>}
                </span>
                <span className="ct-name">{s.name}</span>
                <span className="ct-meta">{metaLine(s)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 && (
        <p className="ct-empty">
          {q ? 'Nothing matches that search. Try a brand, like IKEA, or a word like sofa.' : 'Nothing here yet. Use “Add your own” to put a piece of yours in the catalog.'}
        </p>
      )}
      <div className="ct-foot">
        <span>Drag a piece into the room, or click it and then click the floor. <kbd>R</kbd> rotates, <kbd>Esc</kbd> cancels, <kbd>B</kbd> opens and closes this tray.</span>
        <button type="button" className="link-btn" id="reset-furniture" onClick={() => actions.resetLayout()}>Reset layout</button>
      </div>
    </section>
  );
}
