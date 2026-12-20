// The sound player: sound effects and looping music by key, all made in code.
// iOS rules this handles: audio starts only after a tap, and a phone call or lock can
// suspend the context, so it is woken on the next tap. The ringer switch is respected on
// purpose (D-31): on silent, the toy is silent, and the switch is a parent's instant mute.
import { MUSIC, type MusicKey } from '../core/music.ts';
import { SFX, type SfxKey } from '../core/sfx.ts';
import { scheduleVoices, type Stoppable } from './synth.ts';

export interface VoicePlayback {
  /** Resolves when the voice and its echo have finished (or after stop()). */
  ended: Promise<void>;
  stop(): void;
}

type SessionType = 'auto' | 'play-and-record';
interface SessionNavigator extends Navigator {
  audioSession?: { type: string };
}

export type SoundKey = SfxKey | MusicKey;

/** The master volume feels even across the slider when it follows a curve. */
function loudness(volume: number): number {
  return 0.9 * volume * volume;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private volume = 0.8;
  private musicOn = true;
  /** The song that should be playing, even if it can't start yet (before the first tap, or music is off). */
  private wanted: MusicKey | null = null;
  private playing: { key: MusicKey; loops: Stoppable[][]; timer: number; gain: GainNode } | null = null;

  get state(): AudioContextState | 'locked' {
    return this.ctx ? this.ctx.state : 'locked';
  }

  /** The live audio context, once a tap has unlocked it. */
  get context(): AudioContext | null {
    return this.ctx;
  }

  get musicKey(): MusicKey | null {
    return this.playing?.key ?? null;
  }

  setSettings(settings: { volume: number; musicOn: boolean }): void {
    this.volume = settings.volume;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(loudness(this.volume), this.ctx.currentTime, 0.02);
    if (settings.musicOn !== this.musicOn) {
      this.musicOn = settings.musicOn;
      if (!this.musicOn) this.cutMusic();
      else if (this.wanted) this.playMusic(this.wanted);
    }
  }

  /** Must run straight from a tap. Creates the audio and wakes it. */
  unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext();
      const compressor = ctx.createDynamicsCompressor();
      const master = ctx.createGain();
      master.gain.value = loudness(this.volume);
      const music = ctx.createGain();
      music.connect(master);
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.musicBus = music;
    }
    this.ensureRunning();
    if (this.wanted && !this.playing) this.playMusic(this.wanted);
  }

  /** Called on every tap: wakes the context if iOS put it to sleep. */
  ensureRunning(): void {
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
  }

  /**
   * The mic modules switch to 'play-and-record' while the mic is open, then back to 'auto' (which follows the
   * ringer switch). While the mic is open iOS plays sound whatever the switch says. Page-wide on iOS 16.4+, absent before.
   */
  setSession(type: SessionType): void {
    const nav = navigator as SessionNavigator;
    if (nav.audioSession && nav.audioSession.type !== type) nav.audioSession.type = type;
  }

  play(key: SfxKey): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (ctx.state !== 'running') void ctx.resume();
    scheduleVoices(ctx, this.master, SFX[key], ctx.currentTime + 0.02);
  }

  /** Turns a recording into sound the engine can play. Rejects if the device cannot read the format. */
  async decode(blob: Blob): Promise<AudioBuffer> {
    if (!this.ctx) throw new Error('Audio is not unlocked yet');
    return this.ctx.decodeAudioData(await blob.arrayBuffer());
  }

  /** Plays a recorded voice with a sparkly echo, and a twinkle at each time in `sparkles` (seconds from the start). */
  playVoice(buffer: AudioBuffer, sparkles: number[], gain = 1): VoicePlayback {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return { ended: Promise.resolve(), stop: () => undefined };
    if (ctx.state !== 'running') void ctx.resume();
    const at = ctx.currentTime + 0.05;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const dry = ctx.createGain();
    dry.gain.value = 0.9;
    // The echo: a short delay that feeds back on itself, softened so each repeat is duller and quieter.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.22;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 4000;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    // The recording is quiet (the mic is raw), so it is raised to a comfortable level before the dry sound and the echo.
    const level = ctx.createGain();
    level.gain.value = gain;
    // A limiter after the gain lets the recording be much louder without harsh clipping on the loud moments.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    source.connect(level).connect(limiter);
    limiter.connect(dry).connect(master);
    limiter.connect(delay);
    delay.connect(soften).connect(feedback).connect(delay);
    soften.connect(wet).connect(master);
    source.start(at);
    const glitter = SFX['sfx.twinkle'].map((v) => ({ ...v, gain: v.gain * 0.55 }));
    const stops: Stoppable[] = [source];
    for (const t of sparkles) stops.push(...scheduleVoices(ctx, master, glitter, at + t));
    let finish: () => void = () => undefined;
    const ended = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const tail = window.setTimeout(finish, (buffer.duration + 1.1) * 1000 + 100);
    return {
      ended,
      stop: () => {
        window.clearTimeout(tail);
        for (const s of stops) s.stop();
        level.disconnect();
        dry.disconnect();
        wet.disconnect();
        finish();
      },
    };
  }

  /** Starts a looping song. Playing the song that is already playing carries on without a restart. */
  playMusic(key: MusicKey): void {
    this.wanted = key;
    if (!this.musicOn || !this.ctx || !this.musicBus) return;
    if (this.playing?.key === key) return;
    this.cutMusic();
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.connect(this.musicBus);
    const song = MUSIC[key];
    const state = { key, loops: [] as Stoppable[][], timer: 0, gain };
    this.playing = state;
    let at = ctx.currentTime + 0.05;
    const queue = (): void => {
      state.loops.push(scheduleVoices(ctx, gain, song.voices, at));
      if (state.loops.length > 2) state.loops.shift();
      at += song.length;
      // Queue the next loop a second before this one ends.
      state.timer = window.setTimeout(queue, Math.max(200, (at - ctx.currentTime - 1) * 1000));
    };
    queue();
  }

  stopMusic(): void {
    this.wanted = null;
    this.cutMusic(true);
  }

  /**
   * Silences everything the moment the app is hidden (Home, lock, another app). The notes of a song are
   * scheduled up to about 23 seconds ahead, so they have to be cut, not just left to run out. The song that
   * was playing is remembered, and comes back on the next tap.
   */
  pause(): void {
    this.cutMusic(true);
    this.setSession('auto');
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  /** Called when the app is visible again. iOS may need a tap before sound can restart; the next tap does it. */
  resume(): void {
    if (!this.ctx) return;
    this.ensureRunning();
    if (this.wanted && !this.playing) this.playMusic(this.wanted);
  }

  /** Lowers the music for a moment so a sound effect can be heard over it. */
  duckMusic(seconds: number): void {
    const ctx = this.ctx;
    const gain = this.playing?.gain;
    if (!ctx || !gain) return;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0.35, ctx.currentTime, 0.03);
    gain.gain.setTargetAtTime(1, ctx.currentTime + seconds, 0.25);
  }

  /** Ends the song. A short fade by default; `now` cuts it at once (used when the app is hidden, where timers may not run). */
  private cutMusic(now = false): void {
    const p = this.playing;
    const ctx = this.ctx;
    if (!p || !ctx) return;
    this.playing = null;
    window.clearTimeout(p.timer);
    const finish = (): void => {
      for (const loop of p.loops) for (const s of loop) s.stop();
      p.gain.disconnect();
    };
    if (now) {
      p.gain.gain.cancelScheduledValues(ctx.currentTime);
      p.gain.gain.value = 0;
      finish();
      return;
    }
    p.gain.gain.cancelScheduledValues(ctx.currentTime);
    p.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    window.setTimeout(finish, 400);
  }
}
