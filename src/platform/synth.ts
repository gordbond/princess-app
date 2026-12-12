// Turns voices (plain data from core/sfx.ts) into sound. It works on any audio context,
// the live one or an offline one used by the tests to render a sound without playing it.
import type { Voice } from '../core/sfx.ts';

export interface Stoppable {
  stop(when?: number): void;
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < data.length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      data[i] = ((seed >>> 8) / 8388608) - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

const OSC_TYPE: Record<'square' | 'triangle' | 'sine' | 'saw', OscillatorType> = { square: 'square', triangle: 'triangle', sine: 'sine', saw: 'sawtooth' };

/** Bell tones: a fundamental with two bright partials that die away faster. */
const BELL_PARTIALS: [ratio: number, gain: number, life: number][] = [
  [1, 1, 1],
  [2.01, 0.35, 0.5],
  [3.99, 0.12, 0.3],
];

function envelope(ctx: BaseAudioContext, dest: AudioNode, start: number, dur: number, gain: number, attack: number): GainNode {
  const node = ctx.createGain();
  const peak = Math.max(0.0002, gain);
  const rise = Math.min(attack, dur * 0.9);
  node.gain.setValueAtTime(0.0001, start);
  node.gain.exponentialRampToValueAtTime(peak, start + rise);
  node.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  node.connect(dest);
  return node;
}

function tone(ctx: BaseAudioContext, dest: AudioNode, type: OscillatorType, v: Voice, start: number, ratio: number, gain: number, life: number, sink: Stoppable[]): void {
  const dur = v.dur * life;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(v.f0 * ratio, start);
  if (v.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(v.f1 * ratio, start + dur);
  osc.connect(envelope(ctx, dest, start, dur, gain, v.attack ?? 0.005));
  osc.start(start);
  osc.stop(start + dur + 0.05);
  sink.push(osc);
}

/** Schedules every voice to start `at` seconds on the context's clock. Returns what to stop to cut the sound short. */
export function scheduleVoices(ctx: BaseAudioContext, dest: AudioNode, voices: Voice[], at: number): Stoppable[] {
  const sink: Stoppable[] = [];
  for (const v of voices) {
    const start = at + v.t;
    if (v.wave === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer(ctx);
      source.loop = true;
      const f = v.filter;
      const filter = ctx.createBiquadFilter();
      filter.type = f?.type ?? 'bandpass';
      filter.Q.value = f?.q ?? 0.7;
      filter.frequency.setValueAtTime(f?.f0 ?? 1000, start);
      if (f?.f1 !== undefined) filter.frequency.exponentialRampToValueAtTime(f.f1, start + v.dur);
      source.connect(filter);
      filter.connect(envelope(ctx, dest, start, v.dur, v.gain, v.attack ?? 0.005));
      source.start(start, (start * 7.3) % 1.5);
      source.stop(start + v.dur + 0.05);
      sink.push(source);
    } else if (v.wave === 'bell') {
      for (const [ratio, gain, life] of BELL_PARTIALS) tone(ctx, dest, 'sine', v, start, ratio, v.gain * gain, life, sink);
    } else {
      tone(ctx, dest, OSC_TYPE[v.wave], v, start, 1, v.gain, 1, sink);
    }
  }
  return sink;
}
