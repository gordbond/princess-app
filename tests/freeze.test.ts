import { describe, expect, it } from 'vitest';
import { DANCE_MAX_S, DANCE_MIN_S, FreezeRound, GRACE_S, HOLD_S, iceDepths, MAX_FLAKES, REWARD_S } from '../src/core/freeze';
import { diffFrames, GRID_H, GRID_W, lumaFromRgba, MotionMeter, motionSpots, MOVING_ABOVE, STILL_BELOW, stillnessFromLevel } from '../src/core/motion_score';
import { mulberry32 } from '../src/core/particles';
import { coverCrop, posterise, VIEW_H, VIEW_W } from '../src/core/picture';

const N = GRID_W * GRID_H;
const noise = (rand: () => number, amp: number): number => (rand() - 0.5) * 2 * amp;
const room = (rand: () => number): Float32Array => Float32Array.from({ length: N }, (_, i) => 90 + (i % GRID_W) * 2 + noise(rand, 1));

/** A frame like the last one, with sensor noise, a change of light, and a patch that moved. */
function next(prev: ArrayLike<number>, rand: () => number, opts: { noise?: number; light?: number; moved?: number } = {}): Float32Array {
  const out = Float32Array.from(prev as ArrayLike<number>, (v) => v + noise(rand, opts.noise ?? 3) + (opts.light ?? 0));
  const movedCells = Math.round((opts.moved ?? 0) * N);
  for (let i = 0; i < movedCells; i += 1) out[i] = (out[i] as number) + 70 * (i % 2 === 0 ? 1 : -1);
  return out;
}

describe('diffFrames and stillness', () => {
  it('sees a still room as still, despite sensor noise', () => {
    const rand = mulberry32(1);
    const a = room(rand);
    const d = diffFrames(a, next(a, rand));
    expect(d.level).toBeLessThan(STILL_BELOW);
    expect(stillnessFromLevel(d.level)).toBeGreaterThan(0.95);
  });

  it('ignores the camera adjusting its brightness', () => {
    const rand = mulberry32(2);
    const a = room(rand);
    for (const light of [-25, -8, 6, 30]) expect(diffFrames(a, next(a, rand, { light })).level, `light ${light}`).toBeLessThan(STILL_BELOW);
  });

  it('sees a little swaying as still and real dancing as moving', () => {
    const rand = mulberry32(3);
    const a = room(rand);
    expect(stillnessFromLevel(diffFrames(a, next(a, rand, { moved: 0.01 })).level)).toBeGreaterThan(0.9);
    expect(stillnessFromLevel(diffFrames(a, next(a, rand, { moved: 0.3 })).level)).toBeLessThan(0.05);
  });

  it('is smooth and in range between the two limits, and copes with bad numbers', () => {
    let last = 1;
    for (let l = 0; l <= 0.2; l += 0.005) {
      const s = stillnessFromLevel(l);
      expect(s).toBeLessThanOrEqual(last + 1e-9);
      expect(s).toBeGreaterThanOrEqual(0);
      last = s;
    }
    expect(stillnessFromLevel(STILL_BELOW)).toBe(1);
    expect(stillnessFromLevel(MOVING_ABOVE)).toBe(0);
    expect(stillnessFromLevel(Number.NaN)).toBe(1);
    expect(diffFrames([], []).level).toBe(0);
  });

  it('smooths over a few frames so one odd frame does not decide', () => {
    const m = new MotionMeter();
    for (let i = 0; i < 10; i += 1) m.update(0);
    m.update(0.3);
    expect(m.stillness).toBeGreaterThan(0.2);
    for (let i = 0; i < 10; i += 1) m.update(0.3);
    expect(m.stillness).toBeLessThan(0.05);
    m.reset();
    expect(m.level).toBe(0);
  });

  it('turns camera bytes into brightness, and finds where things moved', () => {
    expect(Array.from(lumaFromRgba(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255])))).toEqual([255, 0]);
    const changed = new Uint8Array(GRID_W * GRID_H);
    changed[GRID_W * 10 + 5] = 1;
    const spots = motionSpots(changed, GRID_W, GRID_H, 3, mulberry32(4));
    expect(spots).toHaveLength(3);
    for (const s of spots) {
      expect(s.x).toBeCloseTo(5.5 / GRID_W);
      expect(s.y).toBeCloseTo(10.5 / GRID_H);
    }
    expect(motionSpots(new Uint8Array(10), 5, 2, 3, mulberry32(4))).toEqual([]);
  });
});

/** Runs a round for `seconds` at 30 steps a second. */
function run(round: FreezeRound, seconds: number, stillness: number | ((round: FreezeRound) => number)): string[] {
  const events: string[] = [];
  for (let i = 0; i < seconds * 30; i += 1) {
    const e = round.update(1 / 30, typeof stillness === 'function' ? stillness(round) : stillness);
    if (e) events.push(e);
  }
  return events;
}

