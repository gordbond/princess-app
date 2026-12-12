import type { Settings } from '../core/settings';
import type { AudioEngine } from '../platform/audio';

export type ScreenId = 'title' | 'hall' | 'dance' | 'sing' | 'snow' | 'snap' | 'grownup' | 'check';

export interface Screen {
  destroy(): void;
}

export interface App {
  go(id: ScreenId): void;
  audio: AudioEngine;
  settings(): Settings;
  save(next: Settings): Promise<void>;
}

export type Mount = (host: HTMLElement, app: App) => Screen;
