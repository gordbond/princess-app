// A singing voice's pitch, found by autocorrelation: how well the sound lines up with a
// copy of itself shifted by one cycle. No library, and it runs on short stretches of sound.

export const MIN_HZ = 150;
export const MAX_HZ = 1000;
/** Below this loudness there is no voice to measure. */
const MIN_RMS = 0.003;
/** How well the sound must line up with itself to count as a clear note (0 to 1). */
const MIN_CLARITY = 0.6;

/** The pitch in Hz, or 0 when there is no clear note (silence, breath or noise). */
export function estimatePitch(samples: ArrayLike<number>, sampleRate: number): number {
  const n = samples.length;
  let energy = 0;
  for (let i = 0; i < n; i += 1) energy += (samples[i] as number) ** 2;
  if (n === 0 || Math.sqrt(energy / n) < MIN_RMS) return 0;

  const minLag = Math.floor(sampleRate / MAX_HZ);
  const maxLag = Math.min(Math.ceil(sampleRate / MIN_HZ), n >> 1);
  const r: number[] = new Array<number>(maxLag + 2).fill(0);
  let best = 0;
  let bestLag = 0;
  for (let lag = minLag; lag <= maxLag + 1; lag += 1) {
    let sum = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i + lag < n; i += 1) {
      const x = samples[i] as number;
      const y = samples[i + lag] as number;
      sum += x * y;
      a += x * x;
      b += y * y;
    }
    const norm = Math.sqrt(a * b);
    r[lag] = norm > 0 ? sum / norm : 0;
  }
  // Take the first strong peak, not the biggest: the biggest is often a whole number of cycles later (an octave too low).
  for (let lag = minLag + 1; lag <= maxLag; lag += 1) {
    const here = r[lag] as number;
    if (here > MIN_CLARITY && here >= (r[lag - 1] as number) && here >= (r[lag + 1] as number)) {
      best = here;
      bestLag = lag;
      break;
    }
  }
  if (bestLag === 0) return 0;
  // Refine the peak between whole samples.
  const left = r[bestLag - 1] as number;
  const right = r[bestLag + 1] as number;
  const denom = left - 2 * best + right;
  const shift = denom !== 0 ? (0.5 * (left - right)) / denom : 0;
  return sampleRate / (bestLag + Math.max(-1, Math.min(1, shift)));
}

/** Where a pitch sits from low (0) to high (1), on a scale that follows how music is heard. 0.5 when there is no note. */
export function pitchPosition(hz: number): number {
  if (!(hz > 0)) return 0.5;
  const low = Math.log2(MIN_HZ);
  const high = Math.log2(900);
  return Math.min(1, Math.max(0, (Math.log2(hz) - low) / (high - low)));
}
