import { createRoot } from 'react-dom/client';
import './styles/app.css';
import { actions, initStore, store } from './store';
import { urlOption } from './store/prefs';
import { App } from './ui/App';
import { Gallery } from './ui/Gallery';

// Handles for the browser console and for tests.
Object.assign(window, { __app: { store, actions } });

function bootError(message: string): void {
  if (document.getElementById('boot-error')) return;
  const d = document.createElement('div');
  d.id = 'boot-error';
  d.textContent = `The 3D view could not start: ${message || 'unknown error'}. Reload the page, or try a browser with WebGL turned on.`;
  document.body.appendChild(d);
}

window.addEventListener('error', (e) => bootError(e.message));

void initStore().then(() => {
  createRoot(document.getElementById('root')!).render(urlOption('gallery') === '1' ? <Gallery /> : <App />);
});
