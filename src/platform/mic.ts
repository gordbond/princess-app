// The microphone as a level meter: it listens, reports how loud it is, and records nothing.
// The sound is never played back, and nothing is stored or sent.
import type { AudioEngine } from './audio';
import { rms } from '../core/measure.ts';

export interface LevelMeter {
  /** The loudness right now, from 0 to 1. */
  read(): number;
  close(): void;
}

export type MicFailure = 'denied' | 'unavailable';

export class MicError extends Error {
  constructor(readonly kind: MicFailure) {
    super(kind);
  }
}

/**
 * Opens the mic. It must be called straight from a tap (iOS shows its permission
 * pop-up then). The audio session switches to play-and-record while the mic is open,
 * and back to auto (which follows the ringer switch) when it closes (without that, iOS refuses to open the mic).
 */
export async function openLevelMeter(engine: AudioEngine): Promise<LevelMeter> {
  const ctx = engine.context;
  if (!ctx || !navigator.mediaDevices?.getUserMedia) throw new MicError('unavailable');
  engine.setSession('play-and-record');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
  } catch (err) {
    engine.setSession('auto');
    throw new MicError(err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'denied' : 'unavailable');
  }
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser); // the analyser is not connected to the speaker
  const buffer = new Float32Array(analyser.fftSize);
  return {
    read() {
      analyser.getFloatTimeDomainData(buffer);
      return rms(buffer);
    },
    close() {
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      engine.setSession('auto');
    },
  };
}
