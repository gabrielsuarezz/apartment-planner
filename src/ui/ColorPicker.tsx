/* The selected piece's Colors section: recolor each part with a palette chip or any color. */
import { colorName, colorParts, FABRIC_COLORS, LEATHER_COLORS, METALS, PAINT_COLORS, STONES, swatchOf, WEAVES, WOOD_TONES } from '../model/colors';
import type { ReactNode } from 'react';
import type { ColorPart } from '../model/colors';
import type { Entry, Spec } from '../model/types';
import { actions } from '../store';
import { sound } from '../engine/sound';

const isHex = (v: string | undefined): v is string => /^#[0-9a-f]{6}$/i.test(v || '');

function Chip({ color, name, on, onPick }: { color: string; name: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" className="swatch cp-chip" style={{ background: color }} title={name} aria-label={name} aria-pressed={on} onClick={onPick} />
  );
}

/** One part: its palette, and for fabric and paint a picker for any color. */
function PartRow({ uid, p, plain }: { uid: string; p: ColorPart; plain: boolean }) {
  const [kind, a, b] = p.value.split(':');
  const set = (desc: string) => { actions.setColor(uid, p.part, desc); };
  const pick = (desc: string) => { set(desc); sound.play('click'); };
  const id = `color-${uid}-${p.part}`;
  let chips: ReactNode[] = [];
  let extra: ReactNode = null;

  if (p.kind === 'fabric' && !plain) {
    const leather = kind === 'leather';
    const weave = leather ? 'leather' : b || 'linen';
    const color = isHex(a) ? a : '#d8d0c0';
    const write = (c: string, w: string) => (w === 'leather' ? `leather:${c}` : `fabric:${c}:${w}`);
    chips = (leather ? LEATHER_COLORS : FABRIC_COLORS).map(([c, name]) => (
      <Chip key={c} color={c} name={name} on={color.toLowerCase() === c} onPick={() => pick(write(c, weave))} />
    ));
    extra = (
      <>
        <input id={id} type="color" className="cp-any" title="Any color" aria-label={`${p.label}: any color`} value={color} onChange={(e) => set(write(e.target.value, weave))} />
        <select aria-label={`${p.label} material`} value={weave} onChange={(e) => pick(write(color, e.target.value))}>
          {WEAVES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </>
    );
  } else if (p.kind === 'wood') {
    chips = WOOD_TONES.map(([v, name, c]) => <Chip key={v} color={c} name={name} on={a === v} onPick={() => pick(`wood:${v}`)} />);
  } else if (p.kind === 'metal') {
    chips = METALS.map(([v, name, c]) => <Chip key={v} color={c} name={name} on={a === v} onPick={() => pick(`metal:${v}`)} />);
  } else if (p.kind === 'stone') {
    chips = STONES.map(([v, name, c]) => <Chip key={v} color={c} name={name} on={a === v} onPick={() => pick(`stone:${v}`)} />);
  } else {
    // paint, ceramic, paper, wicker and rug colors: keep the kind of finish and any sheen, change the color
    const color = isHex(a) ? a : swatchOf(p.value);
    const write = (c: string) => `${kind}:${c}${b ? `:${b}` : ''}`;
    chips = (kind === 'fabric' ? FABRIC_COLORS : PAINT_COLORS).map(([c, name]) => (
      <Chip key={c} color={c} name={name} on={color.toLowerCase() === c} onPick={() => pick(write(c))} />
    ));
    extra = <input id={id} type="color" className="cp-any" title="Any color" aria-label={`${p.label}: any color`} value={color} onChange={(e) => set(write(e.target.value))} />;
  }

  return (
    <div className="cp-part" role="group" aria-label={p.label}>
      <div className="cp-head">
        <span className="cp-label">{p.label}</span>
        <span className="cp-name">{colorName(p.value)}</span>
        {p.custom && (
          <button type="button" className="link-btn cp-reset" title={`Put the ${p.label.toLowerCase()} back to its own color`} onClick={() => { actions.setColor(uid, p.part, null); sound.play('click'); }}>Undo color</button>
        )}
      </div>
      <div className="cp-chips">{chips}{extra}</div>
    </div>
  );
}

/** Every recolorable part of the selected piece, or nothing for pieces that cannot be recolored. */
export function ColorPicker({ entry, spec }: { entry: Entry; spec: Spec }) {
  const parts = colorParts(spec, entry.colors);
  if (!parts.length) return null;
  const big = ['seating', 'beds', 'tables', 'storage', 'rugs'].includes(spec.group || '');
  const customized = parts.some((p) => p.custom);
  return (
    <details className="ic-colors" open={big || customized}>
      <summary>
        <span>Custom colors</span>
        {customized && <span className="cp-tag">mixed</span>}
      </summary>
      {parts.map((p) => <PartRow key={p.part} uid={entry.uid} p={p} plain={spec.kind === 'rug'} />)}
      {customized && (
        <button type="button" className="link-btn" id="colors-reset" onClick={() => { actions.clearColors(entry.uid); sound.play('click'); }}>
          Back to {spec.variant ? 'the chosen' : 'its own'} colors
        </button>
      )}
    </details>
  );
}
