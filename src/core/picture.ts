// Turning the live camera picture into chunky 8-bit pixels for the Dance screen. It is only drawn on
// the screen: it is never kept or sent.

/** Picture size in stage cells: each picture pixel is drawn 2 x 2 cells, so it fills the 90 x 195 stage. */
export const VIEW_W = 45;
export const VIEW_H = 98;

export interface Crop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** The middle part of a video that has the target's shape, so the picture fills the screen without stretching. */
export function coverCrop(videoW: number, videoH: number, targetW: number, targetH: number): Crop {
  const want = targetW / targetH;
  if (videoW / videoH > want) {
    const sw = videoH * want;
    return { sx: (videoW - sw) / 2, sy: 0, sw, sh: videoH };
  }
  const sh = videoW / want;
  return { sx: 0, sy: (videoH - sh) / 2, sw: videoW, sh };
}

/** Squashes every colour to a few steps (in place), like an old console palette. `levels` is the steps per colour, at least 2. */
export function posterise(rgba: Uint8ClampedArray, levels: number): void {
  const step = 255 / (levels - 1);
  for (let i = 0; i < rgba.length; i += 4) {
    for (let c = 0; c < 3; c += 1) rgba[i + c] = Math.round(Math.round((rgba[i + c] as number) / step) * step);
  }
}
