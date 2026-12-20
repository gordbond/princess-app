// The front (selfie) camera. Each frame is shrunk to a small grid of brightness values to measure movement,
// and to a chunky picture to show her on screen. Nothing is stored or sent: frames only live in memory.
import { GRID_H, GRID_W, lumaFromRgba } from '../core/motion_score';
import { coverCrop, posterise, VIEW_H, VIEW_W } from '../core/picture';

export type Facing = 'user' | 'environment';

export type CameraFailure = 'denied' | 'unavailable';

export class CameraError extends Error {
  constructor(readonly kind: CameraFailure) {
    super(kind);
  }
}

export interface Camera {
  /** The latest frame as a small grid of brightness values, mirrored like a mirror, or null if there is no picture yet. */
  grab(): Uint8Array | null;
  /** The latest frame as a small, mirrored, posterised picture (VIEW_W x VIEW_H) to draw on screen, or null if there is no picture yet. */
  picture(): HTMLCanvasElement | null;
  /** The latest frame at the same size, in its true colours (not posterised), for working out the hearts. */
  frame(): ImageData | null;
  /** Switches the camera off. */
  close(): void;
}

/** Must be called straight from a tap (iOS shows its permission pop-up then). `host` holds the hidden video element. */
export function openFrontCamera(host: HTMLElement): Promise<Camera> {
  return openCamera(host, 'user');
}

/** The front camera is a mirror (so her picture is flipped to match); the back camera is shown as it is. */
export async function openCamera(host: HTMLElement, facing: Facing): Promise<Camera> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('unavailable');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 320 }, height: { ideal: 240 } }, audio: false });
  } catch (err) {
    throw new CameraError(err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'denied' : 'unavailable');
  }
  // The video element is only a source for the frames: it is invisible, and she sees the small canvas picture instead.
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
  const view = document.createElement('canvas');
  view.width = VIEW_W;
  view.height = VIEW_H;
  const vg = view.getContext('2d', { willReadFrequently: true });
  const mirror = facing === 'user';
  /** Draws the latest video frame, cropped to the picture's shape, and reads it back. */
  const read = (): ImageData | null => {
    if (!vg || video.readyState < 2 || video.videoWidth === 0) return null;
    const c = coverCrop(video.videoWidth, video.videoHeight, VIEW_W, VIEW_H);
    vg.save();
    if (mirror) {
      vg.translate(VIEW_W, 0);
      vg.scale(-1, 1);
    }
    vg.drawImage(video, c.sx, c.sy, c.sw, c.sh, 0, 0, VIEW_W, VIEW_H);
    vg.restore();
    return vg.getImageData(0, 0, VIEW_W, VIEW_H);
  };
  return {
    frame: read,
    picture() {
      const image = read();
      if (!vg || !image) return null;
      posterise(image.data, 5);
      vg.putImageData(image, 0, 0);
      return view;
    },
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
