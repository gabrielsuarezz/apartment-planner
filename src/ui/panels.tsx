/* The small floating panels: plan, layouts, rooms, lighting, views, tools, and status bits. */
import { useEffect, useRef, useState } from 'react';
import { sound } from '../engine/sound';
import type { SoundName } from '../engine/sound';
import { photoName, planFacts, roomInterior } from '../model/plan';
import { roomEntries } from '../model/rooms';
import type { Light, Mode } from '../model/types';
import { fmtShort } from '../model/units';
import { actions, currentEntries, currentLayout, currentPlan, getState, GRIDS, planLayouts, useApp } from '../store';
import { useEngine } from './App';

const touchy = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/* ---------- plan ---------- */
export function IdentPanel() {
  const plan = useApp((s) => currentPlan(s));
  const plans = useApp((s) => s.plans);
  const list = Object.values(plans);
  const place = [plan.complex, plan.city].filter(Boolean).join(' · ');
  return (
    <section className="ident panel" aria-label="Floor plan">
      <span className="eyebrow" id="plan-complex">{place || (plan.sample ? 'Sample plan' : 'Floor plan')}</span>
      <h1 className={plan.name.length > 4 ? 'long' : undefined}><span id="plan-name">{plan.name}</span><small>Floor plan</small></h1>
      <span className="facts" id="plan-facts">{planFacts(plan)}</span>
      {list.length > 1 && (
        <label className="field-row">
          <span className="field-label">Plan</span>
          <select id="plan-select" value={plan.id} onChange={(e) => actions.setPlan(e.target.value)}>
            {list.map((p) => (
              <option key={p.id} value={p.id}>{[p.complex, p.name].filter(Boolean).join(' ')}{p.sample ? ' (sample)' : ''}</option>
            ))}
          </select>
        </label>
      )}
      <LayoutControls />
    </section>
  );
}

