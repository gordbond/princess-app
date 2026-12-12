import type { Settings } from '../core/settings';
import type { AudioEngine } from '../platform/audio';

export type ScreenId = 'title' | 'hall' | 'dance' | 'sing' | 'snow' | 'snap' | 'grownup' | 'check';

export interface Screen {
  destroy(): void;
}

export interface App {
  go(id: ScreenId): void;
  audio: AudioEngine;
  /** Looks for a newer version now. Resolves true when one has arrived (the page then reloads onto it). */
  checkUpdate(): Promise<boolean>;
  settings(): Settings;
  save(next: Settings): Promise<void>;
}

export type Mount = (host: HTMLElement, app: App) => Screen;
