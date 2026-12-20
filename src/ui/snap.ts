// Picture Post. GO opens the camera (from her tap, so iOS can ask), and she sees herself in chunky
// pixels. The heart shutter takes the picture; a sending scene plays while it is worked on, then
// hearts pop in one at a time (always 3 to 5) and the picture melts away. The picture is held in
// memory only and dropped; nothing is saved or sent.
import { castle, COLOR, princessFrames } from '../core/art';
import { heartsForPicture, MAX_HEARTS } from '../core/hearts';
import { STAGE_H, STAGE_W } from '../core/layout';
import { auroraY, mulberry32 } from '../core/particles';
import { VIEW_H, VIEW_W } from '../core/picture';
import type { SfxKey } from '../core/sfx';
import { CameraError, openCamera, type Camera, type Facing } from '../platform/camera';
import { createAskBubble } from './ask';
import { blit, fill, fillCircle, iconCanvas, makeCanvas, spriteCanvas, spriteEl } from './draw';
import { el, fontCells, place, placeCenter } from './dom';
import { runLoop } from './loop';
import { Snowfall } from './scenes';
import { createStage } from './stage';
import type { Mount } from './screens';

type Phase = 'ready' | 'live' | 'sending' | 'hearts';

/** How long the sending scene lasts, in seconds. */
const SEND_S = 2.4;
const FIRST_HEART_S = 0.6;
const HEART_EVERY_S = 0.5;
const MELT_FROM_S = 0.8;
const MELT_S = 3;
const FLASH_S = 0.3;
const FLAKES = 5;

const castleArt = spriteCanvas(castle());
const princess = spriteCanvas(princessFrames()[1]);
const flakeOn = iconCanvas('flakesm', COLOR.snow, COLOR.mint);
const flakeOff = iconCanvas('flakesm', '#3a3a8a', '#3a3a8a');
const heartOn = iconCanvas('heartbig', COLOR.pink);
const heartFlash = iconCanvas('heartbig', COLOR.snow);
const heartOff = iconCanvas('heartbig', '#5a5a7a');
const FLOATERS = [COLOR.pink, COLOR.snow, COLOR.gold, COLOR.lilac].map((c) => iconCanvas('heart', c));

/** The sunburst behind the hearts: which of 16 rays each cell is in, worked out once. */
const rayAngle = new Float32Array(STAGE_W * STAGE_H);
for (let y = 0; y < STAGE_H; y += 1) for (let x = 0; x < STAGE_W; x += 1) rayAngle[y * STAGE_W + x] = Math.atan2(y - 80, x - 45);
const burst = makeCanvas(STAGE_W, STAGE_H);
const burstG = burst.getContext('2d');
const burstImage = burstG?.createImageData(STAGE_W, STAGE_H);
const RAY_A = [0x86, 0x70, 0xd8];
const RAY_B = [0x74, 0x5e, 0xc8];

function drawBurst(g: CanvasRenderingContext2D, t: number): void {
  if (!burstG || !burstImage) return;
  const px = burstImage.data;
  const spin = t * 0.25;
  for (let i = 0; i < rayAngle.length; i += 1) {
    const ray = Math.floor(((rayAngle[i] as number) + spin + 10 * Math.PI) / (Math.PI / 8)) % 2 === 0 ? RAY_A : RAY_B;
    px[i * 4] = ray[0] as number;
    px[i * 4 + 1] = ray[1] as number;
    px[i * 4 + 2] = ray[2] as number;
    px[i * 4 + 3] = 255;
  }
  burstG.putImageData(burstImage, 0, 0);
  g.drawImage(burst, 0, 0);
}

interface Floater {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  art: HTMLCanvasElement;
}

/** A framed picture, tilted a little, with the photo cropped square inside it. */
function drawPolaroid(g: CanvasRenderingContext2D, photo: HTMLCanvasElement, cx: number, cy: number, scale: number, show: number, alpha: number): void {
  g.save();
  g.globalAlpha = alpha;
  g.translate(cx, cy);
  g.rotate(-0.12);
  g.scale(scale, scale);
  // `show` (0 to 1) is how much is left of it: the picture melts from the bottom up.
  g.beginPath();
  g.rect(-20, -23, 40, 46 * show);
  g.clip();
  fill(g, COLOR.snow, -20, -23, 40, 46);
  fill(g, '#cfd8f0', -20, 20, 40, 3);
  g.drawImage(photo, 0, (VIEW_H - VIEW_W) / 2, VIEW_W, VIEW_W, -17, -20, 34, 34);
  blit(g, flakeOff, -4, 15);
  g.restore();
}

