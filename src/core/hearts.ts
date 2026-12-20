// How many hearts a picture earns: always 3, 4 or 5, never fewer. It is a bit of fun and not a judgement:
// a camera pointed at a wall still gets 3. The hearts come from three simple traits of the picture
// (not too dark or too bright, lively colours, and crisp detail), all measured in memory.

export const MIN_HEARTS = 3;
export const MAX_HEARTS = 5;

export interface PictureTraits {
  /** 1 when the picture is about as bright as a well-lit room, falling to 0 when black or blown out white. */
  light: number;
  /** 1 for lively colours, 0 for grey. */
  colour: number;
  /** 1 for crisp detail, 0 for a flat blank picture. */
  crisp: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Measures a picture from its RGBA bytes. */
export function pictureTraits(rgba: ArrayLike<number>, w: number, h: number): PictureTraits {
  const n = w * h;
  if (n === 0 || rgba.length < n * 4) return { light: 0, colour: 0, crisp: 0 };
  const luma = new Float32Array(n);
  let sumLuma = 0;
  let sumChroma = 0;
  for (let i = 0; i < n; i += 1) {
    const r = rgba[i * 4] as number;
    const g = rgba[i * 4 + 1] as number;
    const b = rgba[i * 4 + 2] as number;
    const l = (r * 77 + g * 150 + b * 29) / 256 / 255;
    luma[i] = l;
    sumLuma += l;
    sumChroma += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  }
  let sumEdge = 0;
  let edges = 0;
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const here = luma[y * w + x] as number;
      sumEdge += Math.abs(here - (luma[y * w + x + 1] as number)) + Math.abs(here - (luma[(y + 1) * w + x] as number));
      edges += 2;
    }
  }
  return {
    light: clamp01(1 - Math.abs(sumLuma / n - 0.5) * 2),
    colour: clamp01(sumChroma / n / 0.3),
    crisp: edges > 0 ? clamp01(sumEdge / edges / 0.08) : 0,
  };
}

/** 3, 4 or 5 hearts from the traits. */
export function heartsFor(traits: PictureTraits): number {
  const score = (traits.light + traits.colour + traits.crisp) / 3;
  if (!(score >= 0.4)) return MIN_HEARTS; // also catches NaN
  return score >= 0.65 ? MAX_HEARTS : MIN_HEARTS + 1;
}

export function heartsForPicture(rgba: ArrayLike<number>, w: number, h: number): number {
  return heartsFor(pictureTraits(rgba, w, h));
}
