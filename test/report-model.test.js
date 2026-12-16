import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBand, metricBand, formatMetric } from '../src/report/bands.js';
import { buildReport, exitCodeFor } from '../src/report/model.js';
import { normalizeBudget } from '../src/budget.js';
import { samplePages } from './helpers.js';

test('score bands follow Lighthouse colours', () => {
  assert.equal(scoreBand(100), 'good');
  assert.equal(scoreBand(90), 'good');
  assert.equal(scoreBand(89), 'average');
  assert.equal(scoreBand(50), 'average');
  assert.equal(scoreBand(49), 'poor');
  assert.equal(scoreBand(0), 'poor');
  assert.equal(scoreBand(null), 'na');
});

test('metric bands use Core Web Vitals thresholds', () => {
  assert.equal(metricBand('lcp', 2500), 'good');
  assert.equal(metricBand('lcp', 2501), 'average');
  assert.equal(metricBand('lcp', 4001), 'poor');
  assert.equal(metricBand('cls', 0.05), 'good');
  assert.equal(metricBand('cls', 0.3), 'poor');
  assert.equal(metricBand('tbt', null), 'na');
  assert.equal(metricBand('unknown', 1), 'na');
});

test('formatMetric', () => {
  assert.equal(formatMetric('lcp', 4512), '4.5 s');
  assert.equal(formatMetric('tbt', 450), '450 ms');
  assert.equal(formatMetric('cls', 0.12), '0.12');
  assert.equal(formatMetric('cls', 0), '0');
  assert.equal(formatMetric('bytes', 2150000), '2.1 MiB');
  assert.equal(formatMetric('bytes', 300000), '293 KiB');
  assert.equal(formatMetric('fcp', null), '-');
});

test('buildReport adds budget results and totals', () => {
  const budget = normalizeBudget({ scores: { performance: 90 } });
  const report = buildReport({ pages: samplePages(), budget, version: '1.0.0', startedAt: '2026-12-16T09:00:00.000Z' });
  assert.equal(report.tool.version, '1.0.0');
  assert.equal(report.lighthouseVersion, '13.8.0');
  assert.equal(report.totals.pages, 4);
  assert.equal(report.totals.failed, 1);
  assert.equal(report.totals.budgetFailed, 2);
  assert.equal(report.pages[0].budget.failures[0].text, 'performance 68 < 90');
  assert.equal(report.pages[1].budget.passed, true);
  assert.equal(report.pages[3].budget.checked, false);
  assert.equal(report.averages.mobile.performance, 55);
  assert.equal(exitCodeFor(report), 2);
});

test('exit codes', () => {
  const pages = samplePages().slice(0, 3);
  assert.equal(exitCodeFor(buildReport({ pages })), 0);
  assert.equal(exitCodeFor(buildReport({ pages, budget: normalizeBudget({ scores: { performance: 90 } }) })), 1);
  assert.equal(exitCodeFor(buildReport({ pages, budget: normalizeBudget({ scores: { performance: 10 } }) })), 0);
});
