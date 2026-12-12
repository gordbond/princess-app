// Every sound effect as data: a list of "voices" (a tone or a burst of noise with a
// shape over time). The browser turns voices into sound; here they are only numbers,
// so they are tested on the Mac. The style is whimsical: bells, glitter and wind chimes.
import { mulberry32 } from './particles.ts';

export type Wave = 'square' | 'triangle' | 'sine' | 'saw' | 'bell' | 'noise';

export interface Voice {
  wave: Wave;
  /** Start time in seconds from the start of the sound. */
  t: number;
  /** Length in seconds. */
  dur: number;
  /** Pitch in Hz at the start (ignored for noise). */
  f0: number;
  /** Pitch in Hz at the end, if it slides. */
  f1?: number;
  /** Loudness from 0 to 1, before the master volume. */
  gain: number;
  /** Seconds to fade in. Defaults to a few milliseconds. */
  attack?: number;
  /** For noise: how it is coloured, with an optional sweep. */
  filter?: { type: 'lowpass' | 'highpass' | 'bandpass'; f0: number; f1?: number; q?: number };
}

export const SFX_KEYS = [
  'sfx.door',
  'sfx.freeze_sting',
  'sfx.ice_fill',
  'sfx.reward_burst',
  'sfx.applause',
  'sfx.wind',
  'sfx.jingle',
  'sfx.whoosh',
  'sfx.twinkle',
  'sfx.heart_1',
  'sfx.heart_2',
  'sfx.heart_3',
  'sfx.heart_4',
  'sfx.heart_5',
  'sfx.fanfare',
  'sfx.shutter',
] as const;

export type SfxKey = (typeof SFX_KEYS)[number];

export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

const bell = (t: number, midi: number, dur: number, gain: number): Voice => ({ wave: 'bell', t, dur, f0: hz(midi), gain });
const hiss = (t: number, dur: number, gain: number, filter: NonNullable<Voice['filter']>, attack?: number): Voice => ({
  wave: 'noise',
  t,
  dur,
  f0: 0,
  gain,
  filter,
  ...(attack !== undefined ? { attack } : {}),
});

function glitter(count: number, start: number, gap: number, seed: number, gain: number): Voice[] {
  const rand = mulberry32(seed);
  const notes = [96, 98, 100, 103, 105, 108];
  return Array.from({ length: count }, (_, i) => bell(start + i * gap + rand() * gap * 0.4, notes[Math.floor(rand() * notes.length)] as number, 0.5, gain));
}

function applause(): Voice[] {
  const rand = mulberry32(21);
  const voices: Voice[] = [hiss(0, 2.4, 0.13, { type: 'bandpass', f0: 2600, q: 0.6 }, 0.3)];
  for (let i = 0; i < 60; i += 1) {
    const t = rand() * 2.1;
    const swell = Math.sin((Math.PI * t) / 2.3);
    voices.push(hiss(t, 0.025 + rand() * 0.02, 0.22 + 0.26 * swell, { type: 'bandpass', f0: 1500 + rand() * 2500, q: 0.8 }, 0.002));
  }
  return voices;
}

function iceFill(): Voice[] {
  const rand = mulberry32(5);
  const voices: Voice[] = [{ wave: 'sine', t: 0, dur: 1.3, f0: 900, f1: 2200, gain: 0.1, attack: 0.1 }];
  for (let i = 0; i < 28; i += 1) {
    voices.push(hiss(i * 0.04 + rand() * 0.03, 0.02, 0.3, { type: 'highpass', f0: 4000 + rand() * 4000 }, 0.001));
  }
  voices.push(hiss(0, 1.3, 0.08, { type: 'highpass', f0: 6000, f1: 9000 }, 0.2));
  return voices;
}