describe('FreezeRound', () => {
  it('dances for 6 to 12 seconds, then freezes, then rewards, then dances again', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const round = new FreezeRound(mulberry32(seed));
      expect(round.danceLength).toBeGreaterThanOrEqual(DANCE_MIN_S);
      expect(round.danceLength).toBeLessThanOrEqual(DANCE_MAX_S);
      expect(run(round, DANCE_MAX_S + HOLD_S + REWARD_S + 1, 0.5).slice(0, 3)).toEqual(['freeze', 'reward', 'dance']);
    }
  });

  it('gives all 5 snowflakes for holding still all the way', () => {
    const round = new FreezeRound(mulberry32(1));
    run(round, 40, 1);
    expect(round.rounds).toBeGreaterThanOrEqual(2);
    const again = new FreezeRound(mulberry32(1));
    let earned = 0;
    for (let i = 0; i < 30 * 30; i += 1) if (again.update(1 / 30, 1) === 'reward') earned = again.earned;
    expect(earned).toBe(MAX_FLAKES);
  });

  it('still gives a snowflake for dancing through the whole freeze, and never a restart or a zero', () => {
    const round = new FreezeRound(mulberry32(2));
    const earnedEach: number[] = [];
    for (let i = 0; i < 90 * 30; i += 1) {
      const e = round.update(1 / 30, 0);
      if (e === 'reward') earnedEach.push(round.earned);
    }
    expect(earnedEach.length).toBeGreaterThanOrEqual(4);
    for (const n of earnedEach) expect(n).toBe(1);
  });

  it('gives more snowflakes the longer she is still, in order', () => {
    const results: number[] = [];
    for (const still of [0, 0.25, 0.5, 0.75, 1]) {
      const round = new FreezeRound(mulberry32(3));
      let earned = 0;
      for (let i = 0; i < 40 * 30; i += 1) if (round.update(1 / 30, still) === 'reward') {
        earned = round.earned;
        break;
      }
      results.push(earned);
    }
    for (let i = 1; i < results.length; i += 1) expect(results[i] as number).toBeGreaterThanOrEqual(results[i - 1] as number);
    expect(results[0]).toBe(1);
    expect(results[4]).toBe(5);
  });

  it('does not count the first moment of the freeze against her (time to stop moving)', () => {
    const round = new FreezeRound(mulberry32(4));
    let earned = 0;
    for (let i = 0; i < 40 * 30; i += 1) {
      const e = round.update(1 / 30, round.phase === 'freeze' && round.time > GRACE_S ? 1 : 0);
      if (e === 'reward') {
        earned = round.earned;
        break;
      }
    }
    expect(earned).toBe(5);
  });

  it('lights snowflakes during the freeze and keeps what was earned through the reward', () => {
    const round = new FreezeRound(mulberry32(5));
    while (round.phase !== 'freeze') round.update(1 / 30, 1);
    const lit: number[] = [];
    while (round.phase === 'freeze') {
      round.update(1 / 30, 1);
      lit.push(round.liveFlakes());
    }
    expect(lit[0]).toBeLessThan(2);
    for (let i = 1; i < lit.length; i += 1) expect(lit[i] as number).toBeGreaterThanOrEqual(lit[i - 1] as number);
    expect(round.phase).toBe('reward');
    expect(round.liveFlakes()).toBe(round.earned);
  });

  it('fills the ice with stillness, slowly when she moves, and melts it in the reward', () => {
    const still = new FreezeRound(mulberry32(6));
    const moving = new FreezeRound(mulberry32(6));
    for (const r of [still, moving]) while (r.phase !== 'freeze') r.update(1 / 30, 1);
    for (let i = 0; i < 3 * 30; i += 1) {
      still.update(1 / 30, 1);
      moving.update(1 / 30, 0);
    }
    expect(still.iceFill).toBeGreaterThan(moving.iceFill);
    expect(moving.iceFill).toBeGreaterThan(0);
    expect(still.iceFill).toBeLessThanOrEqual(1);
  });

  it('copes with a bad time step', () => {
    const round = new FreezeRound(mulberry32(7));
    expect(round.update(Number.NaN, 1)).toBeNull();
    expect(round.update(-5, 1)).toBeNull();
    expect(round.phase).toBe('dance');
    expect(REWARD_S).toBeGreaterThan(1);
  });
});

describe('iceDepths', () => {
  it('grows with the fill, is ragged, and stays bounded', () => {
    const none = iceDepths(40, 0, 3);
    const half = iceDepths(40, 0.5, 3);
    const full = iceDepths(40, 1, 3);
    expect(none.every((d) => d === 0)).toBe(true);
    half.forEach((d, i) => expect(d).toBeLessThanOrEqual(full[i] as number));
    expect(Math.max(...full)).toBeLessThanOrEqual(12);
    expect(new Set(full).size).toBeGreaterThan(3);
    expect(iceDepths(40, 1, 3)).toEqual(full);
  });
});

describe('the on-screen picture', () => {
  it('crops a wide video to the middle, and a tall one to the middle', () => {
    const wide = coverCrop(320, 240, VIEW_W, VIEW_H);
    expect(wide.sh).toBe(240);
    expect(wide.sw / wide.sh).toBeCloseTo(VIEW_W / VIEW_H, 5);
    expect(wide.sx).toBeCloseTo((320 - wide.sw) / 2, 5);
    const tall = coverCrop(240, 640, VIEW_W, VIEW_H);
    expect(tall.sw).toBe(240);
    expect(tall.sh / tall.sw).toBeCloseTo(VIEW_H / VIEW_W, 5);
    expect(tall.sy).toBeCloseTo((640 - tall.sh) / 2, 5);
  });

  it('squashes colours to a few steps and leaves alpha alone', () => {
    const px = new Uint8ClampedArray([0, 100, 255, 200, 130, 128, 127, 9]);
    posterise(px, 5);
    expect([...px]).toEqual([0, 128, 255, 200, 128, 128, 128, 9]);
  });
});
