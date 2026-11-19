/* The shopping list: every real piece in the layout with how many, its status, price and link,
   the totals, the stand-ins still to choose, and a plain-text copy. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { listText, money, shoppingRows, shoppingTotals, STATUS_LABEL } from '../model/shopping';
import type { ShoppingRow } from '../model/shopping';
import type { Status } from '../model/types';
import { actions, currentEntries, currentLayout, currentPlan, useApp } from '../store';

const STATUSES: Status[] = ['idea', 'shortlist', 'bought'];
const host = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

function Row({ r }: { r: ShoppingRow }) {
  return (
    <li className="sl-row" data-status={r.status}>
      <div className="sl-name">
        <span className="sl-title">{r.name}</span>
        <span className="sl-sub">
          {[r.brand, r.colors.join(', '), r.custom ? 'your piece' : ''].filter(Boolean).join(' · ')}
          {r.link && <> {(r.brand || r.colors.length || r.custom) ? '· ' : ''}<a href={r.link} target="_blank" rel="noopener noreferrer">{host(r.link)}</a></>}
        </span>
        {r.priceText && !/^\$[\d,]+(\.\d{2})?$/.test(r.priceText.trim()) && (
          <span className="sl-note" title="The price as written for this piece">{r.priceText}</span>
        )}
      </div>
      <span className="sl-qty" aria-label={`Quantity ${r.qty}`}>× {r.qty}</span>
      <select className="sl-status" aria-label={`Status of ${r.name}`} value={r.status} onChange={(e) => actions.setItemStatus(r.item, e.target.value as Status)}>
        {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </select>
      <span className="sl-each">{r.unitPrice == null ? <span className="sl-none">no price</span> : money(r.unitPrice)}</span>
      <span className="sl-sum">{r.subtotal == null ? '—' : money(r.subtotal)}</span>
    </li>
  );
}

function ListDialog() {
  const entries = useApp((s) => currentEntries(s));
  const items = useApp((s) => s.items);
  const plan = useApp((s) => currentPlan(s));
  const layoutName = useApp((s) => currentLayout(s)?.name || 'Main');
  const rows = useMemo(() => shoppingRows(entries, items), [entries, items]);
  const totals = useMemo(() => shoppingTotals(rows), [rows]);
  const real = rows.filter((r) => !r.generic && !r.missing);
  const stand = rows.filter((r) => r.generic || r.missing);
  const title = `${[plan.complex, plan.name].filter(Boolean).join(' ')} · ${layoutName}`;
  const [fallback, setFallback] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const close = () => actions.setShoppingOpen(false);

  // focus the dialog itself, so Escape works at once without ringing a button
  useEffect(() => dialog.current?.focus(), []);
  useEffect(() => {
    if (fallback) box.current?.select();
  }, [fallback]);

  const copy = async () => {
    const text = listText(rows, totals, title);
    try {
      if (!navigator.clipboard) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      setFallback(null);
      actions.toast('Copied the shopping list');
    } catch {
      // the browser refused (no permission, or not a secure page): show the text to copy by hand
      setFallback(text);
    }
  };

  return (
    <div className="pe-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <section
        className="pe panel sl"
        id="shopping-list"
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sl-title"
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
      >
        <div className="pe-head">
          <div>
            <h2 id="sl-title">Shopping list</h2>
            <span className="sl-for">{title}</span>
          </div>
          <button type="button" className="ic-close" aria-label="Close" onClick={close}>×</button>
        </div>

        <div className="sl-totals" id="sl-totals">
          <div><span className="sl-label">All pieces</span><strong id="sl-all">{money(totals.all)}</strong></div>
          <div><span className="sl-label">Bought</span><strong id="sl-bought">{money(totals.bought)}</strong></div>
          <div><span className="sl-label">Still to buy</span><strong id="sl-tobuy">{money(totals.toBuy)}</strong></div>
        </div>
        {totals.unpriced > 0 && (
          <p className="sl-hint">{totals.unpriced === 1 ? 'One piece has' : `${totals.unpriced} pieces have`} no price yet, so the totals leave {totals.unpriced === 1 ? 'it' : 'them'} out.</p>
        )}

        {real.length ? (
          <>
            <div className="sl-head" aria-hidden="true"><span>Piece</span><span>Qty</span><span>Status</span><span>Each</span><span>Subtotal</span></div>
            <ul className="sl-rows" id="sl-real">{real.map((r) => <Row key={r.key} r={r} />)}</ul>
          </>
        ) : (
          <p className="sl-hint">No real pieces in this layout yet. Pieces from the Ours tab, and your own, show up here with their prices.</p>
        )}

        {stand.length > 0 && (
          <div className="sl-stand" id="sl-stand">
            <h3>Stand-ins still to choose</h3>
            <p className="sl-hint">Typical sizes, not real products, so they have no price. Swap one for a real piece to add it to the list.</p>
            <ul>
              {stand.map((r) => <li key={r.key}>{r.name}{r.qty > 1 ? <span className="sl-qty"> × {r.qty}</span> : null}</li>)}
            </ul>
          </div>
        )}

        {fallback != null && (
          <div className="sl-fallback">
            <label className="pe-label" htmlFor="sl-text">The browser did not allow copying. Select the text and copy it:</label>
            <textarea id="sl-text" ref={box} readOnly rows={8} value={fallback} />
          </div>
        )}

        <div className="lay-actions">
          <button type="button" className="primary" id="sl-copy" onClick={() => void copy()}>Copy list</button>
          <button type="button" onClick={close}>Done</button>
        </div>
      </section>
    </div>
  );
}

export function ShoppingList() {
  const open = useApp((s) => s.shoppingOpen);
  return open ? <ListDialog /> : null;
}
