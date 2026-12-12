// What is painted on the stage behind the buttons.
import { auroraY, makeSnow, makeStars, stepSnow, type Flake, type Star } from '../core/particles';
import { STAGE_H, STAGE_W } from '../core/layout';
import { castle, COLOR, princessFrames } from '../core/art';
import { blit, fill, spriteCanvas } from './draw';

export class Snowfall {
  private readonly flakes: Flake[];

  constructor(count: number, seed: number) {
    this.flakes = makeSnow(count, STAGE_W, STAGE_H, seed);
  }

  update(dt: number, t: number): void {
    stepSnow(this.flakes, dt, STAGE_W, STAGE_H, t);
  }

  draw(g: CanvasRenderingContext2D, colour: string = COLOR.snow): void {
    g.fillStyle = colour;
    for (const f of this.flakes) g.fillRect(Math.floor(f.x), Math.floor(f.y), f.size, f.size);
  }
}

const art = {
  princess: princessFrames().map(spriteCanvas) as [HTMLCanvasElement, HTMLCanvasElement],
  castle: spriteCanvas(castle()),
};

function drawStars(g: CanvasRenderingContext2D, stars: Star[], t: number): void {
  for (const s of stars) {
    g.fillStyle = Math.sin(t * 2 + s.phase) > 0.2 ? COLOR.snow : '#7d7ab8';
    g.fillRect(s.x, s.y, 1, 1);
  }
}

function drawAurora(g: CanvasRenderingContext2D, t: number): void {
  for (let x = 0; x < STAGE_W; x += 2) {
    const teal = auroraY(x, t, 27, 9);
    fill(g, COLOR.teal, x, teal, 2, 8);
    fill(g, COLOR.mauve, x, teal + 8, 2, 6);
  }
}

const titleStars = makeStars(40, STAGE_W, 68, 11);

export function drawTitle(g: CanvasRenderingContext2D, t: number, snow: Snowfall): void {
  fill(g, COLOR.night, 0, 0, STAGE_W, 68);
  fill(g, COLOR.dusk, 0, 68, STAGE_W, 48);
  fill(g, COLOR.ground, 0, 116, STAGE_W, STAGE_H - 116);
  drawStars(g, titleStars, t);
  drawAurora(g, t);
  blit(g, art.castle, 10, 88, 2);
  // Snow bank with a lumpy top edge.
  fill(g, COLOR.snow, 0, 156, STAGE_W, 10);
  for (let x = 0; x < STAGE_W; x += 6) fill(g, COLOR.snow, x, 154, 3, 2);
  fill(g, COLOR.ice, 0, 166, STAGE_W, 1);
  blit(g, art.princess[0], 4, 115, 2);
  snow.draw(g);
}

export function drawHall(g: CanvasRenderingContext2D, t: number, snow: Snowfall): void {
  fill(g, '#2a2a6c', 0, 0, STAGE_W, 60);
  fill(g, '#2f2c76', 0, 60, STAGE_W, 60);
  fill(g, '#37307f', 0, 120, STAGE_W, 51);
  fill(g, '#3d3a80', 22, 0, 6, 171);
  fill(g, '#3d3a80', 62, 0, 6, 171);
  // Striped ice floor.
  for (let x = 0, i = 0; x < STAGE_W; x += 7, i += 1) fill(g, i % 2 === 0 ? '#c6e9ff' : '#6dc3f0', x, 171, 7, STAGE_H - 171);
  // The princess waves with her right arm: two frames a second.
  blit(g, art.princess[Math.floor(t * 2) % 2] as HTMLCanvasElement, 4, 14);
  snow.draw(g, '#d9e6ff');
}

export function drawFlat(g: CanvasRenderingContext2D, colour: string, snow: Snowfall): void {
  fill(g, colour, 0, 0, STAGE_W, STAGE_H);
  snow.draw(g, '#d9e6ff');
}
