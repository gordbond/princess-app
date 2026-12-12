// Snow, stars and the aurora. Pure maths, so it is tested without a screen.

/** A small seeded random generator, so the same seed always paints the same sky. */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Flake {
  x: number;
  y: number;
  /** Fall speed in cells per second. */
  vy: number;
  drift: number;
  phase: number;
  size: number;
}

export function makeSnow(count: number, w: number, h: number, seed: number): Flake[] {
  const rand = mulberry32(seed);
  return Array.from({ length: count }, () => ({
    x: rand() * w,
    y: rand() * h,
    vy: 4 + rand() * 8,
    drift: 1 + rand() * 3,
    phase: rand() * Math.PI * 2,
    size: rand() < 0.2 ? 2 : 1,
  }));
}

/** Moves every flake down and sideways, wrapping round the edges. `t` is the time in seconds. */
export function stepSnow(flakes: Flake[], dt: number, w: number, h: number, t: number): void {
  for (const f of flakes) {
    f.y += f.vy * dt;
    f.x += Math.sin(t * 0.8 + f.phase) * f.drift * dt;
    if (f.y >= h) {
      f.y -= h;
      f.x = (f.x + w * 0.37) % w;
    }
    f.x = ((f.x % w) + w) % w;
  }
}

export interface Star {
  x: number;
  y: number;
  phase: number;
}

export function makeStars(count: number, w: number, maxY: number, seed: number): Star[] {
  const rand = mulberry32(seed);
  return Array.from({ length: count }, () => ({ x: Math.floor(rand() * w), y: Math.floor(rand() * maxY), phase: rand() * Math.PI * 2 }));
}

/** The height of an aurora ribbon at column x, in whole cells and blocky steps of 2. */
export function auroraY(x: number, t: number, base: number, amp: number): number {
  const step = Math.floor(x / 2) * 2;
  return Math.round(base + amp * Math.sin(step / 13 + t * 0.35));
}
