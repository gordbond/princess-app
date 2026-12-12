// The device check: each test answers one question from PLAN.md's risk list on the
// real device. Every test starts synchronously inside the tap on its Run button,
// because iOS only allows audio, camera, mic and motion permission from a tap.
import { MicLevel } from '../core/storm';
import { dbRatio, frameStats, meanAbsDiff, motionPeak, ringerVerdict, rms, silentWav } from '../core/measure';
import type { RingerAnswer } from '../core/measure';
import { deleteDb, getValue, openDb, putValue } from './idb';
import { swState } from './swState';
import type { CapabilityTest, RunContext, TestOutcome } from './types';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const round = (n: number, places = 1): number => Math.round(n * 10 ** places) / 10 ** places;

interface IosNavigator extends Navigator {
  standalone?: boolean;
  audioSession?: { type: string };
}
type MotionEventStatic = { requestPermission?: () => Promise<'granted' | 'denied'> };

function isStandalone(): boolean {
  return (navigator as IosNavigator).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

export function collectEnv(): Record<string, unknown> {
  return {
    userAgent: navigator.userAgent,
    standalone: isStandalone(),
    screen: `${screen.width}x${screen.height}`,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    devicePixelRatio: window.devicePixelRatio,
    online: navigator.onLine,
    audioSessionApi: 'audioSession' in navigator,
    mediaDevices: Boolean(navigator.mediaDevices?.getUserMedia),
  };
}

// --- audio session (iOS 16.4+; absent on the iPhone 6s) -----------------------

/** Sets the page's audio session type when the browser has the API. It is page-wide and stays set until changed. */
function setAudioSession(type: 'auto' | 'playback' | 'play-and-record'): string | undefined {
  const nav = navigator as IosNavigator;
  if (!nav.audioSession) return undefined;
  nav.audioSession.type = type;
  return nav.audioSession.type;
}

// --- sound helpers ---------------------------------------------------------

/** A short magical bell arpeggio (C6 E6 G6 C7): a taste of the real sound design. Returns its length in seconds. */
function playChime(ctx: AudioContext, volume = 0.25): number {
  const notes = [1046.5, 1318.5, 1568, 2093];
  const start = ctx.currentTime + 0.05;
  notes.forEach((freq, i) => {
    const t = start + i * 0.16;
    for (const [type, mul, level] of [['sine', 1, 1], ['triangle', 2, 0.25]] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq * mul;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume * level, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1);
    }
  });
  return 0.05 + notes.length * 0.16 + 0.9;
}

/** Looping white noise through a low-pass filter, a stand-in for the wind sound. Returns a stop function. */
function playWind(ctx: AudioContext, volume: number): () => void {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  return () => source.stop();
}

const RINGER_OPTIONS: Record<string, RingerAnswer> = {
  'Ringer OFF, I heard it': 'off-heard',
  'Ringer OFF, silent': 'off-silent',
  'Ringer ON, I heard it': 'on-heard',
  'Ringer ON, silent': 'on-silent',
};

async function ringerTest(ctx: RunContext, withTrick: boolean): Promise<TestOutcome> {
  const audioCtx = new AudioContext();
  const detail: Record<string, unknown> = { stateBeforeResume: audioCtx.state, withTrick };
  let media: HTMLAudioElement | undefined;
  let url: string | undefined;
  try {
    if (withTrick) {
      detail.audioSessionType = setAudioSession('playback');
      url = URL.createObjectURL(new Blob([silentWav(1) as BlobPart], { type: 'audio/wav' }));
      media = new Audio(url);
      media.loop = true;
      await media.play();
      detail.mediaPlaying = !media.paused;
    }
    await audioCtx.resume();
    detail.stateAfterResume = audioCtx.state;
    detail.sampleRate = audioCtx.sampleRate;
    const seconds = playChime(audioCtx);
    await sleep(seconds * 1000);
    const label = await ctx.ask('Which is true? Set the ringer switch first, then tap Run again if needed.', Object.keys(RINGER_OPTIONS));
    const answer = RINGER_OPTIONS[label] as RingerAnswer;
    const verdict = ringerVerdict(answer, withTrick);
    detail.answer = answer;
    detail.note = verdict.note;
    return { status: verdict.status, detail };
  } catch (err) {
    detail.error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    return { status: 'fail', detail };
  } finally {
    // The session type is page-wide: leaving it on 'playback' makes the mic refuse to open later.
    setAudioSession('auto');
    media?.pause();
    if (url) URL.revokeObjectURL(url);
    void audioCtx.close();
  }
}

