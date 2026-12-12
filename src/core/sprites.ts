// Pixel art as text. A sprite is rows of characters; each character is a colour
// from a palette, and '.' is see-through.

export interface Sprite {
  w: number;
  h: number;
  /** One entry per cell, row by row: a colour like '#ffd36a', or null for see-through. */
  cells: (string | null)[];
}

export function parseSprite(rows: readonly string[], palette: Readonly<Record<string, string>>): Sprite {
  const w = rows[0]?.length ?? 0;
  const cells: (string | null)[] = [];
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`sprite row ${y} is ${row.length} wide, expected ${w}`);
    for (const ch of row) {
      if (ch === '.') cells.push(null);
      else {
        const colour = palette[ch];
        if (colour === undefined) throw new Error(`sprite row ${y} uses "${ch}", which is not in the palette`);
        cells.push(colour);
      }
    }
  });
  return { w, h: rows.length, cells };
}

/** A small drawing board for building sprites from shapes instead of typing every cell. */
export class Grid {
  private readonly data: string[][];

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
  }

  set(x: number, y: number, ch: string): void {
    if (x >= 0 && x < this.w && y >= 0 && y < this.h) (this.data[y] as string[])[x] = ch;
  }

  rect(x: number, y: number, w: number, h: number, ch: string): void {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.set(x + i, y + j, ch);
  }

  rows(): string[] {
    return this.data.map((r) => r.join(''));
  }
}
