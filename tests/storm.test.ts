import { describe, expect, it } from 'vitest';
import { activeFlakes, GLOBE_R, GROUND_Y, insideGlobe, makeGlobeSnow, stepGlobe } from '../src/core/globe';
import { mulberry32 } from '../src/core/particles';
import { BASELINE_FLOOR, litBlocks, MicLevel, ShakeMeter, Storm, WIND_OFF, WIND_ON, WindGate } from '../src/core/storm';

const feed = (mic: MicLevel, rms: number, frames: number, self = false): number => {
  let out = 0;
  for (let i = 0; i < frames; i += 1) out = mic.update(rms, self);
  return out;
};

describe('MicLevel (blowing)', () => {
  it('stays near zero in a quiet room, however quiet the room is', () => {
    for (const quiet of [0.0001, 0.0008, 0.005]) {
      const mic = new MicLevel();
      expect(feed(mic, quiet, 120)).toBeLessThan(0.05);
    }
  });

  it('makes a storm when there is a burst of noise, and calms when it stops', () => {
    const mic = new MicLevel();
    feed(mic, 0.001, 90);
    expect(feed(mic, 0.05, 10)).toBeGreaterThan(0.9);
    expect(feed(mic, 0.001, 30)).toBeLessThan(0.05);
  });

  it('still answers a long blow (the quiet level must not chase it)', () => {
    const mic = new MicLevel();
    feed(mic, 0.001, 90);
    expect(feed(mic, 0.04, 300)).toBeGreaterThan(0.8);
  });

  it('gives snow for ordinary speech and a clap level too', () => {
    const mic = new MicLevel();
    feed(mic, 0.0008, 90);
    expect(feed(mic, 0.006, 5)).toBeGreaterThan(0.4);
  });

  it('follows a room that slowly gets louder', () => {
    const mic = new MicLevel();
    feed(mic, 0.001, 60);
    for (let i = 0; i < 600; i += 1) mic.update(0.001 * 1.001 ** i, false);
    expect(mic.update(0.001 * 1.001 ** 600, false)).toBeLessThan(0.3);
  });

  it('shows a clear storm for a gentle blow, and keeps showing it for as long as it lasts', () => {
    const mic = new MicLevel();
    feed(mic, 0.0006, 90);
    const early = feed(mic, 0.004, 10);
    const late = feed(mic, 0.004, 300);
    expect(early).toBeGreaterThan(0.6);
    expect(late).toBeGreaterThan(0.6);
  });

  it('uses the loudest of the last few readings, so gusty breath does not flicker', () => {
    const mic = new MicLevel();
    feed(mic, 0.0006, 90);
    const readings = [0.01, 0.0006, 0.01, 0.0006, 0.01, 0.0006, 0.0006].map((r) => mic.update(r));
    expect(readings[4]).toBeGreaterThan(0.8);
    expect(readings[5]).toBeGreaterThan(0.8);
  });

  it('copes with bad numbers and silence', () => {
    const mic = new MicLevel();
    expect(mic.update(Number.NaN)).toBe(0);
    expect(mic.update(-1)).toBe(0);
    expect(mic.update(0)).toBe(0);
    expect(BASELINE_FLOOR).toBeGreaterThan(0);
  });

  it('is harder to move while the app plays its own sound, so its own wind cannot set it off', () => {
    const mic = new MicLevel();
    feed(mic, 0.001, 90);
    const speaker = 0.0045; // the app's wind heard by the mic: about 13 dB over the room
    const heard = mic.update(speaker, false);
    const heardWhilePlaying = mic.update(speaker, true);
    expect(heardWhilePlaying).toBeLessThan(heard);
    expect(heardWhilePlaying).toBeLessThan(WIND_ON);
    // A real, loud blow still gets through while the wind is playing.
    expect(mic.update(0.05, true)).toBeGreaterThan(WIND_ON);
  });
});

describe('WindGate', () => {
  it('plays once as blowing starts, not on every frame', () => {
    const gate = new WindGate();
    expect(gate.update(0.1, 0)).toBe(false);
    expect(gate.update(0.6, 0.1)).toBe(true);
    for (let t = 0.2; t < 2.5; t += 0.1) expect(gate.update(0.6, t)).toBe(false);
  });

  it('cannot loop on its own sound: staying loud does not retrigger, however long', () => {
    const gate = new WindGate();
    expect(gate.update(0.6, 0)).toBe(true);
    let plays = 0;
    for (let t = 0.1; t < 30; t += 0.05) if (gate.update(0.6, t)) plays += 1;
    expect(plays).toBe(0);
  });

  it('plays again after the blowing dropped and returned', () => {
    const gate = new WindGate();
    expect(gate.update(0.6, 0)).toBe(true);
    gate.update(WIND_OFF - 0.05, 1);
    expect(gate.update(0.6, 1.2)).toBe(true);
  });

  it('plays again during a long, strong blow, so it is not silent', () => {
    const gate = new WindGate();
    expect(gate.update(0.9, 0)).toBe(true);
    expect(gate.update(0.9, 1)).toBe(false);
    expect(gate.update(0.9, 3)).toBe(true);
  });
});

