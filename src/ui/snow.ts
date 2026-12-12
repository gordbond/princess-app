// Make It Snow: a snow globe. BLOW uses the mic level and SHAKE uses the motion sensor
// to whip up a storm. Neither records anything, and both switch off when she leaves.
import { castle, COLOR } from '../core/art';
import { activeFlakes, GLOBE_CX, GLOBE_CY, GLOBE_R, GROUND_Y, insideGlobe, makeGlobeSnow, stepGlobe } from '../core/globe';
import { mulberry32 } from '../core/particles';
import { litBlocks, METER_BLOCKS, MicLevel, ShakeMeter, Storm, WindGate } from '../core/storm';
import { openLevelMeter, type LevelMeter } from '../platform/mic';
import { requestMotion, watchMotion } from '../platform/motion';
import { blit, fill, fillCircle, iconCanvas, spriteCanvas, spriteEl } from './draw';
import { el, fontCells, place } from './dom';
import { runLoop } from './loop';
import { createStage } from './stage';
import type { Mount } from './screens';

const castleArt = spriteCanvas(castle());

function drawGlobe(g: CanvasRenderingContext2D, flakes: ReturnType<typeof makeGlobeSnow>, count: number): void {
  // Base, drawn first so the glass sits on it.
  for (let y = 105; y <= 120; y += 1) {
    const grow = Math.round(((y - 105) / 15) * 5);
    fill(g, '#d39a2e', 22 - grow, y, 46 + grow * 2, 1);
  }
  fill(g, COLOR.gold, 27, 110, 36, 4);
  // Glass rim and the night inside it, brightest near the middle.
  fillCircle(g, COLOR.ice, GLOBE_CX, GLOBE_CY, GLOBE_R);
  fillCircle(g, '#181847', GLOBE_CX, GLOBE_CY, GLOBE_R - 2);
  fillCircle(g, '#1c1c52', GLOBE_CX - 1, GLOBE_CY - 1, GLOBE_R - 8);
  fillCircle(g, '#21215e', GLOBE_CX - 2, GLOBE_CY - 2, GLOBE_R - 14);
  fillCircle(g, '#26266a', GLOBE_CX - 3, GLOBE_CY - 3, GLOBE_R - 20);
  // Snowy ground inside the glass.
  fillCircle(g, COLOR.snow, GLOBE_CX, GLOBE_CY, GLOBE_R - 2, GROUND_Y, 200);
  blit(g, castleArt, 28, GROUND_Y - 32);
  // A glint on the glass.
  fill(g, '#5d5aa0', 17, 48, 2, 8);
  fill(g, '#5d5aa0', 19, 46, 2, 2);
  // The flakes.
  g.fillStyle = COLOR.snow;
  for (let i = 0; i < count; i += 1) {
    const f = flakes[i];
    if (f && insideGlobe(f.x, f.y, 0.5)) g.fillRect(Math.floor(f.x), Math.floor(f.y), f.size, f.size);
  }
}

function drawMeter(g: CanvasRenderingContext2D, lit: number): void {
  for (let i = 0; i < METER_BLOCKS; i += 1) fill(g, i < lit ? COLOR.snow : '#7a65c0', 6 + i * 8, 174, 6, 6);
}

