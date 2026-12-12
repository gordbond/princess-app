// M1 placeholders for the four activities: the door's picture and word, and a way back.
// Each is replaced by the real activity in its own module (M3-M6).
import { COLOR, type IconName } from '../core/art';
import { el, fontCells, place, placeCenter } from './dom';
import { iconCanvas, spriteEl } from './draw';
import { runLoop } from './loop';
import { drawFlat, Snowfall } from './scenes';
import { createStage } from './stage';
import type { Mount, ScreenId } from './screens';

const LOOKS: Partial<Record<ScreenId, { word: string; icon: IconName; colour: string; backdrop: string }>> = {
  dance: { word: 'DANCE', icon: 'note', colour: COLOR.pink, backdrop: '#35306f' },
  sing: { word: 'SING', icon: 'mic', colour: COLOR.gold, backdrop: '#4a3a9c' },
  snow: { word: 'SNOW', icon: 'flake', colour: COLOR.ice, backdrop: '#2d2d6e' },
  snap: { word: 'SNAP', icon: 'camera', colour: COLOR.mint, backdrop: '#2f2a5c' },
};

export function mountActivity(id: ScreenId): Mount {
  return (host, app) => {
    const look = LOOKS[id];
    if (!look) throw new Error(`no look for ${id}`);
    const scene = el('div', 'scene');
    host.append(scene);
    const stage = createStage(scene);
    const snow = new Snowfall(35, 21);
    app.audio.stopMusic();

    const picture = spriteEl(iconCanvas(look.icon, look.colour, COLOR.snow), 5);
    picture.classList.add('centered');
    picture.style.left = 'calc(var(--k) * 45)';
    picture.style.top = 'calc(var(--k) * 85)';
    const word = el('div', 'activity-word', look.word);
    word.style.color = look.colour;
    placeCenter(word, 45, 115);
    fontCells(word, 8);

    const back = el('button', 'back tap');
    back.type = 'button';
    back.setAttribute('aria-label', 'Back');
    back.style.background = look.colour;
    place(back, 4, 12, 14, 14);
    back.append(spriteEl(iconCanvas('back', COLOR.snow), 1));
    back.addEventListener('click', () => app.go('hall'));
    stage.el.append(picture, word, back);

    const stop = runLoop((t, dt) => {
      snow.update(dt, t);
      drawFlat(stage.g, look.backdrop, snow);
    });
    return {
      destroy() {
        stop();
        stage.destroy();
        scene.remove();
      },
    };
  };
}