// --- camera and mic helpers ------------------------------------------------

function stopStream(stream: MediaStream): void {
  stream.getTracks().forEach((t) => t.stop());
}

async function timedOpen(constraints: MediaStreamConstraints): Promise<{ stream: MediaStream; ms: number }> {
  const t0 = performance.now();
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  return { stream, ms: Math.round(performance.now() - t0) };
}

function showVideo(preview: HTMLElement, stream: MediaStream): HTMLVideoElement {
  const video = document.createElement('video');
  video.className = 'preview-video';
  video.muted = true;
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  preview.replaceChildren(video);
  void video.play();
  return video;
}

async function cameraTest(ctx: RunContext, facingMode: 'user' | 'environment', repeat: boolean): Promise<TestOutcome> {
  const detail: Record<string, unknown> = { facingMode };
  const first = await timedOpen({ video: { facingMode: { ideal: facingMode } }, audio: false });
  detail.firstOpenMs = first.ms;
  const track = first.stream.getVideoTracks()[0];
  const settings = track?.getSettings() ?? {};
  Object.assign(detail, {
    width: settings.width,
    height: settings.height,
    frameRate: settings.frameRate,
    reportedFacingMode: settings.facingMode,
    label: track?.label,
  });
  const video = showVideo(ctx.preview, first.stream);
  await sleep(1200);

  // How fast can we read motion? Downscale 30 frames to 64x48 and compare neighbours.
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 48;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (g && video.videoWidth > 0) {
    let previous: Uint8ClampedArray | undefined;
    const diffs: number[] = [];
    const t0 = performance.now();
    for (let i = 0; i < 30; i += 1) {
      g.drawImage(video, 0, 0, 64, 48);
      const data = g.getImageData(0, 0, 64, 48).data;
      if (previous) diffs.push(meanAbsDiff(previous, data));
      previous = data;
      await sleep(33);
    }
    const total = performance.now() - t0;
    detail.motionReadMsPerFrame = round(Math.max(0, total - 30 * 33) / 30, 2);
    detail.meanFrameDiff = round(diffs.reduce((a, b) => a + b, 0) / Math.max(1, diffs.length), 2);
  } else {
    detail.motionRead = 'no video frames to read';
  }
  stopStream(first.stream);
  ctx.preview.replaceChildren();

  if (repeat) {
    const second = await timedOpen({ video: { facingMode: { ideal: facingMode } }, audio: false });
    detail.secondOpenMs = second.ms;
    stopStream(second.stream);
    detail.promptAgain = await ctx.ask('The camera was closed and opened a second time. Did a permission pop-up appear that time?', ['Yes, pop-up', 'No pop-up']);
  }
  return { status: 'pass', detail };
}

const MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  video: false,
};

/** Reads the mic level once per 100 ms for `ms` milliseconds. */
async function listen(analyser: AnalyserNode, ms: number): Promise<number[]> {
  const buffer = new Float32Array(analyser.fftSize);
  const levels: number[] = [];
  const end = performance.now() + ms;
  while (performance.now() < end) {
    await sleep(100);
    analyser.getFloatTimeDomainData(buffer);
    levels.push(rms(buffer));
  }
  return levels;
}

const mean = (a: number[]): number => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// --- the tests -------------------------------------------------------------

