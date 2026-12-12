// The sound player: sound effects and looping music by key, all made in code.
// iOS rules this handles: audio starts only after a tap, the ringer switch mutes
// Web Audio unless a silent media element is playing (measured in M0), and a phone
// call or lock can suspend the context, so it is woken on the next tap.
import { silentWav } from '../core/measure.ts';
import { MUSIC, type MusicKey } from '../core/music.ts';
import { SFX, type SfxKey } from '../core/sfx.ts';
import { scheduleVoices, type Stoppable } from './synth.ts';

type SessionType = 'auto' | 'playback' | 'play-and-record';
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
  private media: HTMLAudioElement | null = null;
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

  /** Must run straight from a tap. Creates the audio, wakes it, and starts the silent media channel. */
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

  /** Called on every tap: wakes the context and the silent media channel if iOS put them to sleep. */
  ensureRunning(): void {
    if (!this.ctx) return;
    this.setSession('playback');
    if (this.ctx.state !== 'running') void this.ctx.resume();
    if (!this.media) {
      const url = URL.createObjectURL(new Blob([silentWav(1) as BlobPart], { type: 'audio/wav' }));
      const media = new Audio(url);
      media.loop = true;
      this.media = media;
    }
    if (this.media.paused) this.media.play().catch(() => undefined);
  }

  /** The mic modules switch to 'play-and-record' while the mic is open, then back. Page-wide on iOS 16.4+, absent before. */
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
   * Silences everything the moment the app is hidden (Home, lock, another app). The silent media loop that
   * keeps sound working with the ringer off also tells iOS that audio is playing, so without this the music
   * would carry on, and the notes already scheduled for the rest of the loop would still sound. The song that
   * was playing is remembered, and comes back on the next tap.
   */
  pause(): void {
    this.cutMusic(true);
    this.media?.pause();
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
