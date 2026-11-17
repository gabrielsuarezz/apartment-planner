/* The card for the selected piece: true size, color and size options, actions, and where the
   numbers come from. */
import { useEffect, useState } from 'react';
import { displayName, isMounted, sizeLabel, sizeTrust, specFor, TRUST_LABEL } from '../model/catalog';
import type { CatalogItem, Status } from '../model/types';
import { fmt, inches } from '../model/units';
import { actions, selectedEntry, useApp } from '../store';

const host = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

const STATUSES: [Status, string][] = [['idea', 'Idea'], ['shortlist', 'Shortlisted'], ['bought', 'Bought']];

/** Corrects an item's overall size. The change applies to every placed copy of it. */
function SizeEditor({ item, onDone }: { item: CatalogItem; onDone: () => void }) {
  const [v, setV] = useState({ w: String(item.w), d: String(item.d), h: String(item.h) });
  const nums = { w: Number(v.w), d: Number(v.d), h: Number(v.h) };
  const valid = Object.values(nums).every((n) => Number.isFinite(n) && n > 0 && n <= 600);
  const save = () => {
    if (!valid) return;
    actions.setItemSize(item.id, nums);
    onDone();
  };
  return (
    // noValidate: the browser's step check would refuse whole numbers; the Save button checks instead.
    <form className="ic-resize" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      {(['w', 'd', 'h'] as const).map((k) => (
        <label key={k}>
          <span>{k === 'w' ? 'W' : k === 'd' ? 'D' : 'H'}</span>
          <input
            id={`size-${k}`}
            type="number"
            inputMode="decimal"
            step="any"
            value={v[k]}
            aria-label={k === 'w' ? 'Width in inches' : k === 'd' ? 'Depth in inches' : 'Height in inches'}
            onChange={(e) => setV({ ...v, [k]: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone(); } }}
          />
        </label>
      ))}
      <button type="submit" className="primary" disabled={!valid}>Save size</button>
      <button type="button" onClick={onDone}>Cancel</button>
    </form>
  );
}

