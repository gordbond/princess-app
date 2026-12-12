import { COLOR } from '../core/art';
import { el, fontCells, place, placeCenter } from './dom';
import { iconCanvas, spriteEl } from './draw';
import { runLoop } from './loop';
import { drawTitle, Snowfall } from './scenes';
import { createStage } from './stage';
import type { Mount } from './screens';

export const mountTitle: Mount = (host, app) => {
  const scene = el('div', 'scene');
  host.append(scene);
  const stage = createStage(scene);
  const snow = new Snowfall(45, 5);

  const words = el('div', 'title-words');
  place(words, 0, 52, 90);
  fontCells(words, 12);
  words.append(el('div', undefined, 'ICE'), el('div', undefined, 'CASTLE'));
  stage.el.append(words);

  const name = app.settings().name;
  if (name !== '') {
    const nameEl = el('div', 'title-name', name);
    place(nameEl, 0, 84, 90);
    fontCells(nameEl, 4);
    stage.el.append(nameEl);
  }

  const go = el('button', 'go tap');
  go.type = 'button';
  placeCenter(go, 62, 172, 44, 21);
  const label = el('span', undefined, 'GO');
  fontCells(label, 8);
  go.append(spriteEl(iconCanvas('play', COLOR.ink), 2), label);
  go.addEventListener('click', () => {
    app.audio.unlock();
    app.go('hall');
  });
  stage.el.append(go);

  // The song is wanted now and starts on the first tap anywhere (iOS needs a tap before any sound).
  app.audio.playMusic('music.title');

  const stop = runLoop((t, dt) => {
    snow.update(dt, t);
    drawTitle(stage.g, t, snow);
  });
  return {
    destroy() {
      stop();
      stage.destroy();
      scene.remove();
    },
  };
};
