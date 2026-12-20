// The concert's looks and the sparkle of the playback, as pure maths.

/** The loudness of a recording in short windows, as RMS values. */
export function energyWindows(samples: Float32Array, sampleRate: number, windowSeconds = 0.1): number[] {
  const size = Math.max(1, Math.round(sampleRate * windowSeconds));
  const out: number[] = [];
  for (let start = 0; start < samples.length; start += size) {
    let sum = 0;
    const end = Math.min(samples.length, start + size);
    for (let i = start; i < end; i += 1) sum += (samples[i] as number) ** 2;
    out.push(Math.sqrt(sum / (end - start)));
  }
  return out;
}

/**
 * Where the sparkles go in the playback: the loud moments (peaks well above the average),
 * never closer than 0.4 s apart and no more than 12, in seconds from the start.
 */
export function sparkleTimes(windows: number[], windowSeconds = 0.1): number[] {
  if (windows.length === 0) return [];
  const mean = windows.reduce((a, b) => a + b, 0) / windows.length;
  const times: number[] = [];
  for (let i = 0; i < windows.length; i += 1) {
    const here = windows[i] as number;
    const isPeak = here > mean * 1.4 && here >= (windows[i - 1] ?? 0) && here >= (windows[i + 1] ?? 0);
    const t = i * windowSeconds;
    if (isPeak && here > 0.002 && (times.length === 0 || t - (times[times.length - 1] as number) >= 0.4)) times.push(t);
    if (times.length >= 12) break;
  }
  return times;
}

/** The height of each ice crystal in a cluster, in cells. They grow a lot with how loud she sings, and shimmer. */
export function crystalHeights(level: number, t: number, count: number): number[] {
  const loud = Math.min(1, Math.max(0, level));
  return Array.from({ length: count }, (_, i) => {
    const base = 6 + (i % 3) * 2;
    const reach = 14 + ((i * 5) % 4) * 5;
    return Math.round(base + loud * reach + Math.sin(t * 7 + i * 1.7) * loud * 2.5);
  });
}

/**
 * How much to raise a recording so it plays at a comfortable loudness. The mic is recorded raw (its
 * automatic gain is off so the voice can be measured), which is very quiet, so playback levels it:
 * towards a steady loudness (louder than a peak-safe level, so the player runs it through a limiter), never
 * so far that the loudest moment would be more than 2.5 times full scale, and never above 100 times.
 */
export function playbackGain(samples: Float32Array): number {
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.abs(samples[i] as number);
    if (v > peak) peak = v;
    sum += v * v;
  }
  const rms = samples.length > 0 ? Math.sqrt(sum / samples.length) : 0;
  if (peak < 1e-4 || rms < 1e-5) return 1;
  return Math.min(100, Math.max(1, Math.min(2.5 / peak, 0.3 / rms)));
}

export interface AuroraColours {
  a: string;
  b: string;
}

const AURORA_PALETTES: AuroraColours[] = [
  { a: '#4b9494', b: '#9a6797' }, // cool teal and mauve: low notes
  { a: '#6ec3f0', b: '#b39df0' },
  { a: '#6ff2d6', b: '#ff9fd0' },
  { a: '#ff9fd0', b: '#ffd36a' },
  { a: '#ffd36a', b: '#6ff2d6' }, // warm gold and mint: high notes
];

/**
 * The aurora's two ribbon colours. The pitch picks the colours, and the louder she sings the faster
 * they cycle through the rest of the rainbow, so a big voice makes the sky change colour.
 */
export function auroraColours(pitch: number, level: number, t: number): AuroraColours {
  const n = AURORA_PALETTES.length;
  const clean = (v: number, fallback: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
  const base = Math.min(n - 1, Math.floor(clean(pitch, 0.5) * n));
  const spin = Math.floor(Math.max(0, Number.isFinite(t) ? t : 0) * clean(level, 0) * 3);
  return AURORA_PALETTES[(base + spin) % n] as AuroraColours;
}

export const METER_SEGMENTS = 8;

/** How many of the 8 level segments are lit, from the bottom. */
export function litSegments(level: number): number {
  return Math.round(Math.min(1, Math.max(0, level)) * METER_SEGMENTS);
}

/** Blends two #rrggbb colours: 0 gives the first, 1 the second. */
export function mixHex(from: string, to: string, k: number): string {
  const t = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0;
  const part = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const channel = (i: number): string =>
    Math.round(part(from, i) + (part(to, i) - part(from, i)) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}
