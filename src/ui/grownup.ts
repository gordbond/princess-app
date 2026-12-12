// The grown-up area: plain text on a plain page, behind the 3-second lock.
// M1 holds the princess's name and a way to the device check; the rest arrives in M7.
import { sanitizeName, NAME_MAX } from '../core/settings';
import { APP_VERSION } from '../version';
import { renderCapabilityApp } from '../capability/ui';
import { el } from './dom';
import type { Mount } from './screens';

export const mountGrownup: Mount = (host, app) => {
  const page = el('div', 'plain');
  host.append(page);
  page.append(el('h1', undefined, 'Grown-ups'), el('p', 'sub', `Ice Castle v${APP_VERSION}`));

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
  page.append(label, save, note, check, back);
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
