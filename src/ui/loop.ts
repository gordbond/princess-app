/** Calls `frame(timeSeconds, dtSeconds)` about 30 times a second until the returned function is called. */
export function runLoop(frame: (t: number, dt: number) => void): () => void {
  let raf = 0;
  let start = 0;
  let last = 0;
  let stopped = false;
  const tick = (now: number): void => {
    if (stopped) return;
    raf = requestAnimationFrame(tick);
    if (start === 0) {
      start = now;
      last = now;
    }
    if (now - last < 30) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    frame((now - start) / 1000, dt);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
