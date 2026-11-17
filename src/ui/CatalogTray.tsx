/* The Furnish tray: browse the catalog by category, then drag a piece into the room or
   click it and click the floor. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { GROUPS, groupOf, priceOf } from '../model/catalog';
import type { CatalogItem } from '../model/types';
import { inchesRound } from '../model/units';
import { actions, currentEntries, useApp } from '../store';
import { useEngine } from './App';

function metaLine(s: CatalogItem): string {
  if (s.sizes) return Object.keys(s.sizes).map((k) => s.sizes![k].label || k + '"').join(' · ');
  return `${s.brand ? s.brand + ' · ' : ''}${inchesRound(s.w)} × ${inchesRound(s.d)}`;
}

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
  const tabs = GROUPS.filter(([id]) => id === 'all' || present.has(id));
  const active = group === 'all' || present.has(group) ? group : 'all';
  const counts = useMemo(() => {
    const n: Record<string, number> = {};
    entries.forEach((e) => (n[e.item] = (n[e.item] || 0) + 1));
    return n;
  }, [entries]);
  const q = query.trim().toLowerCase();
  const visible = list.filter((s) => {
    const hay = [s.name, s.brand, s.category, s.material].join(' ').toLowerCase();
    return (active === 'all' || groupOf(s) === active) && (!q || hay.includes(q));
  });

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
            <button key={id} type="button" aria-pressed={active === id} onClick={() => actions.setTrayGroup(id)}>{label}</button>
          ))}
        </div>
        <input
          type="search"
          id="catalog-search"
          placeholder="Search furniture"
          aria-label="Search furniture"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="ct-close" aria-label="Close catalog" onClick={() => actions.setTrayOpen(false)}>×</button>
      </div>
      <ul className="ct-items">
        {visible.map((s) => {
          const n = counts[s.id] || 0;
          const price = priceOf(s);
          return (
            <li key={s.id}>
              <button
                type="button"
                className={'ct-item' + (thumbs[s.id] ? ' has-thumb' : '')}
                aria-label={`${s.name}${s.brand ? ', ' + s.brand : ''}. Drag into the room or press to place.`}
                onPointerDown={(e) => onTileDown(e, s.id)}
                onClick={(e) => { if (e.detail === 0) pick(s.id, 'key'); }}
              >
                <span className="ct-thumb">
                  {thumbs[s.id] && <img alt="" draggable={false} src={thumbs[s.id]} />}
                  {n > 0 && <span className="ct-count" title={`${n} in your home`}>{n}</span>}
                  {s.estimate && <span className="ct-badge">Est. size</span>}
                  {s.generic && <span className="ct-badge">Typical size</span>}
                  {price && <span className="ct-price">{price}</span>}
                </span>
                <span className="ct-name">{s.name}</span>
                <span className="ct-meta">{metaLine(s)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 && <p className="ct-empty">Nothing matches that search. Try a brand, like IKEA, or a word like sofa.</p>}
      <div className="ct-foot">
        <span>Drag a piece into the room, or click it and then click the floor. <kbd>R</kbd> rotates, <kbd>Esc</kbd> cancels, <kbd>B</kbd> opens and closes this tray.</span>
        <button type="button" className="link-btn" id="reset-furniture" onClick={() => actions.resetLayout()}>Reset layout</button>
      </div>
    </section>
  );
}
