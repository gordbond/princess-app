// The Royal Concert. SING opens the mic and records her singing (the voice grows ice crystals and
// the pitch moves the aurora). When she stops, the mic closes, the song plays back with a sparkly
// echo and applause, and a heart keeps it in the Songbook. Nothing is stored unless she taps the heart.
import { crystalHeights, energyWindows, litSegments, METER_SEGMENTS, sparkleTimes } from '../core/concert';
import { auroraY, makeStars } from '../core/particles';
import { COLOR, princessFrames } from '../core/art';
import { STAGE_H, STAGE_W } from '../core/layout';
import { estimatePitch, pitchPosition } from '../core/pitch';
import { hasRoom, isLongEnough, isQuotaError, MAX_SONG_MS, stepIndex } from '../core/songs';
import { MicLevel, Storm } from '../core/storm';
import type { VoicePlayback } from '../platform/audio';
import { MicError } from '../platform/mic';
import { READ_SIZE, startRecording, type VoiceRecording } from '../platform/recorder';
import { addSong, getSong, songKeys } from '../platform/songs';
import { createAskBubble } from './ask';
import { blit, fill, iconCanvas, spriteCanvas, spriteEl } from './draw';
import { el, fontCells, place, placeCenter } from './dom';
import { runLoop } from './loop';
import { Snowfall } from './scenes';
import { createStage } from './stage';
import type { Mount } from './screens';

const princess = spriteCanvas(princessFrames()[0]);
const stars = makeStars(30, STAGE_W, 60, 17);
const MIC_CX = 45;
const MIC_CY = 81;
const AURORA = [
  { a: '#4b9494', b: '#9a6797' }, // low notes: cool
  { a: '#9a6797', b: '#6ec3f0' }, // middle
  { a: '#d39a2e', b: '#6ff2d6' }, // high notes: warm
];

interface Pending {
  blob: Blob;
  mime: string;
  durationMs: number;
}

type Mode = 'idle' | 'starting' | 'recording' | 'review';

function curtainHalfWidth(y: number): number {
  return 14 + Math.min(y, 26) * 0.7;
}

