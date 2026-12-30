/* The card for the selected piece: true size, color and size options, actions, and where the
   numbers come from. */
import { useEffect, useState } from 'react';
import { sound } from '../engine/sound';
import { displayName, isMounted, placementOf, sizeLabel, sizeTrust, specFor, swapOptions, TRUST_LABEL } from '../model/catalog';
import { planSurfaces, supportOf, surfaces } from '../model/layout';
import { ceilingAt } from '../model/plan';
import type { CatalogItem, Entry, Status } from '../model/types';
import { fmt, inches } from '../model/units';
import { actions, currentEntries, currentPlan, selectedEntries, selectedEntry, useApp } from '../store';
import type { AppState } from '../store';
import { ColorPicker } from './ColorPicker';
import { TriedPresetCard } from './Presets';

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

/** Where a tabletop piece is sitting: on a named piece of furniture, a built-in counter, or the floor. */
function restingOn(entry: Entry, s: AppState): string {
  const entries = currentEntries(s);
  const under = supportOf(entry, s.items, surfaces(entries, s.items, planSurfaces(currentPlan(s))));
  if (!under) return 'the floor';
  if (!under.host) return 'the counter';
  const host = entries.find((e) => e.uid === under.host);
  return host ? `the ${specFor(host, s.items).name.toLowerCase()}` : 'a table';
}

