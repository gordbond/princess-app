// Small pure helpers behind the device check (and reused by later modules).
// Everything here works on plain numbers so it is tested on the Mac.

/** Root-mean-square level of audio samples (0 to 1 for normal audio). */
export function rms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i] as number;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

/** Level difference in decibels, `loud` over `quiet`. Silence is floored so the answer stays finite. */
export function dbRatio(loud: number, quiet: number): number {
  const floor = 1e-6;
  return 20 * Math.log10(Math.max(loud, floor) / Math.max(quiet, floor));
}

export interface FrameStats {
  frames: number;
  avgFps: number;
  minFps: number;
  /** 95th percentile frame time in milliseconds (the slow frames). */
  p95Ms: number;
}

/** Frame statistics from the gaps between animation frames, in milliseconds. */
export function frameStats(gapsMs: number[]): FrameStats {
  const gaps = gapsMs.filter((g) => g > 0);
  if (gaps.length === 0) return { frames: 0, avgFps: 0, minFps: 0, p95Ms: 0 };
  const total = gaps.reduce((a, b) => a + b, 0);
  const sorted = [...gaps].sort((a, b) => a - b);
  const worst = sorted[sorted.length - 1] as number;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] as number;
  return {
    frames: gaps.length,
    avgFps: Math.round((1000 * gaps.length) / total),
    minFps: Math.round(1000 / worst),
    p95Ms: Math.round(p95 * 10) / 10,
  };
}

/** Mean absolute difference between two same-size RGBA frames, on a 0 to 255 scale (green channel stands in for brightness). */
export function meanAbsDiff(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const n = Math.min(a.length, b.length);
  if (n < 4) return 0;
  let sum = 0;
  let count = 0;
  for (let i = 1; i < n; i += 4) {
    sum += Math.abs((a[i] as number) - (b[i] as number));
    count += 1;
  }
  return sum / count;
}

/** Biggest swing of the acceleration magnitude away from gravity (9.81 m/s^2) over a run of readings. */
export function motionPeak(readings: { x: number; y: number; z: number }[]): number {
  let peak = 0;
  for (const r of readings) {
    const mag = Math.sqrt(r.x * r.x + r.y * r.y + r.z * r.z);
    peak = Math.max(peak, Math.abs(mag - 9.81));
  }
  return Math.round(peak * 100) / 100;
}

/** A silent 8-bit mono WAV file, used to keep iOS's media audio channel open. */
export function silentWav(seconds: number, sampleRate = 8000): Uint8Array {
  const samples = Math.max(1, Math.round(seconds * sampleRate));
  const out = new Uint8Array(44 + samples);
  const view = new DataView(out.buffer);
  const ascii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) out[offset + i] = text.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // bytes per second (8-bit mono)
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, 'data');
  view.setUint32(40, samples, true);
  out.fill(128, 44); // 8-bit silence is 128
  return out;
}

export type RingerAnswer = 'off-heard' | 'off-silent' | 'on-heard' | 'on-silent';

export interface RingerVerdict {
  status: 'pass' | 'fail' | 'info';
  note: string;
}

/** Turns what the grown-up heard (and the ringer switch position) into a verdict. `withTrick` is the silent-media-channel test. */
export function ringerVerdict(answer: RingerAnswer, withTrick: boolean): RingerVerdict {
  switch (answer) {
    case 'on-heard':
      return { status: 'pass', note: 'Sound plays with the ringer on. Now repeat with the ringer OFF.' };
    case 'on-silent':
      return { status: 'fail', note: 'No sound with the ringer on: check volume, the unlock tap, or a real audio fault.' };
    case 'off-heard':
      return withTrick
        ? { status: 'pass', note: 'The silent-media trick makes sound play with the ringer off.' }
        : { status: 'info', note: 'Sound plays with the ringer off even without the trick.' };
    case 'off-silent':
      return withTrick
        ? { status: 'fail', note: 'Muted by the ringer switch even with the trick: the checklist must say ringer ON.' }
        : { status: 'info', note: 'Web Audio alone is muted by the ringer switch (expected on iOS).' };
  }
}