export const mountSing: Mount = (host, app) => {
  const scene = el('div', 'scene');
  host.append(scene);
  const stage = createStage(scene);
  app.audio.stopMusic();

  const snow = new Snowfall(25, 41);
  const crystals = new Storm();
  const voice = new MicLevel();
  const pitchBuf = new Float32Array(READ_SIZE);
  let mode: Mode = 'idle';
  let recording: VoiceRecording | null = null;
  let startedAt = 0;
  let pitch = 0.5;
  let frame = 0;
  let pending: Pending | null = null;
  let kept = false;
  let songs: string[] = [];
  let browse = 0;
  let playback: VoicePlayback | null = null;
  let gone = false;

  // ---- controls
  const back = el('button', 'back tap');
  back.type = 'button';
  back.setAttribute('aria-label', 'Back');
  back.style.background = COLOR.gold;
  place(back, 4, 12, 14, 14);
  back.append(spriteEl(iconCanvas('back', COLOR.snow), 1));
  back.addEventListener('click', () => app.go('hall'));

  const word = el('div', 'sing-word', 'SING!');
  fontCells(word, 8);
  placeCenter(word, 45, 54);

  const mic = el('button', 'mic-btn tap');
  mic.type = 'button';
  mic.setAttribute('aria-label', 'Sing');
  placeCenter(mic, MIC_CX, MIC_CY, 32, 32);
  mic.append(spriteEl(iconCanvas('mic', COLOR.snow, COLOR.violet), 2), el('span', 'rec'));

  const heartBtn = el('button', 'keep-btn tap');
  heartBtn.type = 'button';
  heartBtn.setAttribute('aria-label', 'Keep');
  placeCenter(heartBtn, 45, 119, 22, 22);
  heartBtn.append(spriteEl(iconCanvas('heart', COLOR.pink), 2));
  heartBtn.hidden = true;

  const browseBar = el('div', 'browse-bar');
  browseBar.hidden = true;
  const prev = el('button', 'browse-btn tap');
  const play = el('button', 'browse-btn tap play');
  const next = el('button', 'browse-btn tap');
  for (const b of [prev, play, next]) b.type = 'button';
  prev.setAttribute('aria-label', 'Older song');
  play.setAttribute('aria-label', 'Play song');
  next.setAttribute('aria-label', 'Newer song');
  placeCenter(prev, 22, 141, 14, 14);
  placeCenter(play, 45, 141, 18, 18);
  placeCenter(next, 68, 141, 14, 14);
  const backIcon = spriteEl(iconCanvas('back', COLOR.ink), 1);
  const fwdIcon = spriteEl(iconCanvas('back', COLOR.ink), 1);
  fwdIcon.style.transform = 'scaleX(-1)';
  prev.append(backIcon);
  next.append(fwdIcon);
  play.append(spriteEl(iconCanvas('play', COLOR.ink), 1.5));
  stage.el.append(back, word, mic, heartBtn, prev, play, next);

  const badge = el('div', 'heart-badge');
  place(badge, 58, 171, 28, 16);
  const count = el('span', 'heart-count', '0');
  fontCells(count, 5);
  badge.append(spriteEl(iconCanvas('heart', COLOR.pink), 1), count);
  stage.el.append(badge);
  const ask = createAskBubble(stage.el);

  const showControls = (): void => {
    const idleish = mode === 'idle' || mode === 'review';
    heartBtn.hidden = !(mode === 'review' && !kept);
    for (const b of [prev, play, next]) b.hidden = !(idleish && songs.length > 0);
    prev.disabled = browse <= 0;
    next.disabled = browse >= songs.length - 1;
    mic.classList.toggle('on', mode === 'recording');
    count.textContent = String(songs.length);
  };

  const refreshSongs = async (): Promise<void> => {
    try {
      songs = await songKeys();
    } catch {
      songs = [];
    }
    browse = Math.max(0, songs.length - 1);
    if (!gone) showControls();
  };
  void refreshSongs();

  const stopPlayback = (): void => {
    playback?.stop();
    playback = null;
    play.classList.remove('on');
  };

  const playBlob = async (blob: Blob, applause: boolean): Promise<void> => {
    stopPlayback();
    let buffer: AudioBuffer;
    try {
      buffer = await app.audio.decode(blob);
    } catch {
      return; // a format this device cannot read: stay quiet rather than show an error word
    }
    if (gone) return;
    const sparkles = sparkleTimes(energyWindows(buffer.getChannelData(0), buffer.sampleRate));
    const mine = app.audio.playVoice(buffer, sparkles);
    playback = mine;
    play.classList.add('on');
    await mine.ended;
    if (playback !== mine || gone) return;
    playback = null;
    play.classList.remove('on');
    if (applause) app.audio.play('sfx.applause');
  };

  // ---- recording
  const stopRecording = async (): Promise<void> => {
    const rec = recording;
    if (!rec) return;
    recording = null;
    mode = 'idle';
    try {
      const result = await rec.stop(); // the mic closes here
      if (gone) return;
      if (!isLongEnough(result.durationMs)) {
        showControls(); // an accidental tap: dropped without a word
        return;
      }
      pending = { blob: result.blob, mime: result.mime, durationMs: result.durationMs };
      kept = false;
      mode = 'review';
      showControls();
      void playBlob(result.blob, true);
    } catch {
      showControls();
    }
  };

  mic.addEventListener('click', () => {
    if (mode === 'recording') {
      void stopRecording();
      return;
    }
    if (mode === 'starting') return;
    stopPlayback();
    pending = null;
    kept = false;
    ask.hidden = true;
    mode = 'starting';
    showControls();
    // The mic is opened straight from this tap, so iOS shows its permission pop-up.
    startRecording(app.audio).then(
      (rec) => {
        if (gone) {
          rec.cancel();
          return;
        }
        recording = rec;
        startedAt = performance.now();
        mode = 'recording';
        voice.update(0); // fresh quiet level for this song
        showControls();
      },
      (err: unknown) => {
        mode = 'idle';
        if (!gone && err instanceof MicError) ask.hidden = false;
        showControls();
      },
    );
  });

  heartBtn.addEventListener('click', () => {
    const song = pending;
    if (!song || kept) return;
    if (!hasRoom(songs.length)) {
      ask.hidden = false; // the Songbook is full: a grown-up makes room
      return;
    }
    addSong(song.blob, song.mime, song.durationMs).then(
      async () => {
        kept = true;
        app.audio.play('sfx.heart_3');
        await refreshSongs();
      },
      (err: unknown) => {
        if (!gone && (isQuotaError(err) || err instanceof Error)) ask.hidden = false;
      },
    );
  });

  prev.addEventListener('click', () => {
    stopPlayback();
    browse = stepIndex(browse, -1, songs.length);
    showControls();
  });
  next.addEventListener('click', () => {
    stopPlayback();
    browse = stepIndex(browse, 1, songs.length);
    showControls();
  });
  play.addEventListener('click', () => {
    if (playback) {
      stopPlayback();
      return;
    }
    const id = songs[browse];
    if (id === undefined) return;
    getSong(id).then(
      (song) => {
        if (song && !gone) void playBlob(song.blob, false);
      },
      () => undefined,
    );
  });

  // When the phone sleeps or the app is switched away: the mic closes and nothing keeps playing.
  const onHide = (): void => {
    if (!document.hidden) return;
    recording?.cancel();
    recording = null;
    if (mode === 'recording' || mode === 'starting') mode = 'idle';
    stopPlayback();
    showControls();
  };
  document.addEventListener('visibilitychange', onHide);

  // ---- the picture
  const drawStage = (g: CanvasRenderingContext2D, t: number): void => {
    // The dark opening behind the curtains, with the aurora in it.
    fill(g, '#14143c', 0, 0, STAGE_W, 157);
    for (const s of stars) fill(g, Math.sin(t * 2 + s.phase) > 0.2 ? COLOR.snow : '#7d7ab8', s.x, s.y, 1, 1);
    const palette = AURORA[pitch < 0.34 ? 0 : pitch < 0.67 ? 1 : 2] as { a: string; b: string };
    const lift = Math.round((1 - pitch) * 10);
    for (let x = 0; x < STAGE_W; x += 2) {
      const y = auroraY(x, t, 24 + lift, 6) + lift;
      fill(g, palette.a, x, y, 2, 7);
      fill(g, palette.b, x, y + 7, 2, 5);
    }
    // The spotlight.
    g.globalAlpha = 0.1;
    for (let y = 0; y < 157; y += 1) {
      const half = 6 + y * 0.11;
      fill(g, COLOR.snow, Math.round(45 - half), y, Math.round(half * 2), 1);
    }
    g.globalAlpha = 1;
    // The curtains.
    for (let y = 0; y < 157; y += 1) {
      const hw = curtainHalfWidth(y);
      const left = Math.floor(45 - hw);
      const right = Math.ceil(45 + hw);
      // Stripes are fixed to the stage, not to the curtain's edge, so they stay straight and up-and-down.
      for (let x = 0; x < left; x += 1) fill(g, Math.floor(x / 4) % 2 === 0 ? '#7054c4' : '#5a40a8', x, y, 1, 1);
      for (let x = right; x < STAGE_W; x += 1) fill(g, Math.floor(x / 4) % 2 === 0 ? '#7054c4' : '#5a40a8', x, y, 1, 1);
    }
    // The wooden stage.
    for (let x = 0, i = 0; x < STAGE_W; x += 8, i += 1) fill(g, i % 2 === 0 ? '#d39a2e' : '#b98529', x, 157, 8, STAGE_H - 157);
    // Ice crystals at both ends of the stage: they grow with her voice.
    const heights = crystalHeights(crystals.level, t, 6);
    for (const baseX of [2, 66]) {
      heights.forEach((h, i) => {
        const x = baseX + i * 4;
        for (let r = 0; r < h; r += 1) {
          const wide = r < h * 0.5 ? 3 : r < h * 0.8 ? 2 : 1;
          fill(g, r % 5 === 0 ? COLOR.snow : COLOR.ice, x + (3 - wide) / 2, 157 - 1 - r, wide, 1);
        }
      });
    }
    blit(g, princess, 5, 164);
    snow.draw(g, '#d9e6ff');
    // The dashed ring round the mic button. It spins while she sings.
    const spin = mode === 'recording' ? t * 1.2 : 0;
    g.fillStyle = COLOR.pink;
    for (let i = 0; i < 24; i += 1) {
      const a = spin + (i / 24) * Math.PI * 2;
      if (i % 2 === 0) g.fillRect(Math.round(MIC_CX + Math.cos(a) * 21.5) - 1, Math.round(MIC_CY + Math.sin(a) * 21.5) - 1, 2, 2);
    }
    // The level meter: 8 segments, filling from the bottom.
    const lit = litSegments(crystals.level);
    const colours = [COLOR.mint, COLOR.mint, COLOR.ice, COLOR.ice, COLOR.pink, COLOR.pink, COLOR.gold, COLOR.gold];
    for (let i = 0; i < METER_SEGMENTS; i += 1) {
      const fromBottom = METER_SEGMENTS - 1 - i;
      fill(g, fromBottom < lit ? (colours[fromBottom] as string) : '#8a74d0', 76, 35 + i * 4, 7, 3);
    }
  };

  const stop = runLoop((t, dt) => {
    snow.update(dt, t);
    let target = 0;
    if (recording) {
      recording.read(pitchBuf);
      let sum = 0;
      for (let i = 0; i < pitchBuf.length; i += 1) sum += (pitchBuf[i] as number) ** 2;
      target = voice.update(Math.sqrt(sum / pitchBuf.length));
      frame += 1;
      if (frame % 3 === 0) {
        const hz = estimatePitch(pitchBuf, recording.sampleRate);
        if (hz > 0) pitch += (pitchPosition(hz) - pitch) * 0.35;
      }
      if (performance.now() - startedAt >= MAX_SONG_MS) void stopRecording();
    } else {
      pitch += (0.5 - pitch) * Math.min(1, dt * 1.5);
    }
    crystals.update(target, dt);
    drawStage(stage.g, t);
  });

  return {
    destroy() {
      gone = true;
      stop();
      document.removeEventListener('visibilitychange', onHide);
      recording?.cancel();
      recording = null;
      stopPlayback();
      stage.destroy();
      scene.remove();
    },
  };
};
