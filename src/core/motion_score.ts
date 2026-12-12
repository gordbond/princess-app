// How much she is moving, from a camera that is only used for this: no faces, no AI, and the
// picture is never shown or kept. Each frame is shrunk to a small grid of brightness values, and two
// frames are compared. All the starting numbers below are first guesses to be tuned on the real device.

export const GRID_W = 32;
export const GRID_H = 48;

/** How much a cell's brightness (0 to 255) must change, after allowing for the whole picture getting brighter or darker, to count as movement. */
export const PIXEL_THRESHOLD = 20;
/** Less of the picture than this changing counts as being completely still (a little sensor noise and breathing). */
export const STILL_BELOW = 0.015;
/** More of the picture than this changing counts as properly dancing. */
export const MOVING_ABOVE = 0.08;

/** Brightness of each cell from a canvas's RGBA bytes. */
export function lumaFromRgba(rgba: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(Math.floor(rgba.length / 4));
  for (let i = 0; i < out.length; i += 1) out[i] = ((rgba[i * 4] as number) * 77 + (rgba[i * 4 + 1] as number) * 150 + (rgba[i * 4 + 2] as number) * 29) >> 8;
  return out;
}

export interface FrameDiff {
  /** The share of the picture that moved, from 0 to 1. */
  level: number;
  /** 1 where a cell moved. */
  changed: Uint8Array;
}

/** Compares two frames. A change of light over the whole picture (the camera adjusting) is taken out first. */
export function diffFrames(prev: ArrayLike<number>, curr: ArrayLike<number>): FrameDiff {
  const n = Math.min(prev.length, curr.length);
  const changed = new Uint8Array(n);
  if (n === 0) return { level: 0, changed };
  let shift = 0;
  for (let i = 0; i < n; i += 1) shift += (curr[i] as number) - (prev[i] as number);
  shift /= n;
  let count = 0;
  for (let i = 0; i < n; i += 1) {
    if (Math.abs((curr[i] as number) - (prev[i] as number) - shift) > PIXEL_THRESHOLD) {
      changed[i] = 1;
      count += 1;
    }
  }
  return { level: count / n, changed };
}

/** How still she is, from 0 (dancing) to 1 (frozen), as a smooth curve between STILL_BELOW and MOVING_ABOVE. */
export function stillnessFromLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  const s = Math.min(1, Math.max(0, (level - STILL_BELOW) / (MOVING_ABOVE - STILL_BELOW)));
  return 1 - s * s * (3 - 2 * s);
}

/** Smooths the movement over about half a second so one odd frame does not decide. */
export class MotionMeter {
  private smoothed = 0;

  update(level: number): void {
    const v = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0;
    this.smoothed += (v - this.smoothed) * 0.15;
  }

  /** The smoothed share of the picture that is moving. */
  get level(): number {
    return this.smoothed;
  }

  get stillness(): number {
    return stillnessFromLevel(this.smoothed);
  }

  reset(): void {
    this.smoothed = 0;
  }
}

/** Where things moved, as points from 0 to 1 across and down the picture. Up to `max`, picked at random from the moving cells. */
export function motionSpots(changed: Uint8Array, w: number, h: number, max: number, rand: () => number): { x: number; y: number }[] {
  const cells: number[] = [];
  for (let i = 0; i < changed.length; i += 1) if (changed[i]) cells.push(i);
  const spots: { x: number; y: number }[] = [];
  for (let k = 0; k < max && cells.length > 0; k += 1) {
    const cell = cells[Math.floor(rand() * cells.length)] as number;
    spots.push({ x: ((cell % w) + 0.5) / w, y: (Math.floor(cell / w) + 0.5) / h });
  }
  return spots;
}
