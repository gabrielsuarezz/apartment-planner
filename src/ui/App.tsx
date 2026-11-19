import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createEngine } from '../engine/engine';
import type { Engine } from '../engine/engine';
import { useApp } from '../store';
import { CatalogTray } from './CatalogTray';
import { Inspector } from './Inspector';
import { Hint, IdentPanel, Joystick, LightBar, MeasureReadout, ModeBar, PhotoBar, RoomsPanel, Toast, Toolbar } from './panels';
import { PieceEditor } from './PieceEditor';
import { PresetSaveDialog, PresetsPanel } from './Presets';
import { ShoppingList } from './ShoppingList';

const EngineContext = createContext<Engine | null>(null);
export const useEngine = (): Engine | null => useContext(EngineContext);

export function App() {
  const mode = useApp((s) => s.mode);
  const trayOpen = useApp((s) => s.trayOpen);
  const cardOpen = useApp((s) => !!(s.selected || s.placing || s.group));
  const photo = useApp((s) => s.photo);
  const stage = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const clearLabels = useRef<HTMLDivElement>(null);
  const measureLabel = useRef<HTMLDivElement>(null);
  const minimap = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  // 'lost' while the graphics card has dropped the 3D view, 'failed' when 3D cannot start at all.
  const [gl, setGl] = useState<'ok' | 'lost' | 'failed'>('ok');
  // Bumped when the browser hands the 3D context back, which builds the engine again.
  const [build, setBuild] = useState(0);

  useEffect(() => {
    let e: Engine;
    try {
      e = createEngine({
        stage: stage.current!,
        labels: labels.current!,
        clearLabels: clearLabels.current!,
        measureLabel: measureLabel.current!,
        minimap: minimap.current!,
        onContextLost: () => setGl('lost'),
        onContextRestored: () => { setGl('ok'); setBuild((n) => n + 1); }
      });
    } catch (err) {
      console.error(err);
      setGl('failed');
      return;
    }
    setEngine(e);
    (window as unknown as { __planner?: unknown }).__planner = e;
    return () => {
      e.dispose();
      setEngine(null);
    };
  }, [build]);

  useEffect(() => {
    document.body.dataset.mode = mode;
  }, [mode]);
  useEffect(() => {
    document.body.dataset.tray = trayOpen && mode !== 'walk' ? 'open' : 'closed';
  }, [trayOpen, mode]);
  useEffect(() => {
    document.body.dataset.card = cardOpen && mode !== 'walk' ? 'open' : 'closed';
  }, [cardOpen, mode]);
  useEffect(() => {
    document.body.dataset.photo = photo ? 'on' : 'off';
  }, [photo]);

  return (
    <EngineContext.Provider value={engine}>
      <div id="app">
        <div id="stage" ref={stage} />
        <div id="labels" ref={labels} aria-hidden="true" />
        <div id="crosshair" aria-hidden="true" />

        <div className="side">
          <IdentPanel />
          <RoomsPanel />
          <PresetsPanel />
        </div>

        <div className="topright">
          <LightBar />
          <ModeBar />
        </div>

        <Toolbar />
        <CatalogTray />
        <div id="clear-labels" ref={clearLabels} aria-hidden="true" />
        <Inspector />
        <MeasureReadout />
        <div id="measure-label" ref={measureLabel} hidden />
        <Hint />
        <canvas id="minimap" className="panel" ref={minimap} aria-label="Minimap. Click to jump to a spot." />
        <Joystick />
        <Toast />
        <PieceEditor />
        <PresetSaveDialog />
        <ShoppingList />
        <PhotoBar />
        {gl !== 'ok' && <GlNotice failed={gl === 'failed'} />}
        {gl === 'ok' && engine?.gpu.software && <SoftwareNotice />}
      </div>
    </EngineContext.Provider>
  );
}

/** Shown over the blank 3D view when the graphics card has dropped it. */
function GlNotice({ failed }: { failed: boolean }) {
  // The browser usually gives the view back within a second or two. If not, offer a reload.
  const [slow, setSlow] = useState(failed);
  useEffect(() => {
    if (failed) return;
    const t = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(t);
  }, [failed]);
  return (
    <div id="gl-notice" className="panel" role="alert">
      <strong>{failed ? '3D could not start' : 'The 3D view was interrupted'}</strong>
      <p>
        {failed
          ? 'This browser did not give the page a 3D context. Check that hardware acceleration is on in the browser settings, then reload.'
          : slow
            ? 'The graphics card has not given it back yet. Reloading usually fixes it, and your layouts are saved. Closing other 3D tabs helps too.'
            : 'The graphics card reset. Bringing it back…'}
      </p>
      {slow && <button type="button" className="primary" onClick={() => window.location.reload()}>Reload</button>}
    </div>
  );
}

/**
 * Shown when Chrome is drawing the view on the processor instead of the graphics card, which
 * happens after a graphics driver crash or with hardware acceleration off. Everything works,
 * just slowly, and the fix is in the browser, not the page.
 */
function SoftwareNotice() {
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem('planner:software-ok') === '1'; } catch { return false; }
  });
  if (hidden) return null;
  const close = () => {
    setHidden(true);
    try { sessionStorage.setItem('planner:software-ok', '1'); } catch { /* fine */ }
  };
  return (
    <div id="software-notice" className="panel" role="status">
      <strong>Your graphics card is not being used</strong>
      <p>
        Chrome is drawing this on the processor, so it will be slow and the HD effects are off.
        Restart Chrome fully (type <code>chrome://restart</code> in the address bar). If that does
        not help, turn on &ldquo;Use graphics acceleration when available&rdquo; in Chrome&rsquo;s
        Settings, under System.
      </p>
      <button type="button" onClick={close}>OK</button>
    </div>
  );
}
