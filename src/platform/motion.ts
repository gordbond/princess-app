// The shake sensor. On iOS the permission pop-up must come straight from a tap.
type MotionStatic = { requestPermission?: () => Promise<'granted' | 'denied'> };

export type MotionAccess = 'granted' | 'denied' | 'unavailable';

export async function requestMotion(): Promise<MotionAccess> {
  if (typeof window.DeviceMotionEvent === 'undefined') return 'unavailable';
  const ask = (window.DeviceMotionEvent as unknown as MotionStatic).requestPermission;
  if (typeof ask !== 'function') return 'granted';
  try {
    return (await ask.call(window.DeviceMotionEvent)) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Calls back with each acceleration reading (including gravity). Returns the function that stops listening. */
export function watchMotion(onReading: (x: number, y: number, z: number) => void): () => void {
  const handler = (e: DeviceMotionEvent): void => {
    const a = e.accelerationIncludingGravity;
    if (a && a.x !== null && a.y !== null && a.z !== null) onReading(a.x, a.y, a.z);
  };
  window.addEventListener('devicemotion', handler);
  return () => window.removeEventListener('devicemotion', handler);
}