describe('ShakeMeter', () => {
  it('is calm when the phone is still', () => {
    const m = new ShakeMeter();
    for (let i = 0; i < 60; i += 1) expect(m.update(0, 0, 9.81, i / 60)).toBe(false);
    expect(m.level(1)).toBe(0);
  });

  it('jingles on each shake stroke, but not more than about 3 a second', () => {
    const m = new ShakeMeter();
    let jingles = 0;
    for (let i = 0; i < 120; i += 1) {
      const swing = i % 2 === 0 ? 14 : -4;
      if (m.update(0, 0, 9.81 + swing, i / 60)) jingles += 1;
    }
    expect(jingles).toBeGreaterThan(4);
    expect(jingles).toBeLessThanOrEqual(6);
    expect(m.level(2 - 1 / 60)).toBeGreaterThan(0.9);
  });

  it('answers a gentle shake with a little snow, and drops to nothing when readings stop', () => {
    const m = new ShakeMeter();
    for (let i = 0; i < 60; i += 1) m.update(0, 0, 9.81 + (i % 2 === 0 ? 3 : -3), i / 60);
    const gentle = m.level(1);
    expect(gentle).toBeGreaterThan(0.1);
    expect(gentle).toBeLessThan(0.8);
    expect(m.level(5)).toBe(0);
  });

  it('ignores bad readings', () => {
    const m = new ShakeMeter();
    expect(m.update(Number.NaN, 0, 0, 0)).toBe(false);
  });
});

describe('Storm and the meter', () => {
  it('builds fast and calms slowly', () => {
    const storm = new Storm();
    for (let i = 0; i < 15; i += 1) storm.update(1, 1 / 30);
    expect(storm.level).toBeGreaterThan(0.85);
    const peak = storm.level;
    for (let i = 0; i < 30; i += 1) storm.update(0, 1 / 30);
    expect(storm.level).toBeLessThan(peak);
    expect(storm.level).toBeGreaterThan(0.4);
    for (let i = 0; i < 120; i += 1) storm.update(0, 1 / 30);
    expect(storm.level).toBe(0);
  });

  it('lights 0 to 10 blocks', () => {
    expect(litBlocks(0)).toBe(0);
    expect(litBlocks(1)).toBe(10);
    expect(litBlocks(0.35)).toBe(4);
    expect(litBlocks(5)).toBe(10);
    expect(litBlocks(-1)).toBe(0);
  });
});

describe('the snow globe', () => {
  it('keeps every flake inside the glass and above the ground, calm or in a storm', () => {
    for (const storm of [0, 0.5, 1]) {
      const rand = mulberry32(4);
      const flakes = makeGlobeSnow(260, rand);
      // Count the flakes that are ever out of place and assert once (hundreds of thousands of separate checks are slow).
      let outside = 0;
      let belowGround = 0;
      for (let i = 0; i < 1500; i += 1) {
        stepGlobe(flakes, 1 / 30, i / 30, storm, rand);
        for (const f of flakes) {
          if (!insideGlobe(f.x, f.y, 0)) outside += 1;
          if (f.y >= GROUND_Y + 1) belowGround += 1;
        }
      }
      expect({ storm, outside, belowGround }).toEqual({ storm, outside: 0, belowGround: 0 });
    }
    expect(GLOBE_R).toBeGreaterThan(20);
  });

  it('shows more flakes in a bigger storm', () => {
    expect(activeFlakes(0, 150)).toBe(30);
    expect(activeFlakes(1, 260)).toBe(260);
    expect(activeFlakes(0.5, 260)).toBeGreaterThan(activeFlakes(0.1, 260));
    expect(activeFlakes(1, 100)).toBe(100);
  });

  it('moves the flakes sideways much more in a storm', () => {
    const calm = makeGlobeSnow(40, mulberry32(1));
    const wild = makeGlobeSnow(40, mulberry32(1));
    const startX = calm.map((f) => f.x);
    stepGlobe(calm, 0.1, 1, 0, mulberry32(2));
    stepGlobe(wild, 0.1, 1, 1, mulberry32(2));
    const spread = (a: typeof calm): number => a.reduce((s, f, i) => s + Math.abs(f.x - (startX[i] as number)), 0);
    expect(spread(wild)).toBeGreaterThan(spread(calm) * 3);
  });
});
