import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSavedResults } from '../src/load-results.js';
import { fixture } from './helpers.js';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'lhr');

test('groups saved runs by URL and form factor', async () => {
  const { pages, skipped, files } = await loadSavedResults([fixtures]);
  assert.equal(files, 7);
  assert.deepEqual(skipped, []);
  const summary = pages.map((p) => [p.url, p.formFactor, p.runs, p.scores.performance ?? null]);
  assert.deepEqual(summary, [
    ['https://example.com/blog', 'mobile', 2, 42],
    ['https://example.com/', 'desktop', 2, 96],
    ['https://example.com/', 'mobile', 3, 68],
  ]);
});

test('reads PageSpeed Insights responses and skips files that are not results', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lh-load-'));
  try {
    await writeFile(path.join(dir, 'psi.json'), JSON.stringify({ id: 'x', lighthouseResult: fixture('home-desktop-1') }));
    await writeFile(path.join(dir, 'broken.json'), '{');
    await writeFile(path.join(dir, 'other.json'), '{"hello":1}');
    await writeFile(path.join(dir, 'notes.txt'), 'ignored');
    const { pages, skipped } = await loadSavedResults([dir]);
    assert.equal(pages.length, 1);
    assert.equal(pages[0].scores.performance, 94);
    assert.equal(skipped.length, 2);
    assert.match(skipped.join('\n'), /other\.json: Not a Lighthouse result/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('single files and missing paths', async () => {
  const { pages } = await loadSavedResults([path.join(fixtures, 'home-mobile-1.json')]);
  assert.equal(pages[0].runs, 1);
  await assert.rejects(loadSavedResults(['nope-not-here']), /Cannot find nope-not-here/);
});
