/* Room presets: the list of saved presets with "try in a room", the save dialog, and the card
   shown while a preset is being tried as see-through pieces. */
import { useEffect, useRef, useState } from 'react';
import { sound } from '../engine/sound';
import { specFor } from '../model/catalog';
import { presetSummary, roomEntries } from '../model/rooms';
import type { RoomPreset } from '../model/rooms';
import type { Plan, Room } from '../model/types';
import { actions, currentEntries, currentLayout, currentPlan, getState, useApp, withRiders } from '../store';
import { useEngine } from './App';

const area = (r: Room) => (r.rect[2] - r.rect[0]) * (r.rect[3] - r.rect[1]);

/** Rooms to offer for a preset: the same kind of room first, then the biggest. */
function roomsFor(plan: Plan, preset: RoomPreset): Room[] {
  const rooms = plan.rooms.filter((r) => !r.small);
  return rooms.sort((a, b) => Number(b.type === preset.roomType) - Number(a.type === preset.roomType) || area(b) - area(a));
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/* ---------- the list ---------- */
export function PresetsPanel() {
  const presets = useApp((s) => s.presets);
  const plan = useApp((s) => currentPlan(s));
  const entries = useApp((s) => currentEntries(s));
  const engine = useEngine();
  const [open, setOpen] = useState(false);
  const [trying, setTrying] = useState<string | null>(null);
  const [room, setRoom] = useState('');
  const [replace, setReplace] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    setTrying(null);
  }, [plan.id]);
  // a new preset opens the list so it can be seen
  const count = useRef(presets.length);
  useEffect(() => {
    if (presets.length > count.current) setOpen(true);
    count.current = presets.length;
  }, [presets.length]);

  const begin = (p: RoomPreset) => {
    const first = roomsFor(plan, p)[0];
    setTrying(p.id);
    setDeleting(null);
    setRoom(first?.id || '');
    setReplace(true);
  };
  const there = room ? roomEntries(plan, room, entries).length : 0;
  const go = (p: RoomPreset) => {
    if (!room || !engine) return;
    if (engine.tryPreset(p.id, room, replace && there > 0)) {
      sound.play('pick');
      setTrying(null);
    }
  };

  return (
    <details className="rooms panel" id="presets" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Presets <span>{presets.length ? plural(presets.length, 'saved', 'saved') : 'any plan'}</span></summary>
      {!presets.length && (
        <p className="pr-empty">
          Save a furnished room with Save in the Rooms list, or pick several pieces and save them from their card. A preset can be set up in any room of any plan.
        </p>
      )}
      <ul id="preset-list">
        {presets.map((p) => (
          <li key={p.id} className="pr-item">
            <div className="pr-text">
              <span className="r-name">{p.name}</span>
              <span className="pr-meta">{presetSummary(p)}{p.from && p.from.planId !== plan.id ? ` · from ${p.from.plan}` : ''}</span>
            </div>
            {trying !== p.id && deleting !== p.id && (
              <div className="pr-btns">
                <button type="button" className="link-btn" onClick={() => begin(p)}>Try in a room</button>
                <button type="button" className="link-btn pr-delete" onClick={() => { setDeleting(p.id); setTrying(null); }}>Delete</button>
              </div>
            )}
            {deleting === p.id && (
              <div className="lay-edit">
                <p className="lay-warn">Delete “{p.name}”? Pieces already placed from it stay.</p>
                <div className="lay-actions">
                  <button type="button" className="danger" onClick={() => { actions.deletePreset(p.id); setDeleting(null); }}>Delete preset</button>
                  <button type="button" onClick={() => setDeleting(null)}>Keep it</button>
                </div>
              </div>
            )}
            {trying === p.id && (
              <form className="lay-edit" onSubmit={(e) => { e.preventDefault(); go(p); }}>
                <label className="field-row">
                  <span className="field-label">Room</span>
                  <select id="preset-room" value={room} onChange={(e) => setRoom(e.target.value)}>
                    {roomsFor(plan, p).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </label>
                {there > 0 && (
                  <label className="pr-check">
                    <input id="preset-replace" type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                    Take away the {plural(there, 'piece')} there now
                  </label>
                )}
                <div className="lay-actions">
                  <button type="submit" className="primary" disabled={!room}>Try it</button>
                  <button type="button" onClick={() => setTrying(null)}>Cancel</button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

/* ---------- saving ---------- */
function SaveForm({ roomId }: { roomId: string | null }) {
  const plan = currentPlan();
  const room = roomId ? plan.rooms.find((r) => r.id === roomId) : undefined;
  const [pieces] = useState(() => {
    const s = getState();
    return roomId ? roomEntries(plan, roomId, currentEntries(s)).length : withRiders(s.selection).length;
  });
  const [name, setName] = useState(() => {
    if (room) return `${room.name} · ${currentLayout()?.name || 'Main'}`;
    const s = getState();
    const first = currentEntries(s).find((e) => e.uid === s.selected);
    return first ? `${specFor(first, s.items).name} group` : 'My group';
  });
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const close = () => actions.closePresetSave();
  const save = () => {
    if (actions.savePreset(name, roomId)) sound.play('place');
  };
  return (
    <div className="pe-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form
        className="pe panel pr-save"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pr-save-title"
        noValidate
        onSubmit={(e) => { e.preventDefault(); save(); }}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
      >
        <div className="pe-head">
          <h2 id="pr-save-title">Save as a preset</h2>
          <button type="button" className="ic-close" aria-label="Close" onClick={close}>×</button>
        </div>
        <p className="pr-lead">
          {plural(pieces, 'piece')} {room ? `from the ${room.name}` : 'picked together, with what stands on them'}. You can set it up again in any room of any plan from the Presets list.
        </p>
        <label className="pe-label" htmlFor="preset-name">Name</label>
        <input id="preset-name" ref={input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <div className="lay-actions">
          <button type="submit" className="primary" disabled={!pieces}>Save preset</button>
          <button type="button" onClick={close}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

export function PresetSaveDialog() {
  const req = useApp((s) => s.presetSave);
  if (!req) return null;
  return <SaveForm key={req.roomId ?? 'picked'} roomId={req.roomId} />;
}

/* ---------- trying one in a room ---------- */
export function TriedPresetCard() {
  const g = useApp((s) => s.group);
  const plan = useApp((s) => currentPlan(s));
  if (!g) return null;
  const fit = g.fits[g.index];
  const room = plan.rooms.find((r) => r.id === g.roomId);
  const { notes, problems } = g.report;
  const shown = notes.slice(0, 5);
  return (
    <section id="item-card" className="panel" aria-label="Trying a preset">
      <div className="ic-head">
        <div>
          <div className="ic-brand">Trying in the {room?.name || 'room'}</div>
          <h2 className="ic-name">{g.name}</h2>
        </div>
        <button type="button" className="ic-close" aria-label="Cancel" onClick={() => { actions.cancelGroup(); sound.play('click'); }}>×</button>
      </div>
      <p className="ic-ft" id="preset-turn">
        {fit.turn ? `Turned ${fit.turn}°` : 'As saved'} · option {g.index + 1} of {g.fits.length}
        {g.index === 0 && !g.dx && !g.dy ? ' (best fit)' : ''}
      </p>
      {problems === 0 ? (
        <p className="pr-ok" id="preset-report">Everything fits.</p>
      ) : (
        <div className="ic-warn" id="preset-report">
          <ul className="pr-notes">
            {shown.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
          {notes.length > shown.length && <span>And {plural(notes.length - shown.length, 'more thing')}.</span>}
        </div>
      )}
      {fit.missing > 0 && <p className="ic-est">{plural(fit.missing, 'piece')} in this preset {fit.missing === 1 ? 'is' : 'are'} no longer in the catalog and {fit.missing === 1 ? 'was' : 'were'} left out.</p>}
      {g.replace.length > 0 && <p className="ic-ft">Placing it takes away the {plural(g.replace.length, 'piece')} in the room now.</p>}
      <div className="ic-actions">
        <button type="button" className="primary" id="preset-place" onClick={() => { const wrong = problems > 0; if (actions.commitGroup()) sound.play(wrong ? 'warn' : 'place'); }}>Place it</button>
        <button type="button" id="preset-next" title="R" onClick={() => { actions.cycleGroupFit(1); sound.play('rotate'); }}>Next turn</button>
        <button type="button" onClick={() => { actions.cancelGroup(); sound.play('click'); }}>Cancel</button>
      </div>
      <p className="ic-keys">
        Drag it to move · <kbd>R</kbd> next turn · arrows nudge · <kbd>Enter</kbd> places · <kbd>Esc</kbd> cancels
      </p>
    </section>
  );
}
