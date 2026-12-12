import type { Settings } from '../core/settings';

export type ScreenId = 'title' | 'hall' | 'dance' | 'sing' | 'snow' | 'snap' | 'grownup' | 'check';

export interface Screen {
  destroy(): void;
}

export interface App {
  go(id: ScreenId): void;
  settings(): Settings;
  save(next: Settings): Promise<void>;
}

export type Mount = (host: HTMLElement, app: App) => Screen;
