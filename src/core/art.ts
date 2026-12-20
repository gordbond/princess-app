// The artwork, redrawn from the mockups as text grids. All original.
import { Grid, parseSprite, type Sprite } from './sprites.ts';

export const COLOR = {
  night: '#1b1b4b',
  dusk: '#28266a',
  ground: '#4a3a9c',
  panel: '#2a2a6a',
  snow: '#f4f8ff',
  ice: '#bde8ff',
  iceDark: '#6ec3f0',
  gold: '#ffd36a',
  pink: '#ff9fd0',
  mint: '#6ff2d6',
  lilac: '#b39df0',
  violet: '#7054c4',
  ink: '#181540',
  teal: '#4b9494',
  mauve: '#9a6797',
} as const;

const PRINCESS_PALETTE = {
  T: COLOR.mint,
  W: COLOR.snow,
  Y: COLOR.gold,
  y: '#d39a2e',
  S: '#f7d3b8',
  E: '#25295e',
  K: COLOR.pink,
  M: '#e5577a',
  L: COLOR.lilac,
  l: COLOR.violet,
};

const PRINCESS_ROWS = [
  '......TWT......',
  '....YYYYYYY....',
  '...YYYYYYYYY...',
  '..YYSSSSSSSYY..',
  '..yYSSSSSSSSY..',
  '..yYSESSSSESY..',
  '..yYSKSSSSKSY..',
  '..yYSSSMMSSSY..',
  '...yYSSSSSSY...',
  '...yYWWWWWW....',
  '..TTyLLLlLLTT..',
  '..TTyLLLlLLTT..',
  '..TTyLLLlLLTT..',
  '..TSyLLLlLLTS..',
  '..yLLLLLlLLLL..',
  '.LLLLLLlLLLLLL.',
  '.LLLLLLlLLLLLL.',
  '.LLLLLLlLLLLLL.',
  '.LLLLLLlLLLLLL.',
  '.LLLLLLlLLLLLL.',
  '.LLLLLLlLLLLLL.',
  '.LLLLLLlLLLLLL.',
  'WWWWWWWWWWWWWWW',
];

/** Two frames: arms down, and the right arm waving. */
export function princessFrames(): [Sprite, Sprite] {
  const down = parseSprite(PRINCESS_ROWS, PRINCESS_PALETTE);
  const wave = new Grid(15, PRINCESS_ROWS.length);
  PRINCESS_ROWS.forEach((row, y) => [...row].forEach((ch, x) => wave.set(x, y, ch)));
  // Lower the right arm, then raise it beside the head.
  for (let y = 10; y <= 13; y += 1) {
    wave.set(11, y, 'L');
    wave.set(12, y, '.');
  }
  wave.set(11, 9, 'T');
  wave.set(12, 8, 'T');
  wave.set(13, 7, 'T');
  wave.set(13, 6, 'T');
  wave.set(13, 5, 'S');
  return [down, parseSprite(wave.rows(), PRINCESS_PALETTE)];
}

const DANCER_ROWS_A = [
  '.....DDDD.....',
  '....DDDDDD....',
  '....DDDDDD....',
  '....DDDDDD....',
  '.....DDDD.....',
  '......DD......',
  'D...DDDDDD...D',
  'DD.DDDDDDDD.DD',
  '.DDDDDDDDDDDD.',
  '..DDDDDDDDDD..',
  '.....DDDD.....',
  '....DDDDDD....',
  '...DDDDDDDD...',
  '..DDDDDDDDDD..',
  '.DDDDDDDDDDDD.',
  'DDDDDDDDDDDDDD',
  '....DD....DD..',
  '....DD....DD..',
  '...DDD....DDD.',
];

const DANCER_ROWS_B = [
  '.....DDDD.....',
  '....DDDDDD....',
  '....DDDDDD....',
  '....DDDDDD....',
  '.....DDDD.....',
  '......DD......',
  '....DDDDDD....',
  'D..DDDDDDDD..D',
  'DDDDDDDDDDDDDD',
  '.DDDDDDDDDDDD.',
  '.....DDDD.....',
  '....DDDDDD....',
  '...DDDDDDDD...',
  '..DDDDDDDDDD..',
  '.DDDDDDDDDDDD.',
  'DDDDDDDDDDDDDD',
  '...DD......DD.',
  '...DD......DD.',
  '..DDD......DDD',
];

