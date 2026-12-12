import { COLOR, type IconName } from '../core/art';
import { DOOR_H, DOOR_W, drawDoor, iconCanvas, makeCanvas, spriteEl } from './draw';
import { el, fontCells, place } from './dom';
import { createLockButton } from './gate';
import { runLoop } from './loop';
import { drawHall, Snowfall } from './scenes';
import { createStage } from './stage';
import type { Mount, ScreenId } from './screens';

interface Door {
  id: ScreenId;
  word: string;
  icon: IconName;
  colour: string;
  scale: number;
  x: number;
  y: number;
}

const DOORS: Door[] = [
  { id: 'dance', word: 'DANCE', icon: 'note', colour: COLOR.pink, scale: 2, x: 4, y: 44 },
  { id: 'sing', word: 'SING', icon: 'mic', colour: COLOR.gold, scale: 2, x: 47, y: 44 },
  { id: 'snow', word: 'SNOW', icon: 'flake', colour: COLOR.ice, scale: 2, x: 4, y: 106 },
  { id: 'snap', word: 'SNAP', icon: 'camera', colour: COLOR.mint, scale: 2, x: 47, y: 106 },
];

const OPEN_MS = 250;

export const mountHall: Mount = (host, app) => {
  const scene = el('div', 'scene');
  host.append(scene);
  const stage = createStage(scene);
  const snow = new Snowfall(30, 8);
  app.audio.playMusic('music.title');
  const timers: number[] = [];

  const bubble = el('div', 'bubble');
  place(bubble, 24, 16, 60, 19);
  const hi = el('span', undefined, 'HI!');
  fontCells(hi, 8);
  bubble.append(hi);
  stage.el.append(bubble);

  for (const door of DOORS) {
    const button = el('button', 'door');
    button.type = 'button';
    button.setAttribute('aria-label', door.word);
    place(button, door.x, door.y, DOOR_W, DOOR_H);
    const frame = makeCanvas(DOOR_W, DOOR_H);
    frame.className = 'sprite door-frame';
    drawDoor(frame, door.colour, false);
    const glyph = iconCanvas(door.icon, door.colour, COLOR.snow);
    const picture = spriteEl(glyph, door.scale);
    picture.classList.add('door-icon');
    picture.style.left = `calc(var(--k) * ${(DOOR_W - glyph.width * door.scale) / 2})`;
    picture.style.top = `calc(var(--k) * ${26 - (glyph.height * door.scale) / 2})`;
    const label = el('span', 'door-label', door.word);
    label.style.color = door.colour;
    fontCells(label, 4);
    button.append(frame, picture, label);
    button.addEventListener('click', () => {
      app.audio.play('sfx.door');
      app.audio.duckMusic(0.7);
      drawDoor(frame, door.colour, true);
      timers.push(window.setTimeout(() => app.go(door.id), OPEN_MS));
    });
    stage.el.append(button);
  }

  stage.el.append(createLockButton(() => app.go('grownup')));

  const stop = runLoop((t, dt) => {
    snow.update(dt, t);
    drawHall(stage.g, t, snow);
  });
  return {
    destroy() {
      stop();
      timers.forEach((id) => window.clearTimeout(id));
      stage.destroy();
      scene.remove();
    },
  };
};

