import { describe, expect, it } from 'vitest';
import { crystalHeights, energyWindows, litSegments, sparkleTimes } from '../src/core/concert';
import { estimatePitch, pitchPosition } from '../src/core/pitch';
import { hasRoom, isLongEnough, MAX_SONG_MS, MAX_SONGS, MIN_SONG_MS, nameWithSuffix, stepIndex, timestampName } from '../src/core/songs';

const tone = (hz: number, rate = 48000, n = 2048, harmonics = [1]): Float32Array => {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) for (const [k, h] of harmonics.entries()) out[i] = (out[i] as number) + (0.3 / (k + 1)) * Math.sin((2 * Math.PI * hz * h * i) / rate);
  return out;
};

describe('estimatePitch', () => {
  it('finds a singing note to within 2 percent, low to high', () => {
    for (const hz of [196, 262, 330, 440, 587, 784]) {
      const found = estimatePitch(tone(hz), 48000);
      expect(Math.abs(found - hz) / hz, `${hz} Hz gave ${found}`).toBeLessThan(0.02);
    }
  });

  it('finds the note of a voice with overtones, not an octave too low', () => {
    const found = estimatePitch(tone(330, 48000, 2048, [1, 2, 3, 4]), 48000);
    expect(Math.abs(found - 330) / 330).toBeLessThan(0.02);
  });

  it('says there is no note for silence, noise and a rumble', () => {
    expect(estimatePitch(new Float32Array(2048), 48000)).toBe(0);
    const noise = new Float32Array(2048);
    let seed = 7;
    for (let i = 0; i < noise.length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      noise[i] = (((seed >>> 8) / 8388608) - 1) * 0.3;
    }
    expect(estimatePitch(noise, 48000)).toBe(0);
    expect(estimatePitch(tone(60), 48000)).toBe(0);
    expect(estimatePitch([], 48000)).toBe(0);
  });

  it('places higher notes higher on the 0 to 1 scale, and stays inside it', () => {
    expect(pitchPosition(200)).toBeLessThan(pitchPosition(400));
    expect(pitchPosition(400)).toBeLessThan(pitchPosition(800));
    expect(pitchPosition(20)).toBe(0);
    expect(pitchPosition(5000)).toBe(1);
    expect(pitchPosition(0)).toBe(0.5);
  });
});

describe('playback sparkles', () => {
  it('measures loudness in windows', () => {
    const quiet = new Float32Array(4800).fill(0.01);
    const loud = new Float32Array(4800).fill(0.5);
    const joined = new Float32Array([...quiet, ...loud]);
    const w = energyWindows(joined, 48000, 0.1);
    expect(w).toHaveLength(2);
    expect(w[1]).toBeGreaterThan((w[0] as number) * 10);
  });

  it('puts sparkles on the loud moments, spaced out, and never more than 12', () => {
    const windows = Array.from({ length: 300 }, (_, i) => (i % 7 === 0 ? 0.3 : 0.02));
    const times = sparkleTimes(windows);
    expect(times.length).toBeGreaterThan(0);
    expect(times.length).toBeLessThanOrEqual(12);
    for (let i = 1; i < times.length; i += 1) expect((times[i] as number) - (times[i - 1] as number)).toBeGreaterThanOrEqual(0.4 - 1e-9);
  });

  it('gives no sparkles for silence or nothing', () => {
    expect(sparkleTimes([])).toEqual([]);
    expect(sparkleTimes(new Array<number>(50).fill(0))).toEqual([]);
  });
});

describe('looks', () => {
  it('grows the crystals with the voice and keeps them in a sane range', () => {
    const quiet = crystalHeights(0, 0, 6);
    const loud = crystalHeights(1, 0, 6);
    expect(quiet).toHaveLength(6);
    loud.forEach((h, i) => expect(h).toBeGreaterThan(quiet[i] as number));
    for (const h of [...quiet, ...crystalHeights(5, 3, 6), ...crystalHeights(-1, 1, 6)]) {
      expect(h).toBeGreaterThanOrEqual(5);
      expect(h).toBeLessThanOrEqual(30);
    }
  });

  it('lights 0 to 8 segments', () => {
    expect(litSegments(0)).toBe(0);
    expect(litSegments(1)).toBe(8);
    expect(litSegments(0.5)).toBe(4);
    expect(litSegments(9)).toBe(8);
  });
});

describe('the Songbook rules', () => {
  it('names songs by local time, with a suffix when two share a second', () => {
    const d = new Date(2026, 11, 12, 15, 30, 7);
    expect(timestampName(d)).toBe('2026-12-12_15-30-07');
    expect(nameWithSuffix('x', 1)).toBe('x');
    expect(nameWithSuffix('x', 2)).toBe('x-02');
    expect(nameWithSuffix('x', 12)).toBe('x-12');
  });

  it('drops a tap that was too short and keeps a real song', () => {
    expect(isLongEnough(MIN_SONG_MS - 1)).toBe(false);
    expect(isLongEnough(MIN_SONG_MS)).toBe(true);
    expect(isLongEnough(Number.NaN)).toBe(false);
    expect(MAX_SONG_MS).toBe(30000);
  });

  it('holds 50 songs', () => {
    expect(hasRoom(MAX_SONGS - 1)).toBe(true);
    expect(hasRoom(MAX_SONGS)).toBe(false);
  });

  it('steps through the songs without wrapping', () => {
    expect(stepIndex(0, -1, 5)).toBe(0);
    expect(stepIndex(4, 1, 5)).toBe(4);
    expect(stepIndex(2, 1, 5)).toBe(3);
    expect(stepIndex(2, -1, 5)).toBe(1);
    expect(stepIndex(0, 1, 0)).toBe(0);
  });
});
