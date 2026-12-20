import { describe, expect, it } from 'vitest';
import { archInset, castle, COLOR, dancerFrames, ICON_NAMES, icon, princessFrames } from '../src/core/art';
import { Grid, parseSprite } from '../src/core/sprites';

describe('parseSprite', () => {
  it('reads colours and see-through cells', () => {
    const s = parseSprite(['.A', 'B.'], { A: '#111111', B: '#222222' });
    expect(s).toEqual({ w: 2, h: 2, cells: [null, '#111111', '#222222', null] });
  });

  it('rejects ragged rows and unknown characters instead of drawing garbage', () => {
    expect(() => parseSprite(['AA', 'A'], { A: '#000000' })).toThrow(/wide/);
    expect(() => parseSprite(['AZ'], { A: '#000000' })).toThrow(/palette/);
  });
});

describe('Grid', () => {
  it('draws rectangles and ignores cells outside the board', () => {
    const g = new Grid(3, 2);
    g.rect(1, 0, 5, 5, 'X');
    g.set(-1, 0, 'Y');
    expect(g.rows()).toEqual(['.XX', '.XX']);
  });
});

describe('the artwork', () => {
  it('has a princess in two frames of the same size, and the wave frame differs', () => {
    const [down, wave] = princessFrames();
    expect([down.w, down.h]).toEqual([15, 23]);
    expect([wave.w, wave.h]).toEqual([15, 23]);
    expect(wave.cells).not.toEqual(down.cells);
  });

  it('has every icon, each with something drawn', () => {
    expect(ICON_NAMES.sort()).toEqual(['back', 'camera', 'castlesm', 'flake', 'flakesm', 'flip', 'grownup', 'heart', 'heartbig', 'lock', 'mic', 'note', 'play', 'shake', 'wind']);
    for (const name of ICON_NAMES) {
      const s = icon(name, '#ffffff', '#000000');
      expect(s.cells.some((c) => c !== null), name).toBe(true);
    }
  });

  it('has a castle 35 by 32 cells with lit windows', () => {
    const s = castle();
    expect([s.w, s.h]).toEqual([35, 32]);
    expect(s.cells.filter((c) => c === COLOR.gold).length).toBeGreaterThan(10);
    // The castle stands on the ground: the bottom row is solid between the towers.
    expect(s.cells.slice(31 * 35 + 3, 31 * 35 + 32).every((c) => c !== null)).toBe(true);
  });

  it('shapes the door arch: narrow at the top, full width at the bottom, never negative', () => {
    expect(archInset(0, 38)).toBeGreaterThan(archInset(8, 38));
    expect(archInset(40, 38)).toBe(0);
    expect(archInset(0, 4)).toBeLessThan(2);
  });
});

describe('the dancer', () => {
  it('has two poses of the same size, drawn in one colour', () => {
    const [a, b] = dancerFrames('#112233');
    expect([a.w, a.h]).toEqual([14, 19]);
    expect([b.w, b.h]).toEqual([14, 19]);
    expect(a.cells).not.toEqual(b.cells);
    expect(new Set([...a.cells, ...b.cells].filter((c) => c !== null))).toEqual(new Set(['#112233']));
  });
});
