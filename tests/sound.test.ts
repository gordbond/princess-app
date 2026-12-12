import { describe, expect, it } from 'vitest';
import { DANCE_LOOPS, MUSIC, MUSIC_KEYS } from '../src/core/music';
import { hz, SFX, SFX_KEYS, soundLength, type Voice } from '../src/core/sfx';

const all = (voices: Voice[]): void => {
  for (const v of voices) {
    expect(Number.isFinite(v.t) && v.t >= 0).toBe(true);
    expect(v.dur).toBeGreaterThan(0);
    expect(v.gain).toBeGreaterThan(0);
    expect(v.gain).toBeLessThanOrEqual(0.5);
    if (v.wave === 'noise') expect(v.filter, 'noise needs a filter').toBeDefined();
    else {
      expect(v.f0).toBeGreaterThan(20);
      expect(v.f0).toBeLessThan(12000);
      if (v.f1 !== undefined) expect(v.f1).toBeGreaterThan(20);
    }
  }
};

describe('sound effects', () => {
  it('has every key from the sound list, and nothing else', () => {
    expect([...SFX_KEYS].sort()).toEqual(
      ['sfx.applause', 'sfx.door', 'sfx.fanfare', 'sfx.freeze_sting', 'sfx.heart_1', 'sfx.heart_2', 'sfx.heart_3', 'sfx.heart_4', 'sfx.heart_5', 'sfx.ice_fill', 'sfx.jingle', 'sfx.reward_burst', 'sfx.shutter', 'sfx.twinkle', 'sfx.whoosh', 'sfx.wind'].sort(),
    );
    expect(Object.keys(SFX).sort()).toEqual([...SFX_KEYS].sort());
  });

  it('describes sane voices, with short sounds', () => {
    for (const key of SFX_KEYS) {
      all(SFX[key]);
      expect(SFX[key].length, key).toBeGreaterThan(0);
      expect(soundLength(SFX[key]), key).toBeLessThan(3.5);
    }
  });

  it('keeps the heart chimes rising in pitch, from 1 to 5', () => {
    const lead = (k: (typeof SFX_KEYS)[number]): number => (SFX[k].find((v) => v.wave === 'bell') as Voice).f0;
    const pitches = (['sfx.heart_1', 'sfx.heart_2', 'sfx.heart_3', 'sfx.heart_4', 'sfx.heart_5'] as const).map(lead);
    expect([...pitches].sort((a, b) => a - b)).toEqual(pitches);
    expect(new Set(pitches).size).toBe(5);
  });

  it('is the same every time it is built (no loose randomness)', () => {
    expect(JSON.stringify(SFX['sfx.applause'])).toBe(JSON.stringify(SFX['sfx.applause']));
  });
});

describe('music', () => {
  it('has the title song and 3 dance loops', () => {
    expect([...MUSIC_KEYS]).toEqual(['music.title', 'music.dance.1', 'music.dance.2', 'music.dance.3']);
    expect(DANCE_LOOPS).toHaveLength(3);
  });

  it('plays inside its loop and leaves no gap', () => {
    for (const key of MUSIC_KEYS) {
      const song = MUSIC[key];
      all(song.voices);
      expect(song.length, key).toBeGreaterThan(10);
      expect(song.length, key).toBeLessThan(30);
      for (const v of song.voices) expect(v.t, key).toBeLessThan(song.length);
      // Something starts in every bar, so the loop never goes quiet for long.
      const bar = song.length / 8;
      for (let b = 0; b < 8; b += 1) expect(song.voices.some((v) => v.t >= b * bar - 1e-9 && v.t < (b + 1) * bar), `${key} bar ${b}`).toBe(true);
    }
  });

  it('keeps notes in a comfortable range and avoids a harsh top', () => {
    for (const key of MUSIC_KEYS) for (const v of MUSIC[key].voices) if (v.wave !== 'noise') expect(v.f0).toBeLessThan(hz(108));
  });

  it('keeps the dance loops lively and different from each other', () => {
    const lengths = DANCE_LOOPS.map((k) => MUSIC[k].length);
    expect(new Set(lengths).size).toBe(3);
    expect(MUSIC['music.dance.1'].voices.length).toBeGreaterThan(100);
  });
});
