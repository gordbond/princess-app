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

/** The height of each ice crystal in a cluster, in cells. They grow with how loud she sings, and shimmer a little. */
export function crystalHeights(level: number, t: number, count: number): number[] {
  const loud = Math.min(1, Math.max(0, level));
  return Array.from({ length: count }, (_, i) => {
    const base = 6 + (i % 3) * 2;
    const reach = 8 + ((i * 5) % 4) * 3;
    return Math.round(base + loud * reach + Math.sin(t * 5 + i * 1.7) * loud * 1.5);
  });
}

export const METER_SEGMENTS = 8;

/** How many of the 8 level segments are lit, from the bottom. */
export function litSegments(level: number): number {
  return Math.round(Math.min(1, Math.max(0, level)) * METER_SEGMENTS);
}
