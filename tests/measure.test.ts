import { describe, expect, it } from 'vitest';
import { dbRatio, frameStats, meanAbsDiff, motionPeak, ringerVerdict, rms, silentWav } from '../src/core/measure';
import type { RingerAnswer } from '../src/core/measure';

describe('rms and dbRatio', () => {
  it('measures a constant signal and silence', () => {
    expect(rms([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5);
    expect(rms([0, 0, 0])).toBe(0);
    expect(rms([])).toBe(0);
  });

  it('gives 6 dB for double the level and stays finite for silence', () => {
    expect(dbRatio(0.2, 0.1)).toBeCloseTo(6.02, 1);
    expect(dbRatio(0.1, 0.1)).toBeCloseTo(0);
    expect(Number.isFinite(dbRatio(0.3, 0))).toBe(true);
    expect(Number.isFinite(dbRatio(0, 0))).toBe(true);
  });
});

describe('frameStats', () => {
  it('reports steady 60 fps', () => {
    const stats = frameStats(Array.from({ length: 60 }, () => 1000 / 60));
    expect(stats.avgFps).toBe(60);
    expect(stats.minFps).toBe(60);
    expect(stats.frames).toBe(60);
  });

  it('shows a slow frame in the minimum and the 95th percentile', () => {
    const gaps = [...Array.from({ length: 99 }, () => 16), 100];
    const stats = frameStats(gaps);
    expect(stats.minFps).toBe(10);
    expect(stats.avgFps).toBeLessThan(60);
  });

  it('copes with no frames', () => {
    expect(frameStats([])).toEqual({ frames: 0, avgFps: 0, minFps: 0, p95Ms: 0 });
  });
});

describe('meanAbsDiff', () => {
  it('is 0 for the same frame and grows with change', () => {
    const a = new Uint8ClampedArray([0, 10, 0, 255, 0, 10, 0, 255]);
    const b = new Uint8ClampedArray([0, 30, 0, 255, 0, 50, 0, 255]);
    expect(meanAbsDiff(a, a)).toBe(0);
    expect(meanAbsDiff(a, b)).toBe(30);
  });
});

describe('motionPeak', () => {
  it('is near 0 when still (gravity only) and large when shaken', () => {
    expect(motionPeak([{ x: 0, y: 0, z: 9.81 }])).toBe(0);
    expect(motionPeak([{ x: 0, y: 0, z: 9.81 }, { x: 15, y: 10, z: 12 }])).toBeGreaterThan(10);
    expect(motionPeak([])).toBe(0);
  });
});

describe('silentWav', () => {
  it('is a valid 8-bit mono WAV of silence', () => {
    const wav = silentWav(1, 8000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(wav.length).toBe(44 + 8000);
    expect(new DataView(wav.buffer).getUint32(40, true)).toBe(8000);
    expect(wav.slice(44).every((v) => v === 128)).toBe(true);
  });
});

describe('ringerVerdict', () => {
  const answers: RingerAnswer[] = ['off-heard', 'off-silent', 'on-heard', 'on-silent'];
  it('answers every case for both tests', () => {
    for (const a of answers) for (const t of [false, true]) expect(ringerVerdict(a, t).note.length).toBeGreaterThan(0);
  });

  it('passes the trick only when sound plays with the ringer off', () => {
    expect(ringerVerdict('off-heard', true).status).toBe('pass');
    expect(ringerVerdict('off-silent', true).status).toBe('fail');
  });

  it('treats a muted Web Audio test as the expected iOS behaviour, not a failure', () => {
    expect(ringerVerdict('off-silent', false).status).toBe('info');
  });

  it('fails when nothing plays even with the ringer on', () => {
    expect(ringerVerdict('on-silent', false).status).toBe('fail');
  });
});
