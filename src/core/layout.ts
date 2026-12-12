// The castle is drawn on a fixed grid of "cells" and scaled by a whole number of
// device pixels, so the pixel art stays sharp on every screen.

export const STAGE_W = 90;
export const STAGE_H = 195;

export interface StageBox {
  /** Size of one cell in CSS pixels (a whole number of device pixels). */
  k: number;
  width: number;
  height: number;
  left: number;
  top: number;
}

/** Fits the stage inside the viewport, centred, with each cell a whole number of device pixels. */
export function computeStage(viewW: number, viewH: number, dpr: number): StageBox {
  const ratio = Math.max(1, dpr);
  const fit = Math.min(viewW / STAGE_W, viewH / STAGE_H);
  const k = Math.max(1, Math.floor(fit * ratio)) / ratio;
  const width = STAGE_W * k;
  const height = STAGE_H * k;
  return { k, width, height, left: (viewW - width) / 2, top: (viewH - height) / 2 };
}