export const mountSnap: Mount = (host, app) => {
  const scene = el('div', 'scene');
  host.append(scene);
  const stage = createStage(scene);
  app.audio.stopMusic();

  const rand = mulberry32(Math.floor(Math.random() * 1e9));
  const snow = new Snowfall(25, 77);
  const floaters: Floater[] = [];
  let camera: Camera | null = null;
  let facing: Facing = 'user';
  let phase: Phase = 'ready';
  let busy = false;
  let gone = false;
  let t = 0;
  let phaseT = 0;
  let photo: HTMLCanvasElement | null = null;
  let hearts = 3;
  let popped = 0;
  let flash = 0;
  let sendTwinkles = 0;

  const back = el('button', 'back tap');
  back.type = 'button';
  back.setAttribute('aria-label', 'Back');
  back.style.background = COLOR.mint;
  place(back, 4, 12, 14, 14);
  back.append(spriteEl(iconCanvas('back', COLOR.snow), 1));
  back.addEventListener('click', () => app.go('hall'));

  const go = el('button', 'go tap');
  go.type = 'button';
  go.setAttribute('aria-label', 'Go');
  placeCenter(go, 45, 100, 44, 21);
  const goLabel = el('span', undefined, 'GO');
  fontCells(goLabel, 8);
  go.append(spriteEl(iconCanvas('play', COLOR.ink), 2), goLabel);

  const ask = createAskBubble(stage.el, 26, 28);

  // The hint box at the top right: a heart and a question mark (how many will she get?).
  const hint = el('div', 'bubble snap-hint');
  place(hint, 50, 12, 36, 14);
  hint.append(spriteEl(iconCanvas('heartbig', COLOR.pink), 1), el('span', undefined, '?'));
  fontCells(hint.lastElementChild as HTMLElement, 5);

  const camSign = el('div', 'cam-sign');
  place(camSign, 30, 15, 14, 9);
  camSign.append(spriteEl(iconCanvas('camera', COLOR.ice), 1), el('span', 'rec'));

  const snapWord = el('div', 'dance-word', 'SNAP!');
  fontCells(snapWord, 8);
  place(snapWord, 0, 149, 90);

  const shutter = el('button', 'shutter tap');
  shutter.type = 'button';
  shutter.setAttribute('aria-label', 'Snap');
  placeCenter(shutter, 45, 176, 28, 28);
  const disc = makeCanvas(28, 28);
  const dg = disc.getContext('2d');
  if (dg) {
    fillCircle(dg, COLOR.pink, 14, 14, 14);
    fillCircle(dg, '#f4f8ff', 14, 14, 11);
    blit(dg, iconCanvas('heartbig', COLOR.pink), 6, 7);
  }
  shutter.append(spriteEl(disc, 1));

  const flip = el('button', 'flip-btn tap');
  flip.type = 'button';
  flip.setAttribute('aria-label', 'Flip');
  placeCenter(flip, 75, 176, 16, 16);
  flip.append(spriteEl(iconCanvas('flip', COLOR.snow), 1));

  const yay = el('div', 'yay-word', 'YAY!');
  fontCells(yay, 12);
  place(yay, 0, 14, 90);

  const again = el('button', 'again-btn tap');
  again.type = 'button';
  again.setAttribute('aria-label', 'Snap');
  place(again, 42, 148, 22, 26);
  again.append(spriteEl(iconCanvas('camera', COLOR.ink), 1.5), el('span', undefined, 'SNAP'));
  fontCells(again.lastElementChild as HTMLElement, 3);
  const home = el('button', 'home-btn tap');
  home.type = 'button';
  home.setAttribute('aria-label', 'Home');
  place(home, 66, 148, 22, 26);
  home.append(spriteEl(iconCanvas('castlesm', COLOR.ink, COLOR.gold), 1.5), el('span', undefined, 'HOME'));
  fontCells(home.lastElementChild as HTMLElement, 3);

  stage.el.append(back, hint, camSign, snapWord, shutter, flip, go, yay, again, home);

  const sfx = (key: SfxKey): void => app.audio.play(key);

  const show = (): void => {
    const live = phase === 'live';
    go.hidden = phase !== 'ready';
    hint.hidden = !live;
    snapWord.hidden = !live;
    shutter.hidden = !live;
    flip.hidden = !live;
    camSign.hidden = !camera;
    yay.hidden = phase !== 'hearts';
    again.hidden = phase !== 'hearts';
    home.hidden = phase !== 'hearts';
  };

  const dropPhoto = (): void => {
    photo = null;
  };

  const closeCamera = (): void => {
    camera?.close();
    camera = null;
  };

  const reset = (): void => {
    closeCamera();
    dropPhoto();
    busy = false;
    phase = 'ready';
    show();
  };

  /** Opens the camera facing `side`. Must run straight from a tap. */
  const start = async (side: Facing): Promise<void> => {
    if (busy) return;
    busy = true;
    ask.hidden = true;
    closeCamera();
    try {
      const opened = await openCamera(stage.el, side);
      if (gone) {
        opened.close();
        return;
      }
      camera = opened;
      facing = side;
      phase = 'live';
    } catch (err) {
      if (gone) return;
      if (!(err instanceof CameraError)) throw err;
      // No camera: the grown-up picture says why. A back camera that is missing just goes back to the front one.
      if (side === 'environment') {
        busy = false;
        await start('user');
        return;
      }
      ask.hidden = false;
      phase = 'ready';
    } finally {
      busy = false;
    }
    show();
  };

  go.addEventListener('click', () => {
    ask.hidden = true;
    void start('user');
  });
  flip.addEventListener('click', () => void start(facing === 'user' ? 'environment' : 'user'));
  again.addEventListener('click', () => {
    dropPhoto();
    floaters.length = 0;
    phase = 'live';
    show();
  });
  home.addEventListener('click', () => app.go('hall'));

  shutter.addEventListener('click', () => {
    const frame = camera?.frame();
    const shown = camera?.picture();
    if (!frame || !shown) return; // no picture yet: tap again
    const copy = makeCanvas(VIEW_W, VIEW_H);
    copy.getContext('2d')?.drawImage(shown, 0, 0);
    photo = copy;
    hearts = heartsForPicture(frame.data, VIEW_W, VIEW_H);
    popped = 0;
    sendTwinkles = 0;
    flash = FLASH_S;
    sfx('sfx.shutter');
    phase = 'sending';
    phaseT = 0;
    show();
    sfx('sfx.whoosh');
  });

  const onHide = (): void => {
    if (document.hidden) reset();
  };
  document.addEventListener('visibilitychange', onHide);

  const pop = (): void => {
    popped += 1;
    sfx(`sfx.heart_${popped}` as SfxKey);
    for (let i = 0; i < 5; i += 1) {
      floaters.push({
        x: 6 + (popped - 1) * 16 + 7,
        y: 117,
        vx: (rand() - 0.5) * 18,
        vy: -10 - rand() * 14,
        life: 1 + rand(),
        art: FLOATERS[Math.floor(rand() * FLOATERS.length)] as HTMLCanvasElement,
      });
    }
    if (popped === hearts && hearts === MAX_HEARTS) sfx('sfx.fanfare');
  };

  const drawLive = (g: CanvasRenderingContext2D): void => {
    const picture = camera?.picture() ?? null;
    if (picture) g.drawImage(picture, 0, 0, VIEW_W * 2, VIEW_H * 2);
    else fill(g, '#2f2a5c', 0, 0, STAGE_W, STAGE_H);
    // A darker band at the bottom for the shutter.
    g.globalAlpha = 0.55;
    fill(g, '#181547', 0, 146, STAGE_W, STAGE_H - 146);
    g.globalAlpha = 1;
    // Viewfinder corners, each with a small flake.
    for (const [x, y, dx, dy] of [[6, 34, 1, 1], [84, 34, -1, 1], [6, 138, 1, -1], [84, 138, -1, -1]] as const) {
      fill(g, COLOR.snow, dx > 0 ? x : x - 2, y, 2, 1);
      fill(g, COLOR.snow, x, dy > 0 ? y : y - 12, 2, 12);
      fill(g, COLOR.snow, dx > 0 ? x : x - 12, dy > 0 ? y : y - 2, 12, 2);
      blit(g, flakeOn, dx > 0 ? x + 3 : x - 12, dy > 0 ? y + 3 : y - 12);
    }
  };

  const drawSending = (g: CanvasRenderingContext2D): void => {
    fill(g, COLOR.night, 0, 0, STAGE_W, 70);
    fill(g, COLOR.dusk, 0, 70, STAGE_W, 55);
    fill(g, COLOR.ground, 0, 125, STAGE_W, STAGE_H - 125);
    for (let x = 0; x < STAGE_W; x += 2) {
      const y = auroraY(x, t, 20, 8);
      fill(g, COLOR.teal, x, y, 2, 7);
      fill(g, COLOR.mauve, x, y + 7, 2, 5);
    }
    blit(g, castleArt, 10, 18, 2);
    snow.draw(g);
    // The picture rises towards the castle and shrinks, with flakes filling below.
    const p = Math.min(1, phaseT / SEND_S);
    const ease = 1 - (1 - p) ** 2;
    if (photo) drawPolaroid(g, photo, 45, 150 - ease * 70, 1.3 - ease * 0.6, 1, 1 - Math.max(0, p - 0.85) * 6);
    const lit = Math.min(FLAKES, Math.floor(p * (FLAKES + 0.99)));
    for (let i = 0; i < FLAKES; i += 1) blit(g, i < lit ? flakeOn : flakeOff, 20 + i * 12, 171);
  };

  const drawHearts = (g: CanvasRenderingContext2D): void => {
    drawBurst(g, t);
    // The picture melts away: it shrinks from the bottom and drips.
    if (photo) {
      const melt = Math.min(1, Math.max(0, (phaseT - MELT_FROM_S) / MELT_S));
      if (melt >= 1) dropPhoto();
      else {
        drawPolaroid(g, photo, 20, 155, 0.75, 1 - melt, 0.85 - melt * 0.4);
        g.fillStyle = '#c6e9ff';
        for (let i = 0; i < 4; i += 1) g.fillRect(9 + i * 6, 172 + Math.floor(melt * (10 + i * 4)) % 14, 2, 4);
      }
    }
    blit(g, princess, 22, 40 + Math.round(Math.abs(Math.sin(t * 5)) * 2), 3);
    g.globalAlpha = 0.9;
    fill(g, '#26264a', 4, 111, 82, 27);
    g.globalAlpha = 1;
    for (let i = 0; i < MAX_HEARTS; i += 1) {
      const lit = i < popped;
      const fresh = lit && i === popped - 1 && phaseT - (FIRST_HEART_S + i * HEART_EVERY_S) < 0.18;
      blit(g, lit ? (fresh ? heartFlash : heartOn) : heartOff, 6 + i * 16, 117);
    }
    for (const f of floaters) {
      g.globalAlpha = Math.min(1, f.life);
      blit(g, f.art, Math.round(f.x), Math.round(f.y));
    }
    g.globalAlpha = 1;
    snow.draw(g, '#ffffff');
  };

  const stop = runLoop((_, dt) => {
    t += dt;
    phaseT += dt;
    snow.update(dt, t);
    if (flash > 0) flash -= dt;

    if (phase === 'sending') {
      if (phaseT >= (sendTwinkles + 1) * 0.55 && sendTwinkles < 4) {
        sendTwinkles += 1;
        sfx('sfx.twinkle');
      }
      if (phaseT >= SEND_S) {
        phase = 'hearts';
        phaseT = 0;
        show();
      }
    } else if (phase === 'hearts' && popped < hearts && phaseT >= FIRST_HEART_S + popped * HEART_EVERY_S) pop();

    for (const f of floaters) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 12 * dt;
      f.life -= dt;
    }
    for (let i = floaters.length - 1; i >= 0; i -= 1) if ((floaters[i] as { life: number }).life <= 0) floaters.splice(i, 1);

    const g = stage.g;
    if (phase === 'ready') fill(g, '#2f2a5c', 0, 0, STAGE_W, STAGE_H);
    else if (phase === 'live') drawLive(g);
    else if (phase === 'sending') drawSending(g);
    else drawHearts(g);
    if (phase === 'ready') snow.draw(g, '#d9e6ff');
    if (flash > 0) {
      g.globalAlpha = Math.min(1, flash / FLASH_S);
      fill(g, '#ffffff', 0, 0, STAGE_W, STAGE_H);
      g.globalAlpha = 1;
    }
    snapWord.style.transform = `translateY(calc(var(--k) * ${-Math.round(Math.abs(Math.sin(t * 6)) * 2)}))`;
  });
  show();

  return {
    destroy() {
      gone = true;
      stop();
      document.removeEventListener('visibilitychange', onHide);
      closeCamera();
      dropPhoto();
      stage.destroy();
      scene.remove();
    },
  };
};
