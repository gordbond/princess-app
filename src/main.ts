import './style.css';
import { registerServiceWorker } from './capability/swState';
import { renderCapabilityApp } from './capability/ui';

// M0: the app is only the device check page. M1 replaces this with the castle.
const root = document.getElementById('app');
if (root) {
  renderCapabilityApp(root);
  // diag.js adds its box on DOMContentLoaded, so remove it after that, not before.
  const clearDiag = (): void => document.getElementById('diag')?.remove();
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', clearDiag);
  else clearDiag();
}
registerServiceWorker();
