import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCli, parseDuration, defaultName, UsageError } from '../src/args.js';

const now = new Date(2026, 11, 16, 9, 5);

test('defaults', () => {
  const o = parseCli(['example.com'], now);
  assert.deepEqual(o.urls, ['example.com']);
  assert.deepEqual(o.presets, ['mobile']);
  assert.equal(o.runs, 3);
  assert.deepEqual(o.categories, ['performance', 'accessibility', 'best-practices', 'seo']);
  assert.deepEqual(o.formats, ['html', 'csv', 'json']);
  assert.equal(o.outDir, 'lighthouse-reports');
  assert.equal(o.name, 'lighthouse-2026-12-16-0905');
  assert.equal(o.throttling, 'simulate');
  assert.equal(o.timeout, 45000);
  assert.equal(o.color, true);
});

test('reads every option', () => {
  const o = parseCli([
    '-f', 'urls.txt', '-p', 'both', '-n', '5', '-c', 'perf,a11y,bp', '-o', 'out', '--name', 'weekly',
    '--format', 'html,csv', '--save-reports', '--save-runs', '-b', 'budget.json', '--min-score', 'performance=90',
    '--max-metric', 'lcp=2500', '--throttling', 'devtools', '--chrome-flags=--no-sandbox  --mute-audio',
    '-t', '1m', '--json', '-q', '--no-color',
  ], now);
  assert.equal(o.file, 'urls.txt');
  assert.deepEqual(o.presets, ['mobile', 'desktop']);
  assert.equal(o.runs, 5);
  assert.deepEqual(o.categories, ['performance', 'accessibility', 'best-practices']);
  assert.deepEqual(o.formats, ['html', 'csv']);
  assert.equal(o.name, 'weekly');
  assert.equal(o.saveReports, true);
  assert.equal(o.saveRuns, true);
  assert.equal(o.budgetFile, 'budget.json');
  assert.deepEqual(o.minScores, ['performance=90']);
  assert.deepEqual(o.maxMetrics, ['lcp=2500']);
  assert.equal(o.throttling, 'devtools');
  assert.deepEqual(o.chromeFlags, ['--no-sandbox', '--mute-audio']);
  assert.equal(o.timeout, 60000);
  assert.equal(o.json, true);
  assert.equal(o.quiet, true);
  assert.equal(o.color, false);
});

test('--from and --format none', () => {
  const o = parseCli(['--from', 'runs/', '--from', 'more.json', '--format', 'none'], now);
  assert.deepEqual(o.from, ['runs/', 'more.json']);
  assert.deepEqual(o.formats, []);
});

test('usage errors', () => {
  for (const argv of [
    [],
    ['x.com', '-p', 'tablet'],
    ['x.com', '-n', '0'],
    ['x.com', '-n', '20'],
    ['x.com', '-c', 'speed'],
    ['x.com', '--format', 'pdf'],
    ['x.com', '--throttling', 'fast'],
    ['x.com', '-t', '1s'],
    ['x.com', '--name', '../x'],
    ['x.com', '--from', 'dir'],
    ['--from', 'dir', '--save-runs'],
    ['x.com', '--what'],
  ]) {
    assert.throws(() => parseCli(argv, now), UsageError, argv.join(' '));
  }
  assert.equal(parseCli(['--help']).help, true);
});

test('parseDuration and defaultName', () => {
  assert.equal(parseDuration('45s', '-t'), 45000);
  assert.equal(parseDuration('90000', '-t'), 90000);
  assert.equal(parseDuration('1.5m', '-t'), 90000);
  assert.throws(() => parseDuration('soon', '-t'), UsageError);
  assert.equal(defaultName(new Date(2026, 0, 2, 3, 4)), 'lighthouse-2026-01-02-0304');
});
