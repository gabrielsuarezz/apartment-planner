/* The dialog for adding a piece of your own to the catalog, or editing one you added. */
import { useEffect, useRef, useState } from 'react';
import { draftFor, draftFromItem, draftProblem, itemFromDraft, PIECE_TYPES, pieceType } from '../model/presets';
import type { FinishSlot, PieceDraft } from '../model/presets';
import { actions, getState, useApp } from '../store';
import { useEngine } from './App';

const WOOD_TONES: [string, string][] = [
  ['oak', 'Oak'], ['walnut', 'Walnut'], ['ash', 'Ash'], ['maple', 'Maple'], ['pine', 'Pine'], ['teak', 'Teak'],
  ['cherry', 'Cherry'], ['rosewood', 'Rosewood'], ['espresso', 'Espresso'], ['white', 'White'], ['black', 'Black'], ['gray', 'Gray']
];
const METALS: [string, string][] = [['black', 'Black'], ['brass', 'Brass'], ['gold', 'Gold'], ['bronze', 'Bronze'], ['chrome', 'Chrome'], ['steel', 'Steel'], ['white', 'White']];
const WEAVES: [string, string][] = [['linen', 'Woven'], ['boucle', 'Bouclé'], ['velvet', 'Velvet'], ['knit', 'Knit'], ['leather', 'Leather']];
const isHex = (v: string | undefined): v is string => /^#[0-9a-f]{6}$/i.test(v || '');