export function Inspector() {
  const entry = useApp((s) => selectedEntry(s));
  const items = useApp((s) => s.items);
  const overlap = useApp((s) => s.overlap);
  const placing = useApp((s) => !!s.placing);
  const ceiling = useApp((s) => {
    const e = selectedEntry(s), plan = currentPlan(s);
    return e ? ceilingAt(plan, e.x, e.y) : plan.ceiling;
  });
  // what a tabletop piece rests on; recomputed only when that text changes
  const onTop = useApp((s) => {
    const e = selectedEntry(s);
    return e && placementOf(specFor(e, s.items)) === 'surface' ? restingOn(e, s) : '';
  });
  // several picked pieces: how many, and what they are ("Dining chair × 4, Dining table")
  const many = useApp((s) => (s.placing ? 0 : s.selection.length));
  const manyNames = useApp((s) => {
    if (s.placing || s.selection.length < 2) return '';
    const counts = new Map<string, number>();
    for (const e of selectedEntries(s)) {
      const name = specFor(e, s.items).name;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [...counts].map(([name, n]) => (n > 1 ? `${name} × ${n}` : name)).join(', ');
  });
  const trying = useApp((s) => !!s.group);
  const [sizing, setSizing] = useState(false);
  const itemId = entry?.item;

  useEffect(() => {
    setSizing(false);
  }, [itemId]);

  if (trying) return <TriedPresetCard />;
  if (!entry) return <section id="item-card" className="panel" aria-label="Selected furniture" hidden />;

  if (many > 1) {
    return (
      <section id="item-card" className="panel" aria-label="Picked furniture">
        <div className="ic-head">
          <div>
            <div className="ic-brand">Picked together</div>
            <h2 className="ic-name">{many} pieces</h2>
          </div>
          <button type="button" className="ic-close" aria-label="Let go of all" onClick={() => actions.select(null)}>×</button>
        </div>
        <p className="ic-ft ic-group-names">{manyNames}</p>
        <div className="ic-actions">
          <button type="button" className="primary" onClick={() => { actions.rotateSelected(90); sound.play('rotate'); }}>Rotate 90°</button>
          <button type="button" id="duplicate-btn" title="Ctrl+D" onClick={() => { actions.duplicateSelected(); sound.play('place'); }}>Duplicate</button>
          <button type="button" onClick={() => { actions.removeSelected(); sound.play('remove'); }}>Remove</button>
          <button type="button" id="save-preset-btn" title="Save these pieces to set up again in any room of any plan" onClick={() => actions.openPresetSave(null)}>Save as preset</button>
        </div>
        <p className="ic-keys">
          Drag any of them to move all · <kbd>R</kbd> turns them together · <kbd>Shift</kbd>+click adds or takes out · <kbd>Esc</kbd> lets go
        </p>
      </section>
    );
  }

  const s = specFor(entry, items);
  const item = items[entry.item];
  const wall = isMounted(s);
  const hanging = placementOf(s) === 'ceiling';
  const elev = s.elev ?? 0;
  const swaps = swapOptions(s, items);
  const swapAt = swaps.findIndex((x) => x.id === entry.item);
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
          <div className="ic-ft">
            {fmt(s.w / 12)} × {fmt(s.d / 12)} footprint, {Math.round(((s.w * s.d) / 144) * 10) / 10} sq ft
            {onTop && <>. Sits on {onTop}.</>}
          </div>
        </>
      )}

      {swaps.length > 1 && (
        // the select keeps its own arrow keys: Up and Down flip through the options
        <div className="ic-swap" role="group" aria-label="Swap for another piece" data-own-keys="">
          <span className="ic-label">Swap</span>
          <button type="button" aria-label="Previous option" title="Previous ([)" onClick={() => { actions.cycleSwap(-1); sound.play('swap'); }}>‹</button>
          <select id="swap-select" value={entry.item} aria-label="Swap for" onChange={(e) => { actions.swapSelected(e.target.value); sound.play('swap'); }}>
            {swaps.map((x) => <option key={x.id} value={x.id}>{x.name}{x.generic ? ' · stand-in' : ''}</option>)}
          </select>
          <button type="button" aria-label="Next option" title="Next (])" onClick={() => { actions.cycleSwap(1); sound.play('swap'); }}>›</button>
          <span className="ic-swap-count">{swapAt + 1} of {swaps.length}</span>
        </div>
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

      {s.variants && s.variants.length > 1 && s.variantLabel && (
        <div className="ic-size" role="group" aria-label={s.variantLabel}>
          <span className="ic-label">{s.variantLabel}</span>
          {s.variants.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === s.variant}
              onClick={() => { actions.setVariant(entry.uid, x.id); sound.play('click'); }}
            >{x.name}</button>
          ))}
        </div>
      )}
      {s.variants && s.variants.length > 1 && !s.variantLabel && (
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
              onClick={() => { actions.setVariant(entry.uid, x.id); sound.play('click'); }}
            />
          ))}
          {variant && <span className="ic-swatch-name">{variant.name}</span>}
        </div>
      )}

      <ColorPicker entry={entry} spec={s} />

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

      {(wall || hanging || s.heightRange) && (
        <div className="ic-mount">
          <span className="ic-elev">
            {s.heightRange
              ? `Desk height ${inches(elev)} (adjusts ${inches(s.heightRange[0])}–${inches(s.heightRange[1])})`
              : hanging
                ? `Bottom ${inches(elev)} off the floor, ${inches(Math.max(0, ceiling * 12 - elev - s.h))} below the ceiling`
                : `${s.category === 'TV' ? 'Screen center' : 'Center'} ${inches(elev)} off the floor`}
          </span>
          <span className="ic-steps">
            <button type="button" aria-label="Lower 2 inches" onClick={() => { actions.setElev(-2); sound.play('click'); }}>Lower</button>
            <button type="button" aria-label="Raise 2 inches" onClick={() => { actions.setElev(2); sound.play('click'); }}>Raise</button>
          </span>
        </div>
      )}

      {s.sizes && s.category === 'TV' && typeof s.size === 'number' && (
        <p className="ic-view">Comfortable 4K viewing distance: about {fmt(s.size / 12)} to {fmt((s.size * 1.5) / 12)} from the screen.</p>
      )}
      {s.estimate && <p className="ic-est">{s.estimate}</p>}
      {overlap && <p className="ic-warn">This overlaps a wall, fixture or another piece.</p>}

      <div className="ic-actions">
        <button type="button" className="primary" onClick={() => { actions.rotateSelected(90); sound.play('rotate'); }}>Rotate 90°</button>
        {!placing && <button type="button" id="duplicate-btn" title="Ctrl+D" onClick={() => { actions.duplicateSelected(); sound.play('place'); }}>Duplicate</button>}
        {!placing && <button type="button" id="another-btn" title="Pick up another one to put down (E)" onClick={() => { actions.placeAnother(); sound.play('pick'); }}>Place another</button>}
        <button type="button" onClick={() => { actions.removeSelected(); sound.play(placing ? 'click' : 'remove'); }}>{placing ? 'Cancel' : 'Remove'}</button>
      </div>
      <p className="ic-keys">
        <kbd>R</kbd> rotate · arrows nudge · {swaps.length > 1 && <><kbd>[</kbd> <kbd>]</kbd> swap · </>}<kbd>E</kbd> another · <kbd>Ctrl</kbd>+<kbd>D</kbd> copy · <kbd>Del</kbd> remove
      </p>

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
