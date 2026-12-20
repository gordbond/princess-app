// Freeze Dance. She dances to the music and sees herself on screen in chunky 8-bit pixels (the live front
// camera, never stored or sent) with snow and sparkles bursting where she moves. The music stops with an icy chime and FREEZE!
// appears; ice fills in around the screen while she holds still, and she earns 1 to 5 snowflakes.
import { COLOR, dancerFrames, princessFrames } from '../core/art';
import { DANCE_LOOPS } from '../core/music';
import { MAX_FLAKES, FreezeRound, iceDepths, type RoundEvent } from '../core/freeze';
import { STAGE_H, STAGE_W } from '../core/layout';
import { diffFrames, GRID_H, GRID_W, MotionMeter, motionSpots } from '../core/motion_score';
import { mixHex } from '../core/concert';
import { VIEW_H, VIEW_W } from '../core/picture';
import { mulberry32 } from '../core/particles';
import { CameraError, openFrontCamera, type Camera } from '../platform/camera';
import { createAskBubble } from './ask';
import { blit, fill, iconCanvas, spriteCanvas, spriteEl } from './draw';
import { el, fontCells, place, placeCenter } from './dom';
import { runLoop } from './loop';
import { Snowfall } from './scenes';
import { createStage } from './stage';
import type { Mount } from './screens';

const dancer = dancerFrames().map(spriteCanvas) as [HTMLCanvasElement, HTMLCanvasElement];
const princess = spriteCanvas(princessFrames()[0]);
const flakeOn = iconCanvas('flakesm', COLOR.ice, COLOR.mint);
const flakeOff = iconCanvas('flakesm', '#3a3a8a', '#3a3a8a');
const SPARKLE_COLOURS = [COLOR.snow, COLOR.pink, COLOR.mint, COLOR.ice, COLOR.gold];
/** How often the camera is looked at, in seconds. */
const GRAB_EVERY = 0.066;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  colour: string;
  size: number;
}

const topIce = iceDepths(STAGE_W, 1, 11);
const bottomIce = iceDepths(STAGE_W, 1, 12);
const leftIce = iceDepths(STAGE_H, 1, 13);
const rightIce = iceDepths(STAGE_H, 1, 14);

function drawRoom(g: CanvasRenderingContext2D): void {
  fill(g, '#4a4286', 0, 0, STAGE_W, 40);
  fill(g, '#5b4f92', 0, 40, STAGE_W, 45);
  fill(g, '#6a5a96', 0, 85, STAGE_W, 44);
  fill(g, '#8a7a78', 0, 129, STAGE_W, STAGE_H - 129);
  // The window, with a snowy night outside.
  fill(g, '#d6ccd8', 53, 35, 28, 34);
  fill(g, '#9fb3e0', 55, 37, 24, 14);
  fill(g, '#9fb3e0', 55, 53, 24, 14);
  // The couch.
  fill(g, '#5a6a9c', 0, 99, 46, 28);
  fill(g, '#6a7aa8', 0, 108, 44, 8);
  fill(g, '#4a5a8c', 0, 119, 46, 10);
  // The rug.
  for (let y = 0; y < 22; y += 1) {
    const half = Math.floor(31 * Math.sqrt(1 - ((y - 11) / 11) ** 2));
    fill(g, '#a57590', 45 - half, 148 + y, half * 2, 1);
  }
}