/* ---------- layouts ---------- */
function LayoutControls() {
  const layout = useApp((s) => currentLayout(s));
  // Depend on the layouts map so the list refreshes when one is added, renamed or removed.
  const layouts = useApp((s) => s.layouts);
  const planId = useApp((s) => s.planId);
  const list = planLayouts();
  void layouts; void planId;
  const [editing, setEditing] = useState<'rename' | 'new' | null>(null);
  const [name, setName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  useEffect(() => {
    setEditing(null);
    setConfirmDelete(false);
  }, [layout?.id]);

  if (!layout) return null;

  const nextName = (): string => {
    const names = new Set(list.map((l) => l.name));
    let n = list.length + 1;
    while (names.has(`Layout ${n}`)) n++;
    return `Layout ${n}`;
  };
  const begin = (what: 'rename' | 'new') => {
    setName(what === 'rename' ? layout.name : nextName());
    setEditing(what);
    setConfirmDelete(false);
  };
  const submit = (from: 'copy' | 'starting' | 'empty' = 'copy') => {
    const clean = name.trim();
    if (!clean) return;
    if (editing === 'rename') actions.renameLayout(clean);
    else actions.createLayout(clean, from);
    setEditing(null);
  };

  return (
    <div className="layouts" role="group" aria-label="Layouts">
      <div className="lay-head">
        <span className="field-label">Layout</span>
        <select id="layout-select" aria-label="Layout" value={layout.id} onChange={(e) => actions.switchLayout(e.target.value)}>
          {list.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </div>
      {!editing && !confirmDelete && (
        <div className="lay-links">
          <button type="button" className="link-btn" onClick={() => begin('new')}>New layout</button>
          <button type="button" className="link-btn" onClick={() => begin('rename')}>Rename</button>
          {list.length > 1 && <button type="button" className="link-btn" onClick={() => setConfirmDelete(true)}>Delete</button>}
        </div>
      )}
      {editing && (
        <form className="lay-edit" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input
            id="layout-name"
            ref={input}
            value={name}
            maxLength={40}
            aria-label={editing === 'rename' ? 'Layout name' : 'New layout name'}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); }}
          />
          {editing === 'rename' ? (
            <div className="lay-actions">
              <button type="submit" className="primary">Save name</button>
              <button type="button" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          ) : (
            <div className="lay-actions">
              <button type="submit" className="primary" title="Start from a copy of the layout you are looking at">Copy current</button>
              <button type="button" onClick={() => submit('starting')} title="Start from the plan's starting layout">Starting</button>
              <button type="button" onClick={() => submit('empty')} title="Start with an empty home">Empty</button>
              <button type="button" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          )}
        </form>
      )}
      {confirmDelete && (
        <div className="lay-edit">
          <p className="lay-warn">Delete “{layout.name}”? This cannot be undone.</p>
          <div className="lay-actions">
            <button type="button" className="danger" onClick={() => { setConfirmDelete(false); actions.deleteLayout(); }}>Delete layout</button>
            <button type="button" onClick={() => setConfirmDelete(false)}>Keep it</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- rooms ---------- */
export function RoomsPanel() {
  const plan = useApp((s) => currentPlan(s));
  const entries = useApp((s) => currentEntries(s));
  const editing = useApp((s) => s.mode !== 'walk');
  const engine = useEngine();
  const [open, setOpen] = useState(() => window.innerWidth > 720);
  return (
    <details className="rooms panel" id="rooms" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Rooms <span>clear interior</span></summary>
      <ul id="room-list">
        {plan.rooms.map((r) => {
          const { w, d } = roomInterior(r);
          const furnished = editing && roomEntries(plan, r.id, entries).length > 0;
          return (
            <li key={r.id}>
              <button type="button" className="r-go" onClick={() => engine?.focusRoom(r.id)}>
                <span className="r-name">{r.name}</span>
                <span className="r-dim">{fmtShort(w)} × {fmtShort(d)}</span>
              </button>
              {furnished && (
                <button
                  type="button"
                  className="r-save"
                  aria-label={`Save the ${r.name} as a preset`}
                  title="Save this room's furniture as a preset to set up in any room of any plan"
                  onClick={() => actions.openPresetSave(r.id)}
                >Save</button>
              )}
            </li>
          );
        })}
      </ul>
      {plan.note && <p className="note" id="rooms-note">{plan.note}</p>}
    </details>
  );
}

/* ---------- lighting and views ---------- */
const TIMES: [Light, string][] = [['morning', 'Morning'], ['midday', 'Midday'], ['sunset', 'Sunset'], ['night', 'Night']];

export function LightBar() {
  const light = useApp((s) => s.light);
  const hq = useApp((s) => s.hq);
  return (
    <div className="light panel" role="group" aria-label="Lighting">
      {TIMES.map(([id, label]) => (
        <button key={id} type="button" id={`time-${id}`} aria-pressed={light === id} onClick={() => actions.setLight(id)}>{label}</button>
      ))}
      <span className="sep" />
      <button
        type="button"
        id="hq-btn"
        aria-pressed={hq}
        title="Soft shadows in corners, light glow and smoother edges. Turn off if the view stutters."
        onClick={() => actions.setHq(!hq)}
      >HD</button>
    </div>
  );
}

const VIEWS: [Mode, string][] = [['overview', '3D'], ['plan', 'Floor plan'], ['walk', 'Walk']];

export function ModeBar() {
  const mode = useApp((s) => s.mode);
  return (
    <nav className="modes panel" aria-label="View">
      {VIEWS.map(([id, label]) => (
        <button key={id} type="button" id={`mode-${id}`} aria-pressed={mode === id} onClick={() => actions.setMode(id)}>{label}</button>
      ))}
    </nav>
  );
}

/* ---------- tools ---------- */
const play = (name: SoundName): void => sound.play(name);

export function Toolbar() {
  const engine = useEngine();
  const trayOpen = useApp((s) => s.trayOpen);
  const measureOn = useApp((s) => s.measureOn);
  const walls = useApp((s) => s.walls);
  const sound = useApp((s) => s.sound);
  const grid = useApp((s) => s.grid);
  const anyDoorClosed = useApp((s) => s.anyDoorClosed);
  const canUndo = useApp((s) => s.past.length > 0);
  const canRedo = useApp((s) => s.future.length > 0);
  return (
    <div className="tools panel" role="toolbar" aria-label="Tools">
      <button type="button" id="furnish-btn" aria-pressed={trayOpen} aria-controls="catalog" onClick={() => actions.setTrayOpen(!trayOpen)}>Furnish</button>
      <button type="button" id="shop-btn" title="Shopping list: what this layout needs, with prices and totals" onClick={() => actions.setShoppingOpen(true)}>Shopping list</button>
      <span className="sep" />
      <span className="seg edit-only" role="group" aria-label="History">
        <button type="button" id="undo-btn" disabled={!canUndo} title="Undo (Ctrl+Z)" onClick={() => { play('undo'); actions.undo(); }}>Undo</button>
        <button type="button" id="redo-btn" disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" onClick={() => { play('undo'); actions.redo(); }}>Redo</button>
        <span className="sep" />
        <label className="grid-pick" title="Moved pieces snap their center to this grid, then line up with pieces nearby. Hold Alt while moving to place freely.">
          <span className="seg-label">Grid</span>
          <select id="grid-select" value={grid} onChange={(e) => actions.setGrid(Number(e.target.value))}>
            {GRIDS.map((g) => <option key={g} value={g}>{g === 12 ? '1 ft' : `${g} in`}</option>)}
          </select>
        </label>
        <span className="sep" />
      </span>
      <button type="button" id="measure-btn" aria-pressed={measureOn} onClick={() => actions.setMeasure(!measureOn)}>Measure</button>
      <span className="seg walls-only" role="group" aria-label="Wall height">
        <span className="sep" />
        <span className="seg-label">Walls</span>
        <button type="button" id="walls-up" aria-pressed={walls === 'up'} title="Every wall at full height" onClick={() => actions.setWalls('up')}>Up</button>
        <button type="button" id="walls-auto" aria-pressed={walls === 'auto'} title="Walls between you and the rooms drop out of the way as you turn the view" onClick={() => actions.setWalls('auto')}>Cutaway</button>
        <button type="button" id="walls-down" aria-pressed={walls === 'down'} title="Every wall cut low" onClick={() => actions.setWalls('down')}>Down</button>
      </span>
      <span className="sep" />
      <button type="button" id="doors-btn" onClick={() => engine?.toggleAllDoors()}>{anyDoorClosed ? 'Open all doors' : 'Close all doors'}</button>
      <button type="button" id="reset-btn" onClick={() => engine?.resetView()}>Reset view</button>
      <button type="button" id="photo-btn" title="Hide the interface and save the view as a picture" onClick={() => actions.setPhoto(true)}>Photo</button>
      <span className="sep" />
      <button
        type="button"
        id="sound-btn"
        aria-pressed={sound}
        title={sound ? 'Turn sounds off' : 'Turn sounds on'}
        onClick={() => {
          actions.setSound(!sound);
          if (!sound) play('click');
        }}
      >
        {sound ? 'Sound on' : 'Sound off'}
      </button>
    </div>
  );
}

export function MeasureReadout() {
  const on = useApp((s) => s.measureOn);
  const text = useApp((s) => s.measureText);
  return <div id="measure-readout" className="panel" hidden={!on}>{text}</div>;
}

const HINTS: Record<Mode, [string, string]> = {
  overview: [
    'Drag to orbit, right-drag to pan, scroll to zoom toward the cursor. Open Furnish (B) to add pieces; drag furniture to move it, R or the round handle turns it.',
    'Drag to orbit, pinch to zoom, two fingers to pan. Drag furniture to move it. Tap a door to open or close it.'
  ],
  plan: [
    'Drag to pan, scroll to zoom toward the cursor. Drag furniture to move it; it snaps flush to walls and lines up with other pieces (hold Alt to stop snapping).',
    'Drag to pan, pinch to zoom. Turn on Measure to check clearances.'
  ],
  walk: [
    'Click to look around with the mouse (Esc lets go). W A S D or arrow keys to walk, Shift to hurry. Click a door to open it.',
    'Use the stick to walk and drag anywhere to look. Tap a door to open it.'
  ]
};

export function Hint() {
  const mode = useApp((s) => s.mode);
  return <div id="hint" className="panel">{HINTS[mode][touchy ? 1 : 0]}</div>;
}

export function Toast() {
  const toast = useApp((s) => s.toast);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    setShown(toast.msg);
    const t = window.setTimeout(() => setShown(null), 1600);
    return () => window.clearTimeout(t);
  }, [toast]);
  return <div id="toast" className="panel" role="status" hidden={!shown}>{shown}</div>;
}

/* ---------- walk stick (touch) ---------- */
export function Joystick() {
  const engine = useEngine();
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);

  const move = (ev: React.PointerEvent) => {
    const el = base.current;
    if (!el || !engine) return;
    const r = el.getBoundingClientRect();
    let x = (ev.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let y = (ev.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    engine.setJoystick(x, y);
    if (knob.current) knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  const release = () => {
    engine?.setJoystick(0, 0);
    if (knob.current) knob.current.style.transform = '';
  };

  return (
    <div
      id="joystick"
      ref={base}
      aria-hidden="true"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); e.preventDefault(); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div className="knob" ref={knob} />
    </div>
  );
}

/* ---------- photo mode ---------- */
export function PhotoBar() {
  const on = useApp((s) => s.photo);
  const engine = useEngine();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') actions.setPhoto(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [on]);
  if (!on) return null;
  const save = async () => {
    if (!engine || busy) return;
    setBusy(true);
    const blob = await engine.takePhoto();
    setBusy(false);
    if (!blob) {
      actions.toast('The photo could not be made');
      return;
    }
    const s = getState();
    const name = photoName(currentPlan(s), currentLayout(s)?.name || 'Main');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    play('click');
    actions.toast(`Saved ${name}`);
  };
  return (
    <div id="photo-bar" className="panel" role="group" aria-label="Photo mode">
      <span className="pb-text">Frame the view, then save it.</span>
      <button type="button" className="primary" id="photo-save" disabled={busy} onClick={() => void save()}>Save photo</button>
      <button type="button" id="photo-done" onClick={() => actions.setPhoto(false)}>Done</button>
    </div>
  );
}
