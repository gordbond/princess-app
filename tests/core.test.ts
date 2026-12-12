import { describe, expect, it } from 'vitest';
import { computeStage, STAGE_H, STAGE_W } from '../src/core/layout';
import { HOLD_MS, HoldGate } from '../src/core/hold';
import { auroraY, makeSnow, makeStars, mulberry32, stepSnow } from '../src/core/particles';
import { DEFAULT_SETTINGS, NAME_MAX, normalizeSettings, sanitizeName } from '../src/core/settings';

describe('computeStage', () => {
  it('fits an iPhone and keeps each cell a whole number of device pixels', () => {
    const box = computeStage(393, 852, 3);
    expect(box.width).toBeLessThanOrEqual(393);
    expect(box.height).toBeLessThanOrEqual(852);
    expect(Math.round(box.k * 3)).toBeCloseTo(box.k * 3, 6);
    expect(box.left).toBeCloseTo((393 - box.width) / 2);
    expect(box.top).toBeCloseTo((852 - box.height) / 2);
  });

  it('is limited by the height on a short phone', () => {
    const box = computeStage(375, 667, 2);
    expect(box.height).toBeLessThanOrEqual(667);
    expect(box.width).toBeLessThan(375);
  });

  it('is limited by the height on an iPad turned sideways, and stays centred', () => {
    const box = computeStage(1180, 820, 2);
    expect(box.height).toBeLessThanOrEqual(820);
    expect(box.left).toBeGreaterThan(300);
  });

  it('never gives a cell smaller than one device pixel, even in a tiny window', () => {
    const box = computeStage(50, 50, 1);
    expect(box.k).toBeGreaterThanOrEqual(1);
    expect(STAGE_W * STAGE_H).toBeGreaterThan(0);
  });
});

describe('HoldGate', () => {
  it('does nothing for a tap', () => {
    const gate = new HoldGate();
    gate.press(1000);
    expect(gate.done(1100)).toBe(false);
    gate.release();
    expect(gate.progress(5000)).toBe(0);
  });

  it('opens after the full hold', () => {
    const gate = new HoldGate();
    gate.press(1000);
    expect(gate.progress(1000 + HOLD_MS / 2)).toBeCloseTo(0.5);
    expect(gate.done(1000 + HOLD_MS - 1)).toBe(false);
    expect(gate.done(1000 + HOLD_MS)).toBe(true);
  });

  it('starts again if the finger lifts part way', () => {
    const gate = new HoldGate();
    gate.press(0);
    gate.release();
    gate.press(2500);
    expect(gate.done(3000)).toBe(false);
    expect(gate.done(2500 + HOLD_MS)).toBe(true);
  });

  it('is 3 seconds', () => {
    expect(HOLD_MS).toBe(3000);
  });
});

describe('snow, stars and aurora', () => {
  it('is repeatable for a seed', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(makeSnow(5, 90, 195, 1)).toEqual(makeSnow(5, 90, 195, 1));
  });

  it('keeps every flake on the stage while it falls, wraps, and drifts', () => {
    const flakes = makeSnow(60, 90, 195, 3);
    for (let i = 0; i < 2000; i += 1) {
      stepSnow(flakes, 1 / 30, 90, 195, i / 30);
      for (const f of flakes) {
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.x).toBeLessThan(90);
        expect(f.y).toBeGreaterThanOrEqual(0);
        expect(f.y).toBeLessThan(195);
      }
    }
  });

  it('puts stars in the sky only, and moves the aurora in whole, blocky steps', () => {
    for (const s of makeStars(40, 90, 68, 9)) expect(s.y).toBeLessThan(68);
    expect(auroraY(4, 0, 25, 8)).toBe(auroraY(5, 0, 25, 8));
    expect(Number.isInteger(auroraY(11, 2.3, 25, 8))).toBe(true);
  });
});

describe('settings', () => {
  it('cleans a name and drops markup', () => {
    expect(sanitizeName('  Ava   Rose ')).toBe('Ava Rose');
    expect(sanitizeName("Mia’s")).toBe("Mia's");
    for (const attack of ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '"><svg onload=1>', 'javascript:alert(1)']) {
      expect(sanitizeName(attack), attack).not.toMatch(/[<>"=():]/);
    }
    expect(sanitizeName('a'.repeat(100))).toHaveLength(NAME_MAX);
    expect(sanitizeName('Big \u{1F43E}paw')).toBe('Big paw');
    expect(sanitizeName(42)).toBe('');
  });

  it('turns bad stored data into defaults', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ name: 5, volume: 'loud', musicOn: 'yes', sessionMinutes: 7 })).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ volume: 9 }).volume).toBe(1);
    expect(normalizeSettings({ volume: -1 }).volume).toBe(0);
    expect(normalizeSettings({ volume: Number.NaN }).volume).toBe(DEFAULT_SETTINGS.volume);
  });

  it('keeps good values', () => {
    const s = normalizeSettings({ name: 'Ava', volume: 0.5, musicOn: false, sessionMinutes: 10 });
    expect(s).toEqual({ name: 'Ava', volume: 0.5, musicOn: false, sessionMinutes: 10 });
  });
});
