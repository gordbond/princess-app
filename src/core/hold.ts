// The grown-up lock: it opens only after being held for 3 seconds. A tap does nothing.

export const HOLD_MS = 3000;

export class HoldGate {
  private since: number | null = null;

  press(now: number): void {
    if (this.since === null) this.since = now;
  }

  release(): void {
    this.since = null;
  }

  get holding(): boolean {
    return this.since !== null;
  }

  /** How far through the hold, from 0 to 1. */
  progress(now: number): number {
    if (this.since === null) return 0;
    return Math.min(1, Math.max(0, (now - this.since) / HOLD_MS));
  }

  done(now: number): boolean {
    return this.progress(now) >= 1;
  }
}
