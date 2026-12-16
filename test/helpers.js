import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarizeLhr } from '../src/extract.js';
import { aggregateRuns } from '../src/aggregate.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'lhr');

/** Load a saved Lighthouse result from test/fixtures/lhr. */
export function fixture(name) {
  return JSON.parse(readFileSync(path.join(dir, `${name}.json`), 'utf8'));
}

/**
 * Four aggregated pages from the fixtures: home on mobile (3 runs) and
 * desktop (2 runs), the blog on mobile with one failed run, and a page where
 * every run failed.
 */
export function samplePages() {
  const agg = (...names) => aggregateRuns(names.map((n) => summarizeLhr(fixture(n))));
  const dead = agg('blog-mobile-2');
  dead.url = 'https://example.com/old-page';
  return [
    agg('home-mobile-1', 'home-mobile-2', 'home-mobile-3'),
    agg('home-desktop-1', 'home-desktop-2'),
    agg('blog-mobile-1', 'blog-mobile-2'),
    dead,
  ];
}
