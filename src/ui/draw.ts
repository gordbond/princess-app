import { archInset, COLOR, icon, type IconName } from '../core/art';
import type { Sprite } from '../core/sprites';

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** A sprite drawn 1 cell to 1 pixel. It is scaled up by CSS or when it is blitted. */
export function spriteCanvas(sprite: Sprite): HTMLCanvasElement {
  const canvas = makeCanvas(sprite.w, sprite.h);
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  sprite.cells.forEach((colour, i) => {
    if (colour === null) return;
    g.fillStyle = colour;
    g.fillRect(i % sprite.w, Math.floor(i / sprite.w), 1, 1);
  });
  return canvas;
}

export function iconCanvas(name: IconName, main: string, accent: string = main): HTMLCanvasElement {
  return spriteCanvas(icon(name, main, accent));
}

/** Shows a canvas as an element, `scale` times bigger than its pixels, on the stage grid. */
export function spriteEl(canvas: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const copy = makeCanvas(canvas.width, canvas.height);
  copy.getContext('2d')?.drawImage(canvas, 0, 0);
  copy.className = 'sprite';
  copy.style.width = `calc(var(--k) * ${canvas.width * scale})`;
  copy.style.height = `calc(var(--k) * ${canvas.height * scale})`;
  return copy;
}

export function blit(g: CanvasRenderingContext2D, src: HTMLCanvasElement, x: number, y: number, scale = 1): void {
  g.drawImage(src, x, y, src.width * scale, src.height * scale);
}

export function fill(g: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = colour;
  g.fillRect(x, y, w, h);
}

export const DOOR_W = 38;
export const DOOR_H = 57;

/** An arched door: a coloured frame two cells thick around a panel (which glows when opened). */
export function drawDoor(canvas: HTMLCanvasElement, colour: string, open: boolean): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < DOOR_H; y += 1) {
    const inset = archInset(y, DOOR_W);
    fill(g, colour, inset, y, DOOR_W - 2 * inset, 1);
  }
  const innerW = DOOR_W - 4;
  for (let y = 0; y < DOOR_H - 2; y += 1) {
    const inset = archInset(y, innerW);
    fill(g, open ? '#fff3c4' : COLOR.panel, 2 + inset, 2 + y, innerW - 2 * inset, 1);
  }
}

/** A filled circle in whole cells, row by row, so its edge is blocky like the rest of the art. */
export function fillCircle(g: CanvasRenderingContext2D, colour: string, cx: number, cy: number, r: number, yMin = -Infinity, yMax = Infinity): void {
  g.fillStyle = colour;
  for (let y = Math.max(Math.ceil(cy - r), yMin); y <= Math.min(Math.floor(cy + r), yMax); y += 1) {
    const dy = y + 0.5 - cy;
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
    g.fillRect(cx - half, y, half * 2, 1);
  }
}