export const mountDance: Mount = (host, app) => {
  const scene = el('div', 'scene');
  host.append(scene);
  const stage = createStage(scene);
  app.audio.stopMusic();

  const rand = mulberry32(Math.floor(Math.random() * 1e9));
  const snow = new Snowfall(25, 51);
  const meter = new MotionMeter();
  const sparks: Spark[] = [];
  let round = new FreezeRound(rand);
  let camera: Camera | null = null;
  let started = false;
  let starting = false;
  let prev: Uint8Array | null = null;
  let grabClock = 0;
  let lastLevel = 0;
  let songIndex = Math.floor(rand() * DANCE_LOOPS.length);
  let iceSoundPlayed = false;
  let gone = false;
  let t = 0;

  const back = el('button', 'back tap');
  back.type = 'button';
  back.setAttribute('aria-label', 'Back');
  back.style.background = COLOR.pink;
  place(back, 4, 12, 14, 14);
  back.append(spriteEl(iconCanvas('back', COLOR.snow), 1));
  back.addEventListener('click', () => app.go('hall'));

  const dance = el('div', 'dance-word', 'DANCE!');
  fontCells(dance, 8);
  const freezeWord = el('div', 'freeze-word', 'FREEZE!');
  fontCells(freezeWord, 9);
  const yay = el('div', 'yay-word', 'YAY!');
  fontCells(yay, 12);
  for (const w of [dance, freezeWord, yay]) {
    place(w, 0, 0, 90);
    w.hidden = true;
  }
  dance.style.top = 'calc(var(--k) * 168)';
  freezeWord.style.top = 'calc(var(--k) * 38)';
  yay.style.top = 'calc(var(--k) * 54)';

  const go = el('button', 'go tap');
  go.type = 'button';
  go.setAttribute('aria-label', 'Go');
  placeCenter(go, 45, 100, 44, 21);
  const goLabel = el('span', undefined, 'GO');
  fontCells(goLabel, 8);
  go.append(spriteEl(iconCanvas('play', COLOR.ink), 2), goLabel);

  // A little camera sign that blinks whenever the camera is on.
  const camSign = el('div', 'cam-sign');
  place(camSign, 70, 12, 14, 9);
  camSign.append(spriteEl(iconCanvas('camera', COLOR.ice), 1), el('span', 'rec'));
  camSign.hidden = true;
  const ask = createAskBubble(stage.el, 26, 28);
  stage.el.append(back, dance, freezeWord, yay, go, camSign);

  const startMusic = (): void => {
    app.audio.playMusic(DANCE_LOOPS[songIndex % DANCE_LOOPS.length] as (typeof DANCE_LOOPS)[number]);
    songIndex += 1;
  };

  const showWords = (): void => {
    dance.hidden = !started || round.phase !== 'dance';
    freezeWord.hidden = !started || round.phase !== 'freeze';
    yay.hidden = !started || round.phase !== 'reward';
    go.hidden = started;
    camSign.hidden = !camera;
  };

  const burst = (x: number, y: number, n: number): void => {
    for (let i = 0; i < n && sparks.length < 160; i += 1) {
      sparks.push({
        x,
        y,
        vx: (rand() - 0.5) * 36,
        vy: -8 - rand() * 28,
        life: 0.8 + rand() * 0.9,
        colour: SPARKLE_COLOURS[Math.floor(rand() * SPARKLE_COLOURS.length)] as string,
        size: rand() < 0.3 ? 3 : 2,
      });
    }
  };

  const begin = (): void => {
    started = true;
    round = new FreezeRound(rand);
    meter.reset();
    prev = null;
    iceSoundPlayed = false;
    startMusic();
    showWords();
  };

  const reset = (): void => {
    camera?.close();
    camera = null;
    started = false;
    starting = false;
    prev = null;
    app.audio.stopMusic();
    showWords();
  };

  go.addEventListener('click', () => {
    if (starting || started) return;
    starting = true;
    ask.hidden = true;
    // The camera is opened straight from this tap, so iOS shows its permission pop-up.
    openFrontCamera(stage.el).then(
      (opened) => {
        if (gone) {
          opened.close();
          return;
        }
        camera = opened;
        starting = false;
        begin();
      },
      (err: unknown) => {
        starting = false;
        if (gone) return;
        // Without a camera the dance still works (it just can't see her): the grown-up picture says why.
        if (err instanceof CameraError) ask.hidden = false;
        begin();
      },
    );
  });

  // When the phone sleeps or the app is switched away, the camera is switched off.
  const onHide = (): void => {
    if (document.hidden) reset();
  };
  document.addEventListener('visibilitychange', onHide);

  const handle = (event: RoundEvent): void => {
    if (event === 'freeze') {
      app.audio.stopMusic(); // the music stops with an icy chime
      app.audio.play('sfx.freeze_sting');
      iceSoundPlayed = false;
    } else if (event === 'reward') {
      app.audio.play('sfx.reward_burst');
      burst(45, 100, 60);
    } else if (event === 'dance') {
      startMusic();
    }
    showWords();
  };

  const drawIce = (g: CanvasRenderingContext2D, fillAmount: number): void => {
    if (fillAmount <= 0) return;
    const shade = (d: number): string => (d % 3 === 0 ? COLOR.snow : COLOR.ice);
    const solid = Math.round(fillAmount * 4);
    for (let x = 0; x < STAGE_W; x += 1) {
      const top = Math.round((topIce[x] as number) * fillAmount) + solid;
      const bottom = Math.round((bottomIce[x] as number) * fillAmount) + solid;
      fill(g, shade(top), x, 0, 1, top);
      fill(g, shade(bottom), x, STAGE_H - bottom, 1, bottom);
    }
    for (let y = 0; y < STAGE_H; y += 1) {
      const left = Math.round((leftIce[y] as number) * fillAmount) + solid;
      const right = Math.round((rightIce[y] as number) * fillAmount) + solid;
      fill(g, shade(left), 0, y, left, 1);
      fill(g, shade(right), STAGE_W - right, y, right, 1);
    }
  };

  const drawBlocks = (g: CanvasRenderingContext2D, progress: number): void => {
    const lit = Math.round(progress * 14);
    for (let i = 0; i < 14; i += 1) fill(g, i < lit ? COLOR.pink : '#4a4a78', Math.round(13 + i * 4.6), 181, 4, 4);
  };

  const drawFlakeMeter = (g: CanvasRenderingContext2D, lit: number): void => {
    fill(g, '#26264a', 20, 159, 68, 20);
    for (let i = 0; i < MAX_FLAKES; i += 1) blit(g, i < lit ? flakeOn : flakeOff, 25 + i * 13, 165);
  };

  const stop = runLoop((_, dt) => {
    t += dt;
    snow.update(dt, t);

    if (started) {
      // Look at the camera about 15 times a second and measure how much moved.
      grabClock += dt;
      if (camera && grabClock >= GRAB_EVERY) {
        grabClock = 0;
        const frame = camera.grab();
        if (frame) {
          if (prev && prev.length === frame.length) {
            const diff = diffFrames(prev, frame);
            meter.update(diff.level);
            lastLevel = diff.level;
            if (round.phase === 'dance') {
              const spots = motionSpots(diff.changed, GRID_W, GRID_H, Math.min(6, Math.ceil(diff.level * 30)), rand);
              for (const s of spots) burst(s.x * STAGE_W, s.y * STAGE_H, 1);
            }
          }
          prev = frame;
        }
      } else if (!camera) {
        // No camera: she is treated as moving a little, so every round still goes round and earns a few flakes.
        meter.update(0.03);
        lastLevel = 0.12;
        if (round.phase === 'dance' && rand() < dt * 6) burst(rand() * STAGE_W, 60 + rand() * 80, 2);
      }
      const event = round.update(dt, meter.stillness);
      if (event) handle(event);
      if (round.phase === 'freeze' && !iceSoundPlayed && round.time > 0.5) {
        iceSoundPlayed = true;
        app.audio.play('sfx.ice_fill');
      }
    }

    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 22 * dt;
      s.life -= dt;
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) if ((sparks[i] as Spark).life <= 0) sparks.splice(i, 1);

    // ---- the picture
    const g = stage.g;
    const phase = started ? round.phase : 'dance';
    // She sees herself in the camera, in chunky pixels; the room and silhouette are only for when there is no picture.
    const picture = camera?.picture() ?? null;
    if (picture) {
      g.drawImage(picture, 0, 0, VIEW_W * 2, VIEW_H * 2);
    } else drawRoom(g);
    // Frozen rooms go blue-grey.
    const ice = started ? round.iceFill : 0;
    if (phase !== 'dance' || ice > 0) {
      g.globalAlpha = 0.28 + ice * 0.2;
      fill(g, '#aab8d8', 0, 0, STAGE_W, STAGE_H);
      g.globalAlpha = 1;
    }
    // Ambient notes while the music plays.
    if (phase === 'dance') {
      for (let i = 0; i < 4; i += 1) {
        const x = 20 + i * 17 + Math.sin(t * 1.5 + i) * 3;
        const y = 22 + ((i * 13) % 20) + Math.sin(t * 2 + i * 2) * 4;
        fill(g, SPARKLE_COLOURS[(i + 1) % 5] as string, Math.round(x), Math.round(y) + 4, 3, 2);
        fill(g, SPARKLE_COLOURS[(i + 1) % 5] as string, Math.round(x) + 2, Math.round(y), 1, 5);
      }
    }
    // With no picture, a dark silhouette stands in for her: it bounces more the more she moves, and stands still in the freeze.
    const moving = started && phase === 'dance' ? Math.min(1, lastLevel * 6) : 0;
    const bounce = Math.round(Math.abs(Math.sin(t * 7)) * moving * 6);
    const pose = phase === 'reward' ? Math.floor(t * 4) % 2 : moving > 0.08 ? Math.floor(t * 4) % 2 : 0;
    const frozen = phase === 'freeze' ? ice : 0;
    if (!picture) blit(g, dancer[pose] as HTMLCanvasElement, 31, 88 - bounce, 2);
    if (!picture && frozen > 0) {
      g.globalAlpha = 0.45 * frozen;
      fill(g, COLOR.snow, 28, 86, 34, 44);
      g.globalAlpha = 1;
      g.fillStyle = COLOR.snow;
      g.fillRect(28, 86, 34, 1);
      g.fillRect(28, 129, 34, 1);
      g.fillRect(28, 86, 1, 44);
      g.fillRect(61, 86, 1, 44);
    }
    snow.draw(g, '#e6ecff');
    for (const s of sparks) {
      g.globalAlpha = Math.min(1, s.life * 2);
      fill(g, s.colour, Math.round(s.x), Math.round(s.y), s.size, s.size);
      if (s.size === 3) fill(g, s.colour, Math.round(s.x) + 1, Math.round(s.y) - 1, 1, 5);
    }
    g.globalAlpha = 1;
    // A darker band at the bottom for the words and meters (drawn before them, so they stay bright).
    g.globalAlpha = 0.5;
    fill(g, mixHex('#181547', '#000000', 0.2), 0, 162, STAGE_W, 33);
    g.globalAlpha = 1;
    if (started) drawIce(g, ice);
    if (started && phase === 'dance') drawBlocks(g, round.danceProgress);
    if (started && phase !== 'dance') {
      blit(g, princess, 4, 163);
      drawFlakeMeter(g, round.liveFlakes());
    }
    // The words bounce a little.
    dance.style.transform = `translateY(calc(var(--k) * ${-Math.round(Math.abs(Math.sin(t * 6)) * 2)}))`;
  });

  return {
    destroy() {
      gone = true;
      stop();
      document.removeEventListener('visibilitychange', onHide);
      camera?.close();
      camera = null;
      app.audio.stopMusic();
      stage.destroy();
      scene.remove();
    },
  };
};
