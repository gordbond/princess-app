import './style.css';
import './ui/ui.css';
import { registerServiceWorker } from './capability/swState';
import { startApp } from './ui/app';

const root = document.getElementById('app');
if (root) {
  startApp(root)
    .then(() => {
      // diag.js adds its box on DOMContentLoaded, so remove it after that, not before.
      const clearDiag = (): void => document.getElementById('diag')?.remove();
      if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', clearDiag);
      else clearDiag();
    })
    .catch((err: unknown) => {
      const note = document.createElement('p');
      note.className = 'fatal';
      note.textContent = `Something went wrong: ${err instanceof Error ? err.message : String(err)}`;
      root.replaceChildren(note);
    });
}
registerServiceWorker();
