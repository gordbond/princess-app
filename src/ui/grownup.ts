// The grown-up area: plain text on a plain page, behind the 3-second lock.
// M1 holds the princess's name and a way to the device check; the rest arrives in M7.
import { sanitizeName, NAME_MAX } from '../core/settings';
import { APP_VERSION } from '../version';
import { renderCapabilityApp } from '../capability/ui';
import { MUSIC_KEYS } from '../core/music';
import { SFX_KEYS } from '../core/sfx';
import { el } from './dom';
import type { Settings } from '../core/settings';
import type { App, Mount } from './screens';

export const mountGrownup: Mount = (host, app) => {
  const page = el('div', 'plain');
  host.append(page);
  app.audio.stopMusic();
  const versionLine = el('p', 'sub', `Ice Castle v${APP_VERSION}`);
  page.append(el('h1', undefined, 'Grown-ups'), versionLine);
  // The build is the name of the offline copy this page is running from (it changes with every deploy).
  if ('caches' in window) {
    caches.keys().then(
      (keys) => {
        const build = keys.find((k) => k.startsWith('princess-app-'));
        if (build) versionLine.textContent = `Ice Castle v${APP_VERSION} (build ${build.slice('princess-app-'.length)})`;
      },
      () => undefined,
    );
  }
  const update = el('button', 'big alt', 'Check for update');
  update.type = 'button';
  const updateNote = el('p', 'sub');
  update.addEventListener('click', () => {
    update.disabled = true;
    updateNote.textContent = 'Looking for a newer version...';
    app.checkUpdate().then(
      (found) => {
        updateNote.textContent = found ? 'Updating...' : 'This is the newest version. (A just-published version can take up to 10 minutes to reach the phone.)';
        update.disabled = false;
      },
      () => {
        updateNote.textContent = 'Could not check.';
        update.disabled = false;
      },
    );
  });
  page.append(update, updateNote);

  const label = el('label', 'field');
  label.append(el('span', undefined, "Princess's name (shown on the first screen)"));
  const input = el('input');
  input.type = 'text';
  input.maxLength = NAME_MAX;
  input.autocomplete = 'off';
  input.value = app.settings().name;
  label.append(input);
  const note = el('p', 'sub');
  const save = el('button', 'big', 'Save name');
  save.type = 'button';
  save.addEventListener('click', () => {
    const name = sanitizeName(input.value);
    input.value = name;
    app.save({ ...app.settings(), name }).then(
      () => {
        note.textContent = name === '' ? 'Saved: no name will show.' : `Saved: ${name}`;
      },
      (err: unknown) => {
        note.textContent = `Could not save: ${err instanceof Error ? err.message : String(err)}`;
      },
    );
  });

  const check = el('button', 'big alt', 'Device check');
  check.type = 'button';
  check.addEventListener('click', () => app.go('check'));
  const back = el('button', 'big alt', 'Back to the castle');
  back.type = 'button';
  back.addEventListener('click', () => app.go('title'));
  page.append(label, save, note, soundSettings(app), soundTest(app), check, back);
  return { destroy: () => page.remove() };
};

export const mountCheck: Mount = (host, app) => {
  const page = el('div', 'plain');
  host.append(page);
  const back = el('button', 'big alt', 'Back to grown-ups');
  back.type = 'button';
  back.addEventListener('click', () => app.go('grownup'));
  const body = el('div');
  page.append(back, body);
  renderCapabilityApp(body);
  return { destroy: () => page.remove() };
};

function soundSettings(app: App): HTMLElement {
  const box = el('section', 'card');
  box.append(el('h2', undefined, 'Sound'));
  const volumeLabel = el('label', 'field');
  const volumeText = el('span', undefined, `Volume ${Math.round(app.settings().volume * 100)}`);
  const volume = el('input');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '100';
  volume.step = '5';
  volume.value = String(Math.round(app.settings().volume * 100));
  volumeLabel.append(volumeText, volume);
  const persist = (patch: Partial<Settings>): void => {
    app.save({ ...app.settings(), ...patch }).catch(() => undefined);
  };
  // The sound follows the slider while it moves, and is saved (with a chime to judge it by) when it is let go.
  volume.addEventListener('input', () => {
    volumeText.textContent = `Volume ${volume.value}`;
    app.audio.setSettings({ volume: Number(volume.value) / 100, musicOn: app.settings().musicOn });
  });
  volume.addEventListener('change', () => {
    persist({ volume: Number(volume.value) / 100 });
    app.audio.play('sfx.twinkle');
  });
  const musicLabel = el('label', 'field');
  const music = el('input');
  music.type = 'checkbox';
  music.checked = app.settings().musicOn;
  music.addEventListener('change', () => persist({ musicOn: music.checked }));
  musicLabel.append(music, el('span', undefined, ' Music on'));
  box.append(volumeLabel, musicLabel);
  return box;
}

/** Every sound by name, so each one can be played and judged on the device. */
function soundTest(app: App): HTMLElement {
  const box = el('section', 'card');
  box.append(el('h2', undefined, 'Sound test'));
  const status = el('p', 'sub', 'Tap a name to hear it. Tap a music name again to stop it.');
  box.append(status);
  for (const key of SFX_KEYS) {
    const button = el('button', 'big alt', key);
    button.type = 'button';
    button.addEventListener('click', () => {
      app.audio.play(key);
      status.textContent = `Audio: ${app.audio.state}`;
    });
    box.append(button);
  }
  for (const key of MUSIC_KEYS) {
    const button = el('button', 'big alt', key);
    button.type = 'button';
    button.addEventListener('click', () => {
      if (app.audio.musicKey === key) app.audio.stopMusic();
      else app.audio.playMusic(key);
      status.textContent = `Audio: ${app.audio.state}${app.settings().musicOn ? '' : ' (music is switched off)'}`;
    });
    box.append(button);
  }
  return box;
}
