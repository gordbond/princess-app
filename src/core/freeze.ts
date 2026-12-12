// Freeze Dance: the rounds. She dances while the music plays; the music stops with an icy chime
// and FREEZE! appears; she holds still while ice fills in from the edges; she always gets a reward.
// Nothing here can fail: moving only slows the ice, and every round earns at least one snowflake.

export const DANCE_MIN_S = 6;
export const DANCE_MAX_S = 12;
/** How long the freeze lasts. */
export const HOLD_S = 5;
/** A moment at the start of the freeze to stop moving, which does not count against her. */
export const GRACE_S = 0.8;
export const REWARD_S = 2.6;
export const MAX_FLAKES = 5;

export type Phase = 'dance' | 'freeze' | 'reward';
export type RoundEvent = 'freeze' | 'reward' | 'dance' | null;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export class FreezeRound {
  phase: Phase = 'dance';
  /** Seconds spent in this phase. */
  time = 0;
  /** How long this round's dance lasts. */
  danceLength: number;
  /** How many seconds of the freeze she was still for. */
  private stillTime = 0;
  /** The snowflakes earned in the last freeze. Set when the freeze ends. */
  earned = 0;
  rounds = 0;

  constructor(private readonly rand: () => number) {
    this.danceLength = this.pickDance();
  }

  private pickDance(): number {
    return DANCE_MIN_S + this.rand() * (DANCE_MAX_S - DANCE_MIN_S);
  }

  /** Moves time on. `stillness` is 0 (dancing) to 1 (frozen). Returns the phase it moved into, if it changed. */
  update(dt: number, stillness: number): RoundEvent {
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    this.time += step;
    if (this.phase === 'dance') {
      if (this.time >= this.danceLength) {
        this.phase = 'freeze';
        this.time = 0;
        this.stillTime = 0;
        return 'freeze';
      }
    } else if (this.phase === 'freeze') {
      if (this.time > GRACE_S) this.stillTime += step * clamp01(stillness);
      if (this.time >= HOLD_S) {
        this.earned = Math.max(1, this.liveFlakes());
        this.phase = 'reward';
        this.time = 0;
        return 'reward';
      }
    } else if (this.time >= REWARD_S) {
      this.phase = 'dance';
      this.time = 0;
      this.rounds += 1;
      this.danceLength = this.pickDance();
      return 'dance';
    }
    return null;
  }

  /** How far through the dance, from 0 to 1: it fills the blocks along the bottom. */
  get danceProgress(): number {
    return this.phase === 'dance' ? clamp01(this.time / this.danceLength) : 0;
  }

  /** How much of the freeze she has held still for, from 0 to 1. */
  get stillRatio(): number {
    return clamp01(this.stillTime / (HOLD_S - GRACE_S));
  }

  /** The snowflakes lit so far during the freeze (0 to 5), or the ones earned once it is over. */
  liveFlakes(): number {
    if (this.phase === 'reward') return this.earned;
    return Math.min(MAX_FLAKES, Math.floor(this.stillRatio * MAX_FLAKES + 1e-9));
  }

  /** How far the ice has grown, from 0 to 1. It grows a little with time and mostly with stillness. */
  get iceFill(): number {
    if (this.phase === 'freeze') return clamp01(0.2 * (this.time / HOLD_S) + 0.8 * this.stillRatio);
    return this.phase === 'reward' ? clamp01(1 - this.time / REWARD_S) : 0;
  }
}

/** How deep the ice is along an edge, in cells, at each of `count` places: ragged, and growing with `fill`. */
export function iceDepths(count: number, fill: number, seed: number): number[] {
  const f = clamp01(fill);
  let s = seed | 0;
  return Array.from({ length: count }, () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    const ragged = ((s >>> 8) % 1000) / 1000;
    return Math.round(f * (5 + ragged * 7));
  });
}
