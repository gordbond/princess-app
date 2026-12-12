// Generates the placeholder app icons (a pixel-art ice castle) as PNG files
// using only Node built-ins. Run with: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const GRID = 24;
// Placeholder icon: a pixel-art ice castle at night. One character per cell.
const PALETTE = {
  '.': [27, 27, 75, 255], // night sky
  '*': [255, 255, 255, 255], // star
  P: [179, 157, 240, 255], // roof
  p: [112, 84, 196, 255], // roof shade
  I: [190, 232, 255, 255], // ice wall
  i: [110, 195, 240, 255], // ice shade
  G: [255, 211, 106, 255], // lit window
  D: [112, 84, 196, 255], // door
  S: [245, 250, 255, 255], // snow
};
const ART = [
  '........................',
  '..*...........*.........',
  '...........P............',
  '..........PPp.......*...',
  '....*....PPPpp..........',
  '....P...PPPPppp...P.....',
  '...PPp....II.....PPp....',
  '..PPPpp...IGi...PPPpp...',
  '..PPPpp...IGi...PPPpp...',
  '...II.....IIi....II.....',
  '...IGi..IIIIIIii.IGi....',
  '...IIi..IIIIIIii.IIi....',
  '...IGi..IIIIIIii.IGi....',
  '...IIi..IIIIIIii.IIi....',
  '...IIi..IIIDDIii.IIi....',
  '...IIi..IIIDDIii.IIi....',
  'SSSSSSSSSSSDDSSSSSSSSSSS',
  'SSSSSSSSSSSSSSSSSSSSSSSS',
  'SSSSSSSSSSSSSSSSSSSSSSSS',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];
// The art sits in the middle 24x19 band; shift it down a little so it is centred.
function cell(gx, gy) {
  const row = ART[gy - 2];
  const ch = row ? row[gx] : '.';
  return PALETTE[ch] ?? PALETTE['.'];
}

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size) {
  const row = size * 4 + 1;
  const raw = Buffer.alloc(row * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * row] = 0; // filter: none
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = cell(Math.floor((x * GRID) / size), Math.floor((y * GRID) / size));
      raw.set([r, g, b, a], y * row + 1 + x * 4);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public', { recursive: true });
writeFileSync('public/apple-touch-icon.png', png(180));
writeFileSync('public/icon-192.png', png(192));
writeFileSync('public/icon-512.png', png(512));
console.log('icons written');
