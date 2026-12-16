import { test } from 'node:test';
import assert from 'node:assert/strict';
import { median, medianRunIndex, aggregateRuns, overallAverages } from '../src/aggregate.js';
import { summarizeLhr } from '../src/extract.js';
import { fixture } from './helpers.js';

const load = (...names) => names.map((n) => summarizeLhr(fixture(n)));

test('median', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([5, null, undefined, Number.NaN]), 5);
  assert.equal(median([]), null);
});

test('medianRunIndex picks the run closest to the median FCP and TTI', () => {
  const runs = load('home-mobile-1', 'home-mobile-2', 'home-mobile-3');
  // FCP 2100/2400/2200 and TTI 6100/6900/6400: run 3 is the middle one.
  assert.equal(medianRunIndex(runs), 2);
  assert.equal(medianRunIndex(runs.slice(0, 2)), 0);
  assert.equal(medianRunIndex([]), -1);
});

test('aggregateRuns takes the median of three mobile runs', () => {
  const page = aggregateRuns(load('home-mobile-1', 'home-mobile-2', 'home-mobile-3'));
  assert.equal(page.url, 'https://example.com/');
  assert.equal(page.formFactor, 'mobile');
  assert.equal(page.runs, 3);
  assert.equal(page.okRuns, 3);
  assert.deepEqual(page.scores, { performance: 68, accessibility: 88, 'best-practices': 96, seo: 92 });
  assert.deepEqual(page.spread.performance, { min: 64, max: 71 });
  assert.equal(page.metrics.lcp, 4500);
  assert.equal(page.metrics.tbt, 450);
  assert.equal(page.metrics.cls, 0.12);
  assert.equal(page.requests, 64);
  assert.equal(page.medianRun, 2);
  assert.equal(page.issues.length, 4);
});

test('aggregateRuns with an even number of runs averages the middle two', () => {
  const page = aggregateRuns(load('home-desktop-1', 'home-desktop-2'));
  assert.equal(page.scores.performance, 96); // (94 + 97) / 2 = 95.5, rounded
  assert.equal(page.metrics.lcp, 1000);
  assert.equal(page.formFactor, 'desktop');
});

test('failed runs are left out but counted', () => {
  const page = aggregateRuns(load('blog-mobile-1', 'blog-mobile-2'));
  assert.equal(page.runs, 2);
  assert.equal(page.okRuns, 1);
  assert.deepEqual(page.errors, ['NO_FCP: The page did not paint any content.']);
  assert.equal(page.error, null);
  assert.equal(page.scores.performance, 42);
  assert.equal(page.finalUrl, 'https://example.com/blog/');
  assert.equal(page.warnings.length, 1);
});

test('a page where every run failed carries the error', () => {
  const page = aggregateRuns(load('blog-mobile-2'));
  assert.equal(page.okRuns, 0);
  assert.match(page.error, /^NO_FCP/);
  assert.deepEqual(page.scores, {});
});

test('overallAverages per form factor, skipping failed pages', () => {
  const pages = [
    aggregateRuns(load('home-mobile-1', 'home-mobile-2', 'home-mobile-3')),
    aggregateRuns(load('blog-mobile-1')),
    aggregateRuns(load('home-desktop-1', 'home-desktop-2')),
    aggregateRuns(load('blog-mobile-2')),
  ];
  const avg = overallAverages(pages);
  assert.equal(avg.mobile.performance, 55); // (68 + 42) / 2
  assert.equal(avg.desktop.performance, 96);
  assert.equal(avg.mobile.seo, 96);
});
