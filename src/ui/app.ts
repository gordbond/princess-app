import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from '../core/settings';
import { loadSettings, saveSettings } from '../platform/store';
import { watchForUpdate } from '../platform/update';
import { mountActivity } from './activity';
import { mountCheck, mountGrownup } from './grownup';
import { mountHall } from './hall';
import { mountTitle } from './title';
import type { App, Mount, Screen, ScreenId } from './screens';

const MOUNTS: Record<ScreenId, Mount> = {
  title: mountTitle,
  hall: mountHall,
  dance: mountActivity('dance'),
  sing: mountActivity('sing'),
  snow: mountActivity('snow'),
  snap: mountActivity('snap'),
  grownup: mountGrownup,
  check: mountCheck,
};

export async function startApp(root: HTMLElement): Promise<void> {
  let settings: Settings = DEFAULT_SETTINGS;
  try {
    settings = (await loadSettings()) ?? DEFAULT_SETTINGS;
  } catch {
    // Storage may be blocked (a private window). The toy still works with the defaults.
  }

  let current: Screen | null = null;
  let updateReady = false;
  watchForUpdate(() => {
    updateReady = true;
  });

  const app: App = {
    go(id) {
      // A new version waits until she is back at the hall, then the page reloads onto it.
      if (id === 'hall' && updateReady) {
        window.location.reload();
        return;
      }
      current?.destroy();
      root.replaceChildren();
      current = MOUNTS[id](root, app);
    },
    settings: () => settings,
    async save(next) {
      const clean = normalizeSettings(next);
      await saveSettings(clean);
      settings = clean;
    },
  };
  app.go('title');
}
