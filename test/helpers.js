import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'lhr');

/** Load a saved Lighthouse result from test/fixtures/lhr. */
export function fixture(name) {
  return JSON.parse(readFileSync(path.join(dir, `${name}.json`), 'utf8'));
}
