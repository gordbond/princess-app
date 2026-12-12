// Make It Snow: how loud blowing is, how hard a shake is, and how the snow globe
// storm follows them. No screen needed here, so it is all tested on the Mac.

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Decibels above the room's quiet level where the snow starts, and where it is at full storm. */
export const QUIET_DB = 2;
export const LOUD_DB = 18;
/** The storm grows faster than the decibels at first, so a gentle blow already shows clearly. */
const RESPONSE_CURVE = 0.7;
/** While the app's own wind sound plays, the mic hears it, so the bar is raised by this much. */
export const SELF_PENALTY_DB = 12;
/** The mic level is the loudest of the last few readings, because breath on a mic is gusty. */
const RECENT_READINGS = 5;
/** The mic is very quiet with its processing off (the room reads about 0.0001), so the quiet level never goes below this. */
export const BASELINE_FLOOR = 0.0005;

export function intensityFromDb(db: number): number {
  return clamp01((db - QUIET_DB) / (LOUD_DB - QUIET_DB)) ** RESPONSE_CURVE;
}

/**
 * Turns mic loudness (RMS, 0 to 1) into a storm from 0 to 1, measured against the
 * room's own quiet level instead of fixed numbers, because the level on a phone is
 * tiny and varies from room to room. The quiet level drops fast and only follows the
 * room's own slow changes (within 3 dB), so a gentle blow that lasts a few seconds is
 * never absorbed into it.
 */
export class MicLevel {
  private baseline: number | null = null;
  private recent: number[] = [];

  /** `selfPlaying` is true while this app is playing its own sound that the mic can hear. */
  update(rms: number, selfPlaying = false): number {
    const reading = Number.isFinite(rms) ? Math.max(0, rms) : 0;
    this.recent.push(reading);
    if (this.recent.length > RECENT_READINGS) this.recent.shift();
    const level = Math.max(...this.recent);
    if (this.baseline === null) this.baseline = Math.max(level, BASELINE_FLOOR);
    const db = 20 * Math.log10(Math.max(level, BASELINE_FLOOR * 0.1) / this.baseline);
    if (level < this.baseline) this.baseline += (level - this.baseline) * 0.15;
    else if (db < 3) this.baseline += (level - this.baseline) * 0.01;
    this.baseline = Math.max(this.baseline, BASELINE_FLOOR);
    return intensityFromDb(db - (selfPlaying ? SELF_PENALTY_DB : 0));
  }
}

export const WIND_ON = 0.45;
export const WIND_OFF = 0.2;
export const WIND_SUSTAIN_S = 2.8;
export const WIND_STRONG = 0.7;

/**
 * Decides when to play the wind sound. It plays when the blowing crosses WIND_ON, then
 * waits until the blowing has dropped below WIND_OFF before it plays again, so a sound
 * that stays loud (including the speaker's own wind) cannot set itself off in a loop.
 * A long, strong blow plays it again after WIND_SUSTAIN_S seconds.
 */
export class WindGate {
  private armed = true;
  private last = -Infinity;

  update(raw: number, now: number): boolean {
    if (raw < WIND_OFF) this.armed = true;
    const sustained = now - this.last >= WIND_SUSTAIN_S && raw >= WIND_STRONG;
    if (raw >= WIND_ON && (this.armed || sustained)) {
      this.armed = false;
      this.last = now;
      return true;
    }
    return false;
  }
}

/** Gravity in m/s^2: a still phone reads this, so a shake is how far the reading strays from it. */
const GRAVITY = 9.81;
export const JINGLE_DEVIATION = 5;
export const JINGLE_GAP_S = 0.35;

export class ShakeMeter {
  private energy = 0;
  private lastJingle = -Infinity;
  private lastReading = -Infinity;

  /** Feed one motion reading (acceleration including gravity). Returns true when a shake stroke should jingle. */
  update(x: number, y: number, z: number, now: number): boolean {
    const dev = Math.abs(Math.sqrt(x * x + y * y + z * z) - GRAVITY);
    if (!Number.isFinite(dev)) return false;
    this.energy = this.energy * 0.85 + dev * 0.15;
    this.lastReading = now;
    if (dev >= JINGLE_DEVIATION && now - this.lastJingle >= JINGLE_GAP_S) {
      this.lastJingle = now;
      return true;
    }
    return false;
  }

  /** The storm the shaking asks for, 0 to 1. It is 0 when the readings have stopped. */
  level(now: number): number {
    if (now - this.lastReading > 0.4) return 0;
    return clamp01((this.energy - 1) / 5);
  }
}

/** The storm on screen: it builds quickly and calms slowly (about 2.5 seconds). */
export class Storm {
  level = 0;

  update(target: number, dt: number): number {
    const goal = clamp01(target);
    if (goal > this.level) this.level += (goal - this.level) * Math.min(1, dt * 8);
    else this.level = Math.max(goal, this.level - dt * 0.4);
    return this.level;
  }
}

export const METER_BLOCKS = 10;

/** How many of the 10 meter blocks are lit. Quiet is 0 and a full storm is 10. */
export function litBlocks(level: number): number {
  return Math.round(clamp01(level) * METER_BLOCKS);
}