/** One finish: a color, a wood tone, a metal or a fabric with its weave. */
function FinishField({ slot, value, onChange }: { slot: FinishSlot; value: string; onChange: (v: string) => void }) {
  const [kind, a, b] = value.split(':');
  const id = `finish-${slot.part}`;
  if (slot.kind === 'wood') {
    const custom = isHex(a);
    return (
      <div className="pe-finish">
        <label htmlFor={id}>{slot.label}</label>
        <select id={id} value={custom ? 'custom' : a} onChange={(e) => onChange(e.target.value === 'custom' ? 'wood:#8a5a3c' : `wood:${e.target.value}`)}>
          {WOOD_TONES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          <option value="custom">Another color…</option>
        </select>
        {custom && <input type="color" aria-label={`${slot.label} color`} value={a} onChange={(e) => onChange(`wood:${e.target.value}`)} />}
      </div>
    );
  }
  if (slot.kind === 'metal') {
    return (
      <div className="pe-finish">
        <label htmlFor={id}>{slot.label}</label>
        <select id={id} value={a} onChange={(e) => onChange(`metal:${e.target.value}`)}>
          {METALS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </div>
    );
  }
  if (slot.kind === 'fabric') {
    const weave = kind === 'leather' ? 'leather' : b || 'linen';
    const color = isHex(a) ? a : '#d8d0c0';
    const write = (c: string, w: string) => onChange(w === 'leather' ? `leather:${c}` : `fabric:${c}:${w}`);
    return (
      <div className="pe-finish">
        <label htmlFor={id}>{slot.label}</label>
        <input id={id} type="color" value={color} onChange={(e) => write(e.target.value, weave)} />
        <select aria-label={`${slot.label} material`} value={weave} onChange={(e) => write(color, e.target.value)}>
          {WEAVES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </div>
    );
  }
  // paint and ceramic: a plain color, keeping whatever kind of finish the slot started with
  const color = isHex(a) ? a : '#b9b2a6';
  return (
    <div className="pe-finish">
      <label htmlFor={id}>{slot.label}</label>
      <input id={id} type="color" value={color} onChange={(e) => onChange(`${kind}:${e.target.value}`)} />
    </div>
  );
}

function Editor({ id }: { id: string | null }) {
  const engine = useEngine();
  const existing = id ? getState().ownItems.find((x) => x.id === id) : undefined;
  const [draft, setDraft] = useState<PieceDraft>(() => (existing ? draftFromItem(existing) : draftFor(PIECE_TYPES[0])));
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const type = pieceType(draft.type);
  const placed = id ? Object.values(getState().layouts).reduce((n, l) => n + l.entries.filter((e) => e.item === id).length, 0) : 0;

  useEffect(() => {
    nameInput.current?.focus();
  }, []);

  const patch = (p: Partial<PieceDraft>) => { setDraft((d) => ({ ...d, ...p })); setError(null); };
  const number = (v: string) => (v.trim() === '' ? NaN : Number(v));

  // Choosing a different kind of piece starts from that kind's typical size and finishes.
  const changeType = (typeId: string) => {
    const t = pieceType(typeId);
    const fresh = draftFor(t);
    setDraft((d) => ({ ...d, type: t.id, w: fresh.w, d: fresh.d, h: fresh.h, finish: fresh.finish }));
    setError(null);
  };

  const save = () => {
    const problem = draftProblem(draft);
    if (problem) { setError(problem); return; }
    const savedId = actions.saveOwnItem(itemFromDraft(draft));
    actions.closeEditor();
    if (!id) {
      actions.setTrayGroup('ours');
      if (getState().mode !== 'walk') engine?.beginPlacing(savedId, true);
    }
  };

  return (
    <div className="pe-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) actions.closeEditor(); }}>
      <form
        className="pe panel"
        role="dialog"
        aria-modal="true"
        aria-label={id ? 'Edit your piece' : 'Add your own piece'}
        noValidate
        onSubmit={(e) => { e.preventDefault(); save(); }}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); actions.closeEditor(); } }}
      >
        <div className="pe-head">
          <h2>{id ? 'Edit your piece' : 'Add your own piece'}</h2>
          <button type="button" className="ic-close" aria-label="Close" onClick={() => actions.closeEditor()}>×</button>
        </div>

        <div className="pe-grid">
          <label htmlFor="pe-type">What is it?</label>
          <select id="pe-type" value={draft.type} disabled={!!id} onChange={(e) => changeType(e.target.value)}>
            {PIECE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>

          <label htmlFor="pe-name">Name</label>
          <input id="pe-name" ref={nameInput} value={draft.name} maxLength={80} placeholder="West Elm Harmony sofa" onChange={(e) => patch({ name: e.target.value })} />

          <label htmlFor="pe-brand">Brand or store</label>
          <input id="pe-brand" value={draft.brand} maxLength={60} placeholder="Optional" onChange={(e) => patch({ brand: e.target.value })} />

          <span className="pe-label" id="pe-size-label">Size in inches</span>
          <div className="pe-size" role="group" aria-labelledby="pe-size-label">
            {(['w', 'd', 'h'] as const).map((k) => (
              <label key={k}>
                <span>{k === 'w' ? 'Width' : k === 'd' ? (type.placement === 'wall' ? 'Depth off wall' : 'Depth') : 'Height'}</span>
                <input
                  id={`pe-${k}`}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={Number.isFinite(draft[k]) ? draft[k] : ''}
                  onChange={(e) => patch({ [k]: number(e.target.value) })}
                />
              </label>
            ))}
          </div>

          <span className="pe-label">Is that size confirmed?</span>
          <div className="pe-radio" role="radiogroup" aria-label="Is that size confirmed?">
            <label><input type="radio" name="pe-confirmed" checked={draft.confirmed} onChange={() => patch({ confirmed: true })} /> Yes, from the listing or a tape measure</label>
            <label><input type="radio" name="pe-confirmed" checked={!draft.confirmed} onChange={() => patch({ confirmed: false })} /> No, it is my estimate</label>
          </div>

          {type.slots.length > 0 && <span className="pe-label">Finish</span>}
          {type.slots.length > 0 && (
            <div className="pe-finishes">
              {type.slots.map((slot) => (
                <FinishField key={slot.part} slot={slot} value={draft.finish[slot.part] || slot.value} onChange={(v) => patch({ finish: { ...draft.finish, [slot.part]: v } })} />
              ))}
            </div>
          )}

          <label htmlFor="pe-price">Price</label>
          <input id="pe-price" value={draft.price} maxLength={60} placeholder="$450 on Marketplace" onChange={(e) => patch({ price: e.target.value })} />

          <label htmlFor="pe-link">Link</label>
          <input id="pe-link" type="url" value={draft.link} maxLength={500} placeholder="https://" onChange={(e) => patch({ link: e.target.value })} />

          <label htmlFor="pe-notes">Notes</label>
          <textarea id="pe-notes" rows={2} value={draft.notes} maxLength={600} placeholder="Where the size came from, condition, pickup details" onChange={(e) => patch({ notes: e.target.value })} />
        </div>

        {error && <p className="ic-warn" role="alert">{error}</p>}

        {confirmDelete ? (
          <div className="pe-foot">
            <p className="lay-warn">
              Delete “{existing?.name}”{placed ? ` and its ${placed} placed ${placed === 1 ? 'copy' : 'copies'} in every layout` : ''}? This cannot be undone.
            </p>
            <div className="lay-actions">
              <button type="button" className="danger" onClick={() => { actions.deleteOwnItem(id!); actions.closeEditor(); }}>Delete piece</button>
              <button type="button" onClick={() => setConfirmDelete(false)}>Keep it</button>
            </div>
          </div>
        ) : (
          <div className="pe-foot">
            <div className="lay-actions">
              <button type="submit" className="primary">{id ? 'Save changes' : 'Add and place it'}</button>
              <button type="button" onClick={() => actions.closeEditor()}>Cancel</button>
              {id && <button type="button" className="pe-delete" onClick={() => setConfirmDelete(true)}>Delete…</button>}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

export function PieceEditor() {
  const editor = useApp((s) => s.editor);
  if (!editor) return null;
  return <Editor key={editor.id ?? 'new'} id={editor.id} />;
}
