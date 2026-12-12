// Grown-up settings. Everything a person types goes through this file before it
// is stored or shown. The child never sees a setting.

export const NAME_MAX = 20;
/** Session timer choices in minutes; 0 means no timer. */
export const SESSION_CHOICES = [0, 5, 10, 15, 20, 30] as const;

export interface Settings {
  /** The princess's name, shown as text on the title screen. Empty means none. */
  name: string;
  /** Master volume, 0 to 1. */
  volume: number;
  musicOn: boolean;
  sessionMinutes: number;
}

export const DEFAULT_SETTINGS: Settings = { name: '', volume: 0.8, musicOn: true, sessionMinutes: 0 };

/**
 * Keeps letters, digits, spaces, hyphens and apostrophes, trims, and caps the
 * length. Anything else (markup, emoji, symbols) is dropped. An empty result is
 * an empty name (the title then shows no name).
 */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const kept = raw
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N} '-]/gu, '')
    .replace(/ +/g, ' ')
    .trim();
  return Array.from(kept).slice(0, NAME_MAX).join('').trim();
}

function clampVolume(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.min(1, Math.max(0, Math.round(raw * 100) / 100)) : DEFAULT_SETTINGS.volume;
}

function sessionChoice(raw: unknown): number {
  return typeof raw === 'number' && (SESSION_CHOICES as readonly number[]).includes(raw) ? raw : DEFAULT_SETTINGS.sessionMinutes;
}

/** Used for stored and typed data, which is not trusted: anything unusable becomes the default. */
export function normalizeSettings(stored: unknown): Settings {
  const obj = typeof stored === 'object' && stored !== null ? (stored as Record<string, unknown>) : {};
  return {
    name: sanitizeName(obj.name),
    volume: clampVolume(obj.volume),
    musicOn: typeof obj.musicOn === 'boolean' ? obj.musicOn : DEFAULT_SETTINGS.musicOn,
    sessionMinutes: sessionChoice(obj.sessionMinutes),
  };
}
