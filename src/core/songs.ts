// The Songbook: names, limits and moving through the kept songs.

/** A song shorter than this is an accidental tap and is dropped without a word. */
export const MIN_SONG_MS = 1000;
/** A song is stopped and kept ready after this long. */
export const MAX_SONG_MS = 30_000;
/** The Songbook holds this many songs. When it is full, a grown-up makes room (delete is in the grown-up area). */
export const MAX_SONGS = 50;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Local time as 2026-12-12_15-30-12: sortable, and safe in a file name (no colons). */
export function timestampName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  return `${day}_${time}`;
}

/** The name for the nth try: the first is the plain name, then -02, -03... (still sorts in order). */
export function nameWithSuffix(base: string, attempt: number): string {
  return attempt <= 1 ? base : `${base}-${pad(attempt)}`;
}

export function isLongEnough(durationMs: number): boolean {
  return Number.isFinite(durationMs) && durationMs >= MIN_SONG_MS;
}

export function hasRoom(count: number): boolean {
  return count < MAX_SONGS;
}

/** Moves through the songs one at a time and stops at either end (no wrap-around). */
export function stepIndex(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(length - 1, Math.max(0, index + delta));
}

export function isQuotaError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'QuotaExceededError';
}
