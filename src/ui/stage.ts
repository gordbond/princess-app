import { computeStage, STAGE_H, STAGE_W } from '../core/layout';
import { el } from './dom';

export interface Stage {
  el: HTMLDivElement;
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  destroy(): void;
}

/** The fixed 90 x 195 cell playfield, scaled and centred to fit the screen. */
export function createStage(host: HTMLElement): Stage {
  const stage = el('div', 'stage');
  const canvas = el('canvas', 'bg');
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas is not available');
  g.imageSmoothingEnabled = false;
  stage.append(canvas);
  host.append(stage);

  const fit = (): void => {
    const box = computeStage(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    stage.style.setProperty('--k', `${box.k}px`);
    stage.style.width = `${box.width}px`;
    stage.style.height = `${box.height}px`;
    stage.style.left = `${box.left}px`;
    stage.style.top = `${box.top}px`;
  };
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  return {
    el: stage,
    canvas,
    g,
    destroy() {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
    },
  };
}