export const mountSnow: Mount = (host, app) => {
  const scene = el('div', 'scene');
  host.append(scene);
  const stage = createStage(scene);
  app.audio.stopMusic();

  const rand = mulberry32(31);
  const flakes = makeGlobeSnow(150, rand);
  const storm = new Storm();
  const shake = new ShakeMeter();
  let mic = new MicLevel();
  let wind = new WindGate();
  let meter: LevelMeter | null = null;
  let stopMotion: (() => void) | null = null;
  let micLevel = 0;
  let windUntil = 0;
  let gone = false;

  const card = (cls: string, icon: 'wind' | 'shake', word: string, x: number): HTMLButtonElement => {
    const b = el('button', `card-btn ${cls}`);
    b.type = 'button';
    b.setAttribute('aria-label', word);
    place(b, x, 134, 34, 34);
    const picture = spriteEl(iconCanvas(icon, COLOR.ink), 2);
    const label = el('span', 'card-label', word);
    fontCells(label, 4);
    b.append(picture, label);
    stage.el.append(b);
    return b;
  };
  const blowCard = card('blow', 'wind', 'BLOW', 7);
  const shakeCard = card('shake', 'shake', 'SHAKE', 49);
  const rec = el('span', 'rec');
  blowCard.append(rec);

  // Shown when the mic or motion is refused: a picture of a grown-up and a lock, never a word.
  const ask = el('div', 'bubble ask');
  place(ask, 26, 4, 38, 22);
  ask.append(spriteEl(iconCanvas('grownup', COLOR.violet), 1.5), spriteEl(iconCanvas('lock', COLOR.violet), 1.5));
  ask.hidden = true;
  stage.el.append(ask);

  const back = el('button', 'back tap');
  back.type = 'button';
  back.setAttribute('aria-label', 'Back');
  back.style.background = '#6ec3f0';
  place(back, 4, 12, 14, 14);
  back.append(spriteEl(iconCanvas('back', COLOR.snow), 1));
  back.addEventListener('click', () => app.go('hall'));
  stage.el.append(back);

  const stopBlow = (): void => {
    meter?.close();
    meter = null;
    micLevel = 0;
    blowCard.classList.remove('on');
  };
  const stopShake = (): void => {
    stopMotion?.();
    stopMotion = null;
    shakeCard.classList.remove('on');
  };

  blowCard.addEventListener('click', () => {
    if (meter) {
      stopBlow();
      return;
    }
    ask.hidden = true;
    // The mic is opened straight from this tap, so iOS shows its permission pop-up.
    openLevelMeter(app.audio).then(
      (opened) => {
        if (gone || meter) {
          opened.close();
          return;
        }
        meter = opened;
        mic = new MicLevel();
        wind = new WindGate();
        blowCard.classList.add('on');
      },
      () => {
        if (!gone) ask.hidden = false;
      },
    );
  });

  shakeCard.addEventListener('click', () => {
    if (stopMotion) {
      stopShake();
      return;
    }
    ask.hidden = true;
    requestMotion().then((access) => {
      if (gone || stopMotion) return;
      if (access !== 'granted') {
        ask.hidden = false;
        return;
      }
      stopMotion = watchMotion((x, y, z) => {
        if (shake.update(x, y, z, performance.now() / 1000)) app.audio.play('sfx.jingle');
      });
      shakeCard.classList.add('on');
    });
  });

  // When the phone sleeps or the app is switched away, the mic and sensor are switched off.
  const onHide = (): void => {
    if (document.hidden) {
      stopBlow();
      stopShake();
    }
  };
  document.addEventListener('visibilitychange', onHide);

  const stop = runLoop((t, dt) => {
    const now = performance.now() / 1000;
    if (meter) {
      micLevel = mic.update(meter.read(), now < windUntil);
      if (wind.update(micLevel, now)) {
        app.audio.play('sfx.wind');
        windUntil = now + 2.7;
      }
    }
    storm.update(Math.max(micLevel, shake.level(now)), dt);
    stepGlobe(flakes, dt, t, storm.level, rand);
    const g = stage.g;
    for (let i = 0; i < 4; i += 1) fill(g, ['#2d2a6a', '#352f78', '#3f349a', '#5646a8'][i] as string, 0, i * 49, 90, 49);
    drawGlobe(g, flakes, activeFlakes(storm.level, flakes.length));
    drawMeter(g, litBlocks(storm.level));
  });

  return {
    destroy() {
      gone = true;
      stop();
      stopBlow();
      stopShake();
      document.removeEventListener('visibilitychange', onHide);
      stage.destroy();
      scene.remove();
    },
  };
};

