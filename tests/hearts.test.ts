import { describe, expect, it } from 'vitest';
import { heartsFor, heartsForPicture, MAX_HEARTS, MIN_HEARTS, pictureTraits } from '../src/core/hearts';
import { mulberry32 } from '../src/core/particles';

const W = 45;
const H = 98;
const solid = (r: number, g: number, b: number): Uint8ClampedArray => {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) px.set([r, g, b, 255], i * 4);
  return px;
};
const noisy = (rand: () => number, mean: number, spread: number, tint: number): Uint8ClampedArray => {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) {
    const v = mean + (rand() - 0.5) * spread;
    px.set([v + tint, v, v - tint, 255], i * 4);
  }
  return px;
};

describe('hearts', () => {
  it('always gives 3 to 5 hearts, over a sweep of pictures', () => {
    const rand = mulberry32(7);
    let bad = 0;
    for (let mean = 0; mean <= 255; mean += 15) {
      for (const spread of [0, 20, 80, 255]) {
        for (const tint of [0, 30, 90]) {
          const n = heartsForPicture(noisy(rand, mean, spread, tint), W, H);
          if (!Number.isInteger(n) || n < MIN_HEARTS || n > MAX_HEARTS) bad += 1;
        }
      }
    }
    expect(bad).toBe(0);
  });

  it('still gives 3 for black, white, a plain wall, nothing and rubbish', () => {
    for (const px of [solid(0, 0, 0), solid(255, 255, 255), solid(128, 128, 128)]) expect(heartsForPicture(px, W, H)).toBe(3);
    expect(heartsForPicture(new Uint8ClampedArray(0), 0, 0)).toBe(3);
    expect(heartsForPicture(new Uint8ClampedArray(4), W, H)).toBe(3);
    expect(heartsFor({ light: NaN, colour: NaN, crisp: NaN })).toBe(3);
  });

  it('gives more hearts to a bright, colourful, detailed picture than to a dull one', () => {
    const rand = mulberry32(3);
    const lively = heartsForPicture(noisy(rand, 128, 120, 45), W, H);
    const dull = heartsForPicture(solid(128, 128, 128), W, H);
    expect(lively).toBe(5);
    expect(lively).toBeGreaterThan(dull);
  });

  it('measures each trait', () => {
    expect(pictureTraits(solid(128, 128, 128), W, H)).toMatchObject({ colour: 0, crisp: 0 });
    expect(pictureTraits(solid(128, 128, 128), W, H).light).toBeGreaterThan(0.95);
    expect(pictureTraits(solid(0, 0, 0), W, H).light).toBe(0);
    expect(pictureTraits(solid(255, 0, 0), W, H).colour).toBe(1);
  });
});
