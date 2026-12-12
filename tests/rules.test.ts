import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sources(full, out);
    else if (/\.(ts|js)$/.test(name)) out.push(full);
  }
  return out;
}

describe('no speech anywhere (the toy has no spoken words)', () => {
  it('never uses text-to-speech or speech recognition', () => {
    const root = join(__dirname, '..');
    for (const file of [...sources(join(root, 'src')), ...sources(join(root, 'public'))]) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/speechSynthesis|SpeechSynthesisUtterance|SpeechRecognition/);
    }
  });
});
