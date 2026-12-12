// The front (selfie) camera, used only to measure movement. Its picture is never shown, stored or sent:
// each frame is shrunk to a small grid of brightness values and the picture itself is thrown away.
import { GRID_H, GRID_W, lumaFromRgba } from '../core/motion_score';

export type CameraFailure = 'denied' | 'unavailable';

export class CameraError extends Error {
  constructor(readonly kind: CameraFailure) {
    super(kind);
  }
}

export interface Camera {
  /** The latest frame as a small grid of brightness values, mirrored like a mirror, or null if there is no picture yet. */
  grab(): Uint8Array | null;
  /** Switches the camera off. */
  close(): void;
}

/** Must be called straight from a tap (iOS shows its permission pop-up then). `host` holds the hidden video element. */
export async function openFrontCamera(host: HTMLElement): Promise<Camera> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('unavailable');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' }, width: { ideal: 320 }, height: { ideal: 240 } }, audio: false });
  } catch (err) {
    throw new CameraError(err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'denied' : 'unavailable');
  }
  // The video element is only a source for the frames: it is invisible and never shown.
  const video = document.createElement('video');
  video.muted = true;
  video.setAttribute('playsinline', '');
  video.style.cssText = 'position:absolute;width:2px;height:2px;opacity:0.01;pointer-events:none';
  video.srcObject = stream;
  host.append(video);
  await video.play().catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = GRID_W;
  canvas.height = GRID_H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  return {
    grab() {
      if (!g || video.readyState < 2 || video.videoWidth === 0) return null;
      g.save();
      g.translate(GRID_W, 0);
      g.scale(-1, 1); // the front camera is a mirror
      g.drawImage(video, 0, 0, GRID_W, GRID_H);
      g.restore();
      return lumaFromRgba(g.getImageData(0, 0, GRID_W, GRID_H).data);
    },
    close() {
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      video.remove();
    },
  };
}