export function Inspector() {
  const entry = useApp((s) => selectedEntry(s));
  const items = useApp((s) => s.items);
  const overlap = useApp((s) => s.overlap);
  const placing = useApp((s) => !!s.placing);
  const [sizing, setSizing] = useState(false);
  const itemId = entry?.item;

  useEffect(() => {
    setSizing(false);
  }, [itemId]);

  if (!entry) return <section id="item-card" className="panel" aria-label="Selected furniture" hidden />;

  const s = specFor(entry, items);
  const item = items[entry.item];
  const wall = isMounted(s);
  const elev = s.elev ?? 0;
  const trust = sizeTrust(s);
  const details: [string, string | undefined][] = [['Material', s.material], ['Price', s.price], ['Designer', s.designer], ['Notes', s.notes]];
  const sizeNow = s.size != null ? sizeLabel(s, s.size) : '';
  const variant = s.variants?.find((x) => x.id === s.variant);
  const close = () => (placing ? actions.cancelPlacing() : actions.select(null));
  const canResize = !!item && !s.sizes;

  return (
    <section id="item-card" className="panel" aria-label="Selected furniture">
      <div className="ic-head">
        <div>
          <div className="ic-brand">{[s.brand, s.category].filter(Boolean).join(' · ')}</div>
          <h2 className="ic-name">{displayName(s)}</h2>
        </div>
        <button type="button" className="ic-close" aria-label="Deselect" onClick={close}>×</button>
      </div>

      {wall ? (
        <>
          <div className="ic-dims">{inches(s.w)} W × {inches(s.h)} H × {inches(s.d)} deep</div>
          <div className="ic-ft">{fmt(s.w / 12)} wide on the wall. Bottom edge {inches(elev - s.h / 2)} and top edge {inches(elev + s.h / 2)} off the floor.</div>
        </>
      ) : (
        <>
          <div className="ic-dims">{inches(s.w)} W × {inches(s.d)} D × {inches(s.h)} H</div>
          <div className="ic-ft">{fmt(s.w / 12)} × {fmt(s.d / 12)} footprint, {Math.round(((s.w * s.d) / 144) * 10) / 10} sq ft</div>
        </>
      )}

      <div className="ic-trustrow">
        <span className={`ic-trust ${trust}`}>{TRUST_LABEL[trust]}</span>
        {canResize && !sizing && <button type="button" className="link-btn" onClick={() => setSizing(true)}>Change size</button>}
        {canResize && s.original && !sizing && (
          <button type="button" className="link-btn" onClick={() => actions.resetItemSize(s.id)}>
            Restore {inches(s.original.w)} × {inches(s.original.d)} × {inches(s.original.h)}
          </button>
        )}
      </div>
      {sizing && item && <SizeEditor key={item.id} item={item} onDone={() => setSizing(false)} />}

      {s.variants && s.variants.length > 1 && (
        <div className="ic-swatches" role="group" aria-label="Color">
          <span className="ic-label">Color</span>
          {s.variants.map((x) => (
            <button
              key={x.id}
              type="button"
              className="swatch"
              style={{ background: x.swatch }}
              aria-label={x.name}
              title={x.name}
              aria-pressed={x.id === s.variant}
              onClick={() => actions.setVariant(entry.uid, x.id)}
            />
          ))}
          {variant && <span className="ic-swatch-name">{variant.name}</span>}
        </div>
      )}

      {s.sizes && (
        <div className="ic-size" role="group" aria-label="Size">
          <span className="ic-label">Size</span>
          {Object.keys(s.sizes).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={String(k) === String(s.size)}
              onClick={() => actions.setSize(entry.uid, isNaN(+k) ? k : +k)}
            >{sizeLabel(s, k)}</button>
          ))}
          {!placing && s.size != null && (
            <button type="button" className="link-btn" onClick={() => actions.setSizeAll(entry.item, s.size!, sizeNow)}>
              Make every {s.category} {sizeNow}
            </button>
          )}
        </div>
      )}

      {(wall || s.heightRange) && (
        <div className="ic-mount">
          <span className="ic-elev">
            {s.heightRange
              ? `Desk height ${inches(elev)} (adjusts ${inches(s.heightRange[0])}–${inches(s.heightRange[1])})`
              : `${s.category === 'TV' ? 'Screen center' : 'Center'} ${inches(elev)} off the floor`}
          </span>
          <span className="ic-steps">
            <button type="button" aria-label="Lower 2 inches" onClick={() => actions.setElev(-2)}>Lower</button>
            <button type="button" aria-label="Raise 2 inches" onClick={() => actions.setElev(2)}>Raise</button>
          </span>
        </div>
      )}

      {s.sizes && s.category === 'TV' && typeof s.size === 'number' && (
        <p className="ic-view">Comfortable 4K viewing distance: about {fmt(s.size / 12)} to {fmt((s.size * 1.5) / 12)} from the screen.</p>
      )}
      {s.estimate && <p className="ic-est">{s.estimate}</p>}
      {overlap && <p className="ic-warn">This overlaps a wall, fixture or another piece.</p>}

      <div className="ic-actions">
        <button type="button" className="primary" onClick={() => actions.rotateSelected(90)}>Rotate 90°</button>
        {!placing && <button type="button" onClick={() => actions.duplicateSelected()}>Duplicate</button>}
        <button type="button" onClick={() => actions.removeSelected()}>{placing ? 'Cancel' : 'Remove'}</button>
      </div>
      <p className="ic-keys"><kbd>R</kbd> rotate · <kbd>Shift</kbd>+<kbd>R</kbd> 15° · arrows nudge 1 in · <kbd>Del</kbd> remove</p>

      <details className="ic-more">
        <summary>Details and sources</summary>
        {!s.generic && item && (
          <label className="ic-status">
            <span className="ic-label">Shopping status</span>
            <select id="item-status" value={s.status || 'idea'} onChange={(e) => actions.setItemStatus(s.id, e.target.value as Status)}>
              {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
        )}
        <dl className="ic-details">
          {details.map(([k, v]) => v && (
            <div key={k} className="ic-row">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          {s.link && (
            <div className="ic-row">
              <dt>Link</dt>
              <dd><a href={s.link} target="_blank" rel="noopener noreferrer">{host(s.link)}</a></dd>
            </div>
          )}
          {(s.sources || []).map((u, i) => (
            <div key={u} className="ic-row">
              <dt>{i ? '' : 'Sources'}</dt>
              <dd><a href={u} target="_blank" rel="noopener noreferrer">{host(u)}</a></dd>
            </div>
          ))}
        </dl>
        {s.custom && <button type="button" className="link-btn" onClick={() => actions.openEditor(s.id)}>Edit this piece</button>}
      </details>
    </section>
  );
}
