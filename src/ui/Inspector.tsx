/* The card for the selected piece: true size, options, actions, and where the numbers come from. */
import { displayName, isMounted, sizeLabel, specFor } from '../model/catalog';
import { fmt, inches } from '../model/units';
import { actions, selectedEntry, useApp } from '../store';

const host = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

export function Inspector() {
  const entry = useApp((s) => selectedEntry(s));
  const items = useApp((s) => s.items);
  const overlap = useApp((s) => s.overlap);
  const placing = useApp((s) => !!s.placing);

  if (!entry) return <section id="item-card" className="panel" aria-label="Selected furniture" hidden />;

  const s = specFor(entry, items);
  const wall = isMounted(s);
  const elev = s.elev ?? 0;
  const details: [string, string | undefined][] = [['Material', s.material], ['Price', s.price], ['Designer', s.designer], ['Notes', s.notes]];
  const sizeNow = s.size != null ? sizeLabel(s, s.size) : '';
  const close = () => (placing ? actions.cancelPlacing() : actions.select(null));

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
              : `Screen center ${inches(elev)} off the floor`}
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
      {s.generic && <p className="ic-est">A stand-in at a typical size, not a specific product.</p>}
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
        <dl className="ic-details">
          {details.map(([k, v]) => v && (
            <div key={k} className="ic-row">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          {(s.sources || []).map((u, i) => (
            <div key={u} className="ic-row">
              <dt>{i ? '' : 'Sources'}</dt>
              <dd><a href={u} target="_blank" rel="noopener noreferrer">{host(u)}</a></dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
