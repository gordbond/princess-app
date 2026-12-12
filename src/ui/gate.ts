// The grown-up lock: hold it for 3 seconds. A tap does nothing.
import { HoldGate } from '../core/hold';
import { COLOR } from '../core/art';
import { el } from './dom';
import { iconCanvas, spriteEl } from './draw';

const FILL_STEPS = 12;

export function createLockButton(onOpen: () => void): HTMLButtonElement {
  const gate = new HoldGate();
  const button = el('button', 'lock tap');
  button.type = 'button';
  button.setAttribute('aria-label', 'Grown-ups: hold for 3 seconds');
  // Anchored to the bottom-right corner, so the 88 px minimum grows inwards on small screens.
  button.style.right = 'calc(var(--k) * 3)';
  button.style.bottom = 'calc(var(--k) * 4)';
  button.style.width = 'calc(var(--k) * 14)';
  button.style.height = 'calc(var(--k) * 14)';
  const fillBar = el('div', 'lock-fill');
  const lockIcon = spriteEl(iconCanvas('lock', COLOR.lilac, COLOR.violet), 1);
  button.append(fillBar, lockIcon);

  let frame = 0;
  const show = (progress: number): void => {
    fillBar.style.transform = `scaleY(${Math.floor(progress * FILL_STEPS) / FILL_STEPS})`;
  };
  const tick = (): void => {
    const now = performance.now();
    show(gate.progress(now));
    if (gate.done(now)) {
      stop();
      onOpen();
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  const stop = (): void => {
    gate.release();
    cancelAnimationFrame(frame);
    show(0);
  };
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    gate.press(performance.now());
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, stop);
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  return button;
}
