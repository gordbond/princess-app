// The music, as note data. A song is a set of voices over one loop, built from a chord
// progression, a bass line, a melody and a little rhythm. Whimsical on purpose: a music
// box for the castle and bouncy chiptune for dancing.
import { hz, type Voice } from './sfx.ts';

export const MUSIC_KEYS = ['music.title', 'music.dance.1', 'music.dance.2', 'music.dance.3'] as const;
export type MusicKey = (typeof MUSIC_KEYS)[number];

export interface Song {
  /** Length of one loop in seconds. */
  length: number;
  voices: Voice[];
}

interface Chord {
  /** Bass note as a MIDI number. */
  root: number;
  minor: boolean;
}

const BARS = 8;
const STEPS = 8; // eighth notes in a 4/4 bar

const MAJOR_PENT = [0, 2, 4, 7, 9];
const MINOR_PENT = [0, 3, 5, 7, 10];

function stepSeconds(bpm: number): number {
  return 60 / bpm / 2;
}

/** The castle theme: a music box arpeggio over a slow bass. */
function titleSong(): Song {
  const bpm = 84;
  const step = stepSeconds(bpm);
  const chords: Chord[] = [
    { root: 48, minor: false },
    { root: 45, minor: true },
    { root: 41, minor: false },
    { root: 43, minor: false },
  ];
  const pattern = [0, 1, 2, 3, 2, 3, 2, 1];
  const voices: Voice[] = [];
  for (let bar = 0; bar < BARS; bar += 1) {
    const chord = chords[bar % 4] as Chord;
    const base = chord.root + 24;
    const tones = [base, base + (chord.minor ? 3 : 4), base + 7, base + 12];
    const t0 = bar * STEPS * step;
    voices.push({ wave: 'triangle', t: t0, dur: STEPS * step * 0.95, f0: hz(chord.root), gain: 0.2 });
    pattern.forEach((p, i) => voices.push({ wave: 'bell', t: t0 + i * step, dur: step * 3, f0: hz(tones[p] as number), gain: 0.26 }));
    if (bar % 4 === 3) voices.push({ wave: 'bell', t: t0 + 7 * step, dur: step * 4, f0: hz(base + 24), gain: 0.14 });
  }
  return { length: BARS * STEPS * step, voices };
}

interface DanceSpec {
  bpm: number;
  chords: Chord[];
  /** The scale root for the melody, as a MIDI number, and whether it is the minor pentatonic. */
  key: number;
  minor: boolean;
  /** Four bars of eight steps; each entry is a scale degree (0 to 9) or -1 for a rest. */
  motif: number[][];
}

function danceSong(spec: DanceSpec): Song {
  const step = stepSeconds(spec.bpm);
  const scale = spec.minor ? MINOR_PENT : MAJOR_PENT;
  const voices: Voice[] = [];
  for (let bar = 0; bar < BARS; bar += 1) {
    const chord = spec.chords[bar % spec.chords.length] as Chord;
    const t0 = bar * STEPS * step;
    for (let i = 0; i < STEPS; i += 1) {
      const t = t0 + i * step;
      if (i % 2 === 0) voices.push({ wave: 'sine', t, dur: 0.14, f0: 150, f1: 45, gain: 0.45 });
      else voices.push({ wave: 'noise', t, dur: 0.05, f0: 0, gain: 0.1, attack: 0.002, filter: { type: 'highpass', f0: 7000 } });
      if (i % 4 === 0) voices.push({ wave: 'square', t, dur: step * 3.6, f0: hz(chord.root), gain: 0.1 });
      const degree = (spec.motif[bar % 4] as number[])[i] as number;
      if (degree >= 0) {
        const midi = spec.key + 12 * Math.floor(degree / 5) + (scale[degree % 5] as number);
        voices.push({ wave: 'square', t, dur: step * 1.8, f0: hz(midi), gain: 0.085 });
        voices.push({ wave: 'bell', t, dur: step * 2.5, f0: hz(midi + 12), gain: 0.14 });
      }
    }
  }
  return { length: BARS * STEPS * step, voices };
}

export const MUSIC: Record<MusicKey, Song> = {
  'music.title': titleSong(),
  'music.dance.1': danceSong({
    bpm: 120,
    key: 72,
    minor: false,
    chords: [{ root: 48, minor: false }, { root: 43, minor: false }, { root: 45, minor: true }, { root: 41, minor: false }],
    motif: [[5, -1, 6, -1, 7, 6, 5, -1], [4, -1, 5, -1, 6, 5, 4, -1], [2, -1, 4, -1, 5, 4, 2, -1], [3, 2, 3, 4, 2, -1, 0, -1]],
  }),
  'music.dance.2': danceSong({
    bpm: 132,
    key: 65,
    minor: false,
    chords: [{ root: 41, minor: false }, { root: 48, minor: false }, { root: 38, minor: true }, { root: 46, minor: false }],
    motif: [[4, 5, 6, 5, 4, -1, 2, -1], [6, 7, 8, 7, 6, -1, 4, -1], [5, 6, 7, 6, 5, -1, 2, -1], [4, -1, 2, -1, 0, -1, -1, -1]],
  }),
  'music.dance.3': danceSong({
    bpm: 108,
    key: 69,
    minor: true,
    chords: [{ root: 45, minor: true }, { root: 41, minor: false }, { root: 48, minor: false }, { root: 43, minor: false }],
    motif: [[0, -1, 2, 3, 2, -1, 0, -1], [1, -1, 3, 4, 3, -1, 1, -1], [2, -1, 4, 5, 4, -1, 2, -1], [3, 2, 1, -1, 0, -1, -1, -1]],
  }),
};

export const DANCE_LOOPS: MusicKey[] = ['music.dance.1', 'music.dance.2', 'music.dance.3'];