/** A dark dancing silhouette in two poses: arms up, and arms out. It stands in for her on screen only when there is no camera picture. */
export function dancerFrames(colour: string = '#3b2d6b'): [Sprite, Sprite] {
  const palette = { D: colour };
  return [parseSprite(DANCER_ROWS_A, palette), parseSprite(DANCER_ROWS_B, palette)];
}

const ICON_PALETTE = (main: string, accent: string): Record<string, string> => ({ X: main, x: accent });

const ICON_ROWS = {
  note: [
    '..XXXXXXXXX.',
    '..XXXXXXXXX.',
    '..XX.....XX.',
    '..XX.....XX.',
    '..XX.....XX.',
    '..XX.....XX.',
    'XXXX...XXXX.',
    'XXXX...XXXX.',
    '.XX.....XX..',
  ],
  mic: [
    '...XXXXX...',
    '..XXxxxXX..',
    '..XXxxxXX..',
    '..XXxxxXX..',
    '..XXXXXXX..',
    'X.XXXXXXX.X',
    'X..XXXXX..X',
    '.XX.....XX.',
    '..XXXXXXX..',
    '.....X.....',
    '.....X.....',
    '...XXXXX...',
  ],
  flake: [
    '......X......',
    '......X......',
    '..X...X...X..',
    '...X..X..X...',
    '....X.X.X....',
    '.....XXX.....',
    'XXXXXXxXXXXXX',
    '.....XXX.....',
    '....X.X.X....',
    '...X..X..X...',
    '..X...X...X..',
    '......X......',
    '......X......',
  ],
  flakesm: [
    '....X....',
    '.X..X..X.',
    '..X.X.X..',
    '...XXX...',
    'XXXXxXXXX',
    '...XXX...',
    '..X.X.X..',
    '.X..X..X.',
    '....X....',
  ],
  camera: [
    '....XXXXX.....',
    'XXXXXXXXXXXXXX',
    'XX..........XX',
    'XX...XXXX...XX',
    'XX..XxxxxX..XX',
    'XX..XxxxxX..XX',
    'XX...XXXX...XX',
    'XX..........XX',
    'XXXXXXXXXXXXXX',
  ],
  flip: [
    '.......X....',
    '........X...',
    'XXXXXXXXXX..',
    '........X...',
    '.......X....',
    '....X.......',
    '...X........',
    '..XXXXXXXXXX',
    '...X........',
    '....X.......',
  ],
  castlesm: [
    '..X....X....X..',
    '.XXX..XXX..XXX.',
    '.XXX.XXXXX.XXX.',
    '.XxX.XxXxX.XxX.',
    '.XXXXXXXXXXXXX.',
    '.XXXXX...XXXXX.',
    '.XXXXX...XXXXX.',
    '.XXXXX...XXXXX.',
  ],
  heartbig: [
    '..XXXX...XXXX..',
    '.XXXXXX.XXXXXX.',
    'XXXXXXXXXXXXXXX',
    'XXXXXXXXXXXXXXX',
    'XXXXXXXXXXXXXXX',
    'XXXXXXXXXXXXXXX',
    '.XXXXXXXXXXXXX.',
    '..XXXXXXXXXXX..',
    '...XXXXXXXXX...',
    '....XXXXXXX....',
    '.....XXXXX.....',
    '......XXX......',
    '.......X.......',
  ],
  lock: [
    '...XXXX...',
    '..XX..XX..',
    '..X....X..',
    '..X....X..',
    'XXXXXXXXXX',
    'XXXXXXXXXX',
    'XXXX..XXXX',
    'XXXX..XXXX',
    'XXXXXXXXXX',
    'XXXXXXXXXX',
  ],
  back: [
    '....X......',
    '...XX......',
    '..XXX......',
    '.XXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXXXXXXXXX',
    '..XXX......',
    '...XX......',
    '....X......',
  ],
  wind: [
    'XXXXXXXXXXX..',
    'XXXXXXXXXXXXX',
    '.............',
    '...XXXXXXXXXX',
    '...XXXXXXXXXX',
    '.............',
    'XXXXXXXX.....',
    'XXXXXXXX.....',
  ],
  shake: [
    '...XXXXXXX...',
    '...X.....X...',
    '.X.X.....X.X.',
    'XX.X.....X.XX',
    'X..X.....X..X',
    'X..X.....X..X',
    'XX.X.....X.XX',
    '.X.X.....X.X.',
    '...X.....X...',
    '...XXXXXXX...',
  ],
  grownup: [
    '...XXX...',
    '..XXXXX..',
    '..XXXXX..',
    '...XXX...',
    '.XXXXXXX.',
    'XXXXXXXXX',
    'XXXXXXXXX',
    'XX.XXX.XX',
    'XX.XXX.XX',
    '...XXX...',
    '...X.X...',
    '...X.X...',
  ],
  heart: [
    '..XXX.XXX..',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '...XXXXX...',
    '....XXX....',
    '.....X.....',
  ],
  play: [
    'X.....',
    'XX....',
    'XXX...',
    'XXXX..',
    'XXXXX.',
    'XXXXXX',
    'XXXXX.',
    'XXXX..',
    'XXX...',
    'XX....',
    'X.....',
  ],
} as const;