export const capabilityTests: CapabilityTest[] = [
  {
    id: 'env',
    title: '1. This device',
    hint: 'Shows the browser, screen and whether the app is installed. Run it in Safari, then again from the home-screen icon.',
    run: () => Promise.resolve({ status: 'info', detail: collectEnv() }),
  },
  {
    id: 'storage',
    title: '2. Offline and storage',
    hint: 'Checks the service worker, the offline cache, saving and reading back a small file, and whether the device will keep the data.',
    async run() {
      const detail: Record<string, unknown> = { serviceWorker: { ...swState }, controlled: Boolean(navigator.serviceWorker?.controller) };
      detail.cacheNames = 'caches' in window ? await caches.keys() : 'no Cache API';
      const name = 'princess-check';
      await deleteDb(name);
      const db = await openDb(name);
      try {
        await putValue(db, 'probe', new Blob([new Uint8Array(1024)], { type: 'application/octet-stream' }));
        const back = await getValue(db, 'probe');
        detail.blobRoundTrip = back?.size === 1024;
      } finally {
        db.close();
        await deleteDb(name);
      }
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate();
        detail.quotaMB = e.quota ? Math.round(e.quota / 1e6) : null;
        detail.usageMB = e.usage ? round(e.usage / 1e6) : 0;
      }
      detail.persistGranted = navigator.storage?.persist ? await navigator.storage.persist() : 'no persist API';
      const ok = swState.state === 'ok' && detail.blobRoundTrip === true;
      return { status: ok ? 'pass' : 'warn', detail };
    },
  },
  {
    id: 'sound',
    title: '3. First sound',
    hint: 'Ringer switch ON, volume up. Tap Run: you should hear four bell notes. This proves sound can start from a tap.',
    async run(ctx) {
      const audioCtx = new AudioContext();
      const detail: Record<string, unknown> = { stateBeforeResume: audioCtx.state, sampleRate: audioCtx.sampleRate, baseLatency: audioCtx.baseLatency };
      await audioCtx.resume();
      detail.stateAfterResume = audioCtx.state;
      await sleep(playChime(audioCtx) * 1000);
      detail.heard = await ctx.ask('Did you hear four bell notes?', ['Yes', 'No']);
      await audioCtx.close();
      return { status: detail.heard === 'Yes' ? 'pass' : 'fail', detail };
    },
  },
  {
    id: 'ringer-webaudio',
    title: '4. Ringer switch: Web Audio alone',
    hint: 'Flip the ringer switch to SILENT (orange showing), tap Run, and say whether you heard the bells.',
    run: (ctx) => ringerTest(ctx, false),
  },
  {
    id: 'ringer-trick',
    title: '5. Ringer switch: with the silent-media trick',
    hint: 'Same, but a silent looping sound is playing first, which can switch iOS to its media channel. Keep the ringer on SILENT and tap Run.',
    run: (ctx) => ringerTest(ctx, true),
  },
  {
    id: 'camera-front',
    title: '6. Front (selfie) camera',
    hint: 'Allow the camera. It shows a preview, reads some motion, closes, then opens again so we can see whether the pop-up repeats.',
    run: (ctx) => cameraTest(ctx, 'user', true),
  },
  {
    id: 'camera-back',
    title: '7. Back camera',
    hint: 'Used by the flip button on SNAP. Allow the camera if asked.',
    run: (ctx) => cameraTest(ctx, 'environment', false),
  },
  {
    id: 'mic',
    title: '8. Microphone',
    hint: 'Allow the mic. Say "la la la" for two seconds. It then closes and reopens so we can see whether the pop-up repeats.',
    async run(ctx) {
      const detail: Record<string, unknown> = { audioSessionType: setAudioSession('play-and-record') };
      const first = await timedOpen(MIC_CONSTRAINTS);
      detail.firstOpenMs = first.ms;
      const track = first.stream.getAudioTracks()[0];
      detail.settings = track?.getSettings();
      const audioCtx = new AudioContext();
      await audioCtx.resume();
      const analyser = audioCtx.createAnalyser();
      audioCtx.createMediaStreamSource(first.stream).connect(analyser);
      const levels = await listen(analyser, 2000);
      detail.meanLevel = round(mean(levels), 4);
      detail.peakLevel = round(Math.max(...levels), 4);
      stopStream(first.stream);
      await audioCtx.close();
      const second = await timedOpen(MIC_CONSTRAINTS);
      detail.secondOpenMs = second.ms;
      stopStream(second.stream);
      setAudioSession('auto');
      detail.promptAgain = await ctx.ask('The mic was closed and opened a second time. Did a permission pop-up appear that time?', ['Yes, pop-up', 'No pop-up']);
      return { status: Number(detail.peakLevel) > 0.01 ? 'pass' : 'warn', detail };
    },
  },
  {
    id: 'mic-feedback',
    title: '9. Does the mic hear the speaker?',
    hint: 'Used by BLOW. Stay quiet. It listens for 1.5 s, then plays a wind-like hiss for 2 s while listening, and compares. Volume at the level you would use. Then say whether you heard the hiss (try it once with the ringer ON and once OFF).',
    async run(ctx) {
      const detail: Record<string, unknown> = { audioSessionType: setAudioSession('play-and-record') };
      const { stream } = await timedOpen(MIC_CONSTRAINTS);
      const audioCtx = new AudioContext();
      await audioCtx.resume();
      const analyser = audioCtx.createAnalyser();
      audioCtx.createMediaStreamSource(stream).connect(analyser);
      const quiet = mean(await listen(analyser, 1500));
      const stopWind = playWind(audioCtx, 0.4);
      const loud = mean(await listen(analyser, 2000));
      stopWind();
      stopStream(stream);
      await audioCtx.close();
      setAudioSession('auto');
      const label = await ctx.ask('Which is true? (Sound while the mic was open.)', Object.keys(RINGER_OPTIONS));
      detail.hissAnswer = RINGER_OPTIONS[label];
      detail.quietLevel = round(quiet, 4);
      detail.withHissLevel = round(loud, 4);
      detail.hissOverQuietDb = round(dbRatio(loud, quiet));
      const heard = dbRatio(loud, quiet) >= 6;
      detail.note = heard
        ? 'The mic hears the speaker: BLOW needs the gate and the hiss kept quiet (M3 design).'
        : 'The mic barely hears the speaker at this volume.';
      return { status: heard ? 'warn' : 'pass', detail };
    },
  },
  {
    id: 'blow',
    title: '10. Blowing on the mic (tunes the snow)',
    hint: 'Hold the phone like she would. After a 3 second countdown, follow the words on the card: quiet, a gentle blow, a hard blow, talking, quiet. This records only how loud it is, nothing else.',
    async run(ctx) {
      const detail: Record<string, unknown> = { audioSessionType: setAudioSession('play-and-record') };
      const { stream } = await timedOpen(MIC_CONSTRAINTS);
      const audioCtx = new AudioContext();
      await audioCtx.resume();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      audioCtx.createMediaStreamSource(stream).connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      const say = (text: string): void => {
        const line = document.createElement('p');
        line.className = 'instruction';
        line.textContent = text;
        ctx.preview.replaceChildren(line);
      };
      for (const n of [3, 2, 1]) {
        say(`Get ready... ${n}`);
        await sleep(1000);
      }
      const phases = [
        { name: 'quiet', ms: 2000, text: 'Stay quiet' },
        { name: 'gentle', ms: 3000, text: 'Blow GENTLY on the bottom of the phone' },
        { name: 'hard', ms: 3000, text: 'Blow HARD' },
        { name: 'talk', ms: 3000, text: 'Say "la la la" in a normal voice' },
        { name: 'quiet2', ms: 1500, text: 'Stay quiet' },
      ];
      const mic = new MicLevel();
      for (const phase of phases) {
        say(phase.text);
        const levels: number[] = [];
        const storms: number[] = [];
        const end = performance.now() + phase.ms;
        while (performance.now() < end) {
          await sleep(33);
          analyser.getFloatTimeDomainData(buffer);
          const level = rms(buffer);
          levels.push(level);
          storms.push(mic.update(level));
        }
        const sorted = [...levels].sort((a, b) => a - b);
        const quiet = detail.quiet as { p90: number } | undefined;
        const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
        detail[phase.name] = {
          mean: round(mean(levels), 5),
          p90: round(p90, 5),
          peak: round(sorted[sorted.length - 1] ?? 0, 5),
          dbOverQuiet: quiet ? round(dbRatio(p90, Math.max(quiet.p90, 0.0005))) : 0,
          stormMean: round(mean(storms), 2),
          stormMax: round(Math.max(...storms), 2),
        };
      }
      stopStream(stream);
      await audioCtx.close();
      setAudioSession('auto');
      ctx.preview.replaceChildren();
      const gentle = detail.gentle as { stormMean: number };
      detail.note = 'stormMean is how much snow the app would make (0 to 1). Gentle should be well above 0.4, quiet near 0.';
      return { status: gentle.stormMean >= 0.4 ? 'pass' : 'warn', detail };
    },
  },
  {
    id: 'motion',
    title: '11. Shake sensor',
    hint: 'Used by SHAKE. Allow motion if asked, then shake the device for 4 seconds.',
    async run() {
      const detail: Record<string, unknown> = {};
      const requester = (window.DeviceMotionEvent as unknown as MotionEventStatic | undefined)?.requestPermission;
      if (typeof requester === 'function') {
        detail.permission = await requester.call(window.DeviceMotionEvent);
        if (detail.permission !== 'granted') return { status: 'fail', detail };
      } else {
        detail.permission = 'not required';
      }
      const readings: { x: number; y: number; z: number }[] = [];
      const on = (e: DeviceMotionEvent): void => {
        const a = e.accelerationIncludingGravity;
        if (a && a.x !== null && a.y !== null && a.z !== null) readings.push({ x: a.x, y: a.y, z: a.z });
      };
      window.addEventListener('devicemotion', on);
      await sleep(4000);
      window.removeEventListener('devicemotion', on);
      detail.readings = readings.length;
      detail.readingsPerSecond = round(readings.length / 4);
      detail.peakAwayFromGravity = motionPeak(readings);
      return { status: readings.length > 20 && Number(detail.peakAwayFromGravity) > 5 ? 'pass' : 'warn', detail };
    },
  },
  {
    id: 'fps',
    title: '12. Animation speed',
    hint: 'Draws 100 moving sprites and 150 snow dots for 3 seconds and measures the frame rate. Needs 55 or more.',
    run(ctx) {
      const canvas = document.createElement('canvas');
      canvas.className = 'preview-canvas';
      canvas.width = 180;
      canvas.height = 320;
      ctx.preview.replaceChildren(canvas);
      const g = canvas.getContext('2d');
      if (!g) return Promise.resolve({ status: 'fail', detail: { error: 'no 2d canvas' } });
      g.imageSmoothingEnabled = false;
      const sprites = Array.from({ length: 100 }, () => ({ x: Math.random() * 180, y: Math.random() * 320, dx: Math.random() * 2 - 1, dy: Math.random() * 2 - 1 }));
      const flakes = Array.from({ length: 150 }, () => ({ x: Math.random() * 180, y: Math.random() * 320, v: 0.5 + Math.random() }));
      const gaps: number[] = [];
      let last = 0;
      return new Promise<TestOutcome>((resolve) => {
        const begin = performance.now();
        const frame = (now: number): void => {
          if (last) gaps.push(now - last);
          last = now;
          g.fillStyle = '#1b1b4b';
          g.fillRect(0, 0, 180, 320);
          g.fillStyle = '#ffd36a';
          for (const s of sprites) {
            s.x = (s.x + s.dx + 180) % 180;
            s.y = (s.y + s.dy + 320) % 320;
            g.fillRect(Math.floor(s.x), Math.floor(s.y), 8, 8);
          }
          g.fillStyle = '#ffffff';
          for (const f of flakes) {
            f.y = (f.y + f.v) % 320;
            g.fillRect(Math.floor(f.x), Math.floor(f.y), 2, 2);
          }
          if (now - begin < 3000) requestAnimationFrame(frame);
          else {
            const stats = frameStats(gaps);
            ctx.preview.replaceChildren();
            resolve({ status: stats.avgFps >= 55 ? 'pass' : 'warn', detail: { ...stats } });
          }
        };
        requestAnimationFrame(frame);
      });
    },
  },
];
