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

  useEffect(() => {
    const e = createEngine({
      stage: stage.current!,
      labels: labels.current!,
      clearLabels: clearLabels.current!,
      measureLabel: measureLabel.current!,
      minimap: minimap.current!
    });
    setEngine(e);
    (window as unknown as { __planner?: unknown }).__planner = e;
    return () => {
      e.dispose();
      setEngine(null);
    };
  }, []);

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
      </div>
    </EngineContext.Provider>
  );
}