export type IconName = keyof typeof ICON_ROWS;
export const ICON_NAMES = Object.keys(ICON_ROWS) as IconName[];

export function icon(name: IconName, main: string, accent: string = main): Sprite {
  return parseSprite(ICON_ROWS[name], ICON_PALETTE(main, accent));
}

const CASTLE_PALETTE = {
  P: COLOR.lilac,
  p: COLOR.violet,
  I: COLOR.ice,
  i: COLOR.iceDark,
  G: COLOR.gold,
  D: COLOR.violet,
};

/** The ice castle: three towers with stepped roofs and a wall between them, 35 by 32 cells. */
export function castle(): Sprite {
  const g = new Grid(35, 32);
  const roof = (cx: number, baseY: number, half: number): void => {
    for (let i = 0; i <= half; i += 1) {
      const reach = half - i;
      for (let x = cx - reach; x <= cx + reach; x += 1) g.set(x, baseY - i, x < cx ? 'P' : 'p');
    }
  };
  const tower = (x: number, top: number, w: number): void => {
    g.rect(x, top, w, 32 - top, 'I');
    g.rect(x + w - 2, top, 2, 32 - top, 'i');
  };
  // Wall with a notched top, drawn first so the towers sit in front of it.
  g.rect(9, 18, 17, 14, 'I');
  g.rect(22, 18, 4, 14, 'i');
  for (let x = 9; x < 26; x += 4) g.rect(x, 16, 2, 2, 'I');
  tower(2, 12, 9);
  tower(13, 8, 9);
  tower(24, 12, 9);
  roof(6, 11, 5);
  roof(17, 7, 6);
  roof(28, 11, 5);
  // Windows and the door.
  for (const [x, y, h] of [[5, 16, 3], [5, 23, 3], [16, 12, 4], [27, 16, 3], [27, 23, 3], [11, 22, 3], [20, 22, 3]] as const) g.rect(x, y, 2, h, 'G');
  g.rect(15, 26, 5, 6, 'D');
  g.set(15, 26, 'I');
  g.set(19, 26, 'I');
  return parseSprite(g.rows(), CASTLE_PALETTE);
}

/** How far each row of a door's top is pulled in from the sides, giving the arch. */
const ARCH_INSET = [9, 9, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1, 0];

export function archInset(row: number, width: number): number {
  const inset = ARCH_INSET[Math.min(row, ARCH_INSET.length - 1)] as number;
  return Math.min(inset, Math.max(0, Math.floor(width / 2) - 1));
}
