// Records her singing with MediaRecorder (AAC on iOS) and lets the screen read the level and pitch
// while she sings. The sound is never played while the mic is open, so nothing can feed back.
import { MicError } from './mic';
import type { AudioEngine } from './audio';

export interface VoiceRecording {
  sampleRate: number;
  /** Fills `into` with the latest stretch of sound (time domain). */
  read(into: Float32Array<ArrayBuffer>): void;
  /** Stops, closes the mic and returns what was recorded. */
  stop(): Promise<{ blob: Blob; mime: string; durationMs: number }>;
  /** Closes the mic and throws the recording away. */
  cancel(): void;
}

export const READ_SIZE = 2048;
const MIME_CHOICES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];

/** Must be called straight from a tap (iOS shows the permission pop-up then). */
export async function startRecording(engine: AudioEngine): Promise<VoiceRecording> {
  const ctx = engine.context;
  const mime = typeof MediaRecorder === 'undefined' ? undefined : MIME_CHOICES.find((type) => MediaRecorder.isTypeSupported(type));
  if (!ctx || !mime || !navigator.mediaDevices?.getUserMedia) throw new MicError('unavailable');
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
  analyser.fftSize = READ_SIZE;
  source.connect(analyser); // the analyser is not connected to the speaker
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const started = performance.now();
  recorder.start();

  const release = (): void => {
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    engine.setSession('auto');
  };
  return {
    sampleRate: ctx.sampleRate,
    read(into) {
      analyser.getFloatTimeDomainData(into);
    },
    stop() {
      return new Promise((resolve, reject) => {
        const durationMs = performance.now() - started;
        recorder.onerror = () => {
          release();
          reject(new Error('The recording failed'));
        };
        recorder.onstop = () => {
          release();
          const type = recorder.mimeType || mime;
          resolve({ blob: new Blob(chunks, { type }), mime: type, durationMs });
        };
        if (recorder.state === 'inactive') recorder.onstop(new Event('stop'));
        else recorder.stop();
      });
    },
    cancel() {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
  };
}