function jingle(): Voice[] {
  const rand = mulberry32(8);
  const voices: Voice[] = [];
  for (let i = 0; i < 9; i += 1) {
    const f = 3000 + rand() * 1800;
    voices.push({ wave: 'sine', t: i * 0.07 + rand() * 0.02, dur: 0.3, f0: f, gain: 0.16 });
    voices.push({ wave: 'sine', t: i * 0.07 + rand() * 0.02, dur: 0.2, f0: f * 1.5, gain: 0.07 });
  }
  return voices;
}

const heart = (n: number, midi: number): Voice[] => [
  { wave: 'sine', t: 0, dur: 0.06, f0: 500, f1: 1400, gain: 0.18 },
  bell(0.03, midi, 0.7, 0.4),
  bell(0.06, midi + 12, 0.4, 0.14 + n * 0.015),
];

export const SFX: Record<SfxKey, Voice[]> = {
  'sfx.door': [bell(0, 81, 0.5, 0.4), bell(0.09, 88, 0.7, 0.4), hiss(0, 0.25, 0.05, { type: 'bandpass', f0: 1200, f1: 3000 }, 0.05)],
  'sfx.freeze_sting': [
    bell(0, 96, 1.4, 0.3),
    bell(0.04, 100, 1.4, 0.26),
    bell(0.08, 103, 1.4, 0.24),
    bell(0.12, 105, 1.4, 0.2),
    { wave: 'sine', t: 0, dur: 0.5, f0: 392, f1: 98, gain: 0.25 },
    hiss(0, 0.4, 0.14, { type: 'highpass', f0: 9000, f1: 3000 }, 0.01),
  ],
  'sfx.ice_fill': iceFill(),
  'sfx.reward_burst': [
    ...[72, 76, 79, 84, 88, 91].map((m, i) => bell(i * 0.06, m, 0.6, 0.34)),
    { wave: 'sine', t: 0, dur: 0.4, f0: 500, f1: 2400, gain: 0.1 },
    ...glitter(8, 0.35, 0.05, 3, 0.16),
  ],
  'sfx.applause': applause(),
  'sfx.wind': [
    hiss(0, 2.6, 0.5, { type: 'lowpass', f0: 350, f1: 1300, q: 1.2 }, 1),
    hiss(0.3, 2.3, 0.22, { type: 'bandpass', f0: 800, f1: 400, q: 2 }, 0.8),
  ],
  'sfx.jingle': jingle(),
  'sfx.whoosh': [hiss(0, 0.7, 0.45, { type: 'bandpass', f0: 300, f1: 4200, q: 1.5 }, 0.15), hiss(0.1, 0.5, 0.2, { type: 'highpass', f0: 3000, f1: 7000 }, 0.1)],
  'sfx.twinkle': [96, 100, 103, 108].map((m, i) => bell(i * 0.07, m, 0.45, 0.22)),
  'sfx.heart_1': heart(1, 84),
  'sfx.heart_2': heart(2, 86),
  'sfx.heart_3': heart(3, 88),
  'sfx.heart_4': heart(4, 91),
  'sfx.heart_5': heart(5, 93),
  'sfx.fanfare': [
    ...[72, 76, 79, 84].map((m, i) => ({ wave: 'square' as const, t: i * 0.16, dur: 0.22, f0: hz(m), gain: 0.12 })),
    ...[72, 76, 79, 84].map((m, i) => bell(i * 0.16, m + 12, 0.5, 0.3)),
    ...[72, 79, 84, 88].map((m) => bell(0.7, m, 1.4, 0.28)),
    { wave: 'triangle', t: 0.7, dur: 1.3, f0: hz(48), gain: 0.3 },
    ...glitter(10, 0.8, 0.09, 12, 0.16),
  ],
  'sfx.shutter': [hiss(0, 0.03, 0.35, { type: 'highpass', f0: 3000 }, 0.001), hiss(0.07, 0.04, 0.3, { type: 'highpass', f0: 2000 }, 0.001), bell(0.1, 96, 0.25, 0.2)],
};

/** How long a sound lasts, in seconds. */
export function soundLength(voices: Voice[]): number {
  return voices.reduce((end, v) => Math.max(end, v.t + v.dur), 0);
}
