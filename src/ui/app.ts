import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from '../core/settings';
import { AudioEngine } from '../platform/audio';
import { checkForUpdate } from '../capability/swState';
import { loadSettings, saveSettings } from '../platform/store';
import { watchForUpdate } from '../platform/update';
import { mountActivity } from './activity';
import { mountDance } from './dance';
import { mountCheck, mountGrownup } from './grownup';
import { mountHall } from './hall';
import { mountSing } from './sing';
import { mountSnow } from './snow';
import { mountTitle } from './title';
import type { App, Mount, Screen, ScreenId } from './screens';

const MOUNTS: Record<ScreenId, Mount> = {
  title: mountTitle,
  hall: mountHall,
  dance: mountDance,
  sing: mountSing,
  snow: mountSnow,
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

  const audio = new AudioEngine();
  audio.setSettings(settings);
  // iOS starts audio only from a tap, so the first tap anywhere unlocks it, and later taps wake it if it was put to sleep.
  const wake = (): void => {
    audio.unlock();
  };
  document.addEventListener('click', wake, true);
  document.addEventListener('touchend', wake, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.pause();
      return;
    }
    audio.resume();
    // Coming back to the app is when a phone that was left open can find a newer version.
    void checkForUpdate();
  });

  // Leaving the app (Home, lock, closing) must silence it. pagehide covers the cases where visibilitychange does not fire.
  window.addEventListener('pagehide', () => audio.pause());

  let saveQueue: Promise<void> = Promise.resolve();
  let current: Screen | null = null;
  let updateReady = false;
  let currentId: ScreenId = 'title';
  watchForUpdate(() => {
    // Still on the first screen: nothing to interrupt, so switch to the new version now.
    if (currentId === 'title') window.location.reload();
    else updateReady = true;
  });

  const app: App = {
    audio,
    go(id) {
      // A new version waits until she is back at the hall, then the page reloads onto it.
      if (id === 'hall' && updateReady) {
        window.location.reload();
        return;
      }
      current?.destroy();
      root.replaceChildren();
      currentId = id;
      current = MOUNTS[id](root, app);
    },
    async checkUpdate() {
      await checkForUpdate();
      // A new worker installs and takes over in the background; give it a few seconds.
      for (let i = 0; i < 25 && !updateReady; i += 1) await new Promise((r) => setTimeout(r, 200));
      if (updateReady) window.location.reload();
      return updateReady;
    },
    settings: () => settings,
    save(next) {
      // The new settings count straight away, so two quick changes build on each other,
      // and the writes to storage are queued so they land in order.
      const clean = normalizeSettings(next);
      settings = clean;
      audio.setSettings(clean);
      const write = saveQueue.then(() => saveSettings(clean));
      saveQueue = write.catch(() => undefined);
      return write;
    },
  };
  app.go('title');
}
