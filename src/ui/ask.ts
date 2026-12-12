// "Ask a grown-up": a picture of a grown-up and a lock, shown when the mic or a sensor is refused
// or the Songbook is full. It never has a word in it.
import { COLOR } from '../core/art';
import { el, place } from './dom';
import { iconCanvas, spriteEl } from './draw';

export function createAskBubble(stage: HTMLElement, x = 26, y = 4): HTMLElement {
  const ask = el('div', 'bubble ask');
  place(ask, x, y, 38, 22);
  ask.append(spriteEl(iconCanvas('grownup', COLOR.violet), 1.5), spriteEl(iconCanvas('lock', COLOR.violet), 1.5));
  ask.hidden = true;
  stage.append(ask);
  return ask;
}
