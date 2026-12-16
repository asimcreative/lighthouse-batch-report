import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderHtml, escapeHtml } from '../src/report/html.js';
import { buildReport } from '../src/report/model.js';
import { normalizeBudget } from '../src/budget.js';
import { samplePages } from './helpers.js';

const report = buildReport({
  pages: samplePages(),
  budget: normalizeBudget({ scores: { performance: 90 } }),
  settings: { runs: 3, throttling: 'simulate' },
  version: '1.0.0',
  startedAt: '2026-12-16T09:00:00.000Z',
  durationMs: 61000,
});
const html = renderHtml(report);

test('is a complete, self-contained document', () => {
  assert.match(html, /^<!DOCTYPE html>\n<html lang="en">/);
  assert.match(html, /<title>Lighthouse batch report - 2026-12-16 09:00 UTC<\/title>/);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<link[^>]+stylesheet/i);
  assert.doesNotMatch(html, /src="https?:/i);
  assert.match(html, /3 runs per page \(median\) · simulate throttling · Lighthouse 13\.8\.0 · took 61 s/);
  assert.match(html, /prefers-color-scheme: dark/);
});

test('colours scores by band', () => {
  assert.match(html, /<span class="badge badge--average" title="Performance: needs improvement">68<\/span>/);
  assert.match(html, /<span class="badge badge--good" title="Performance: good">96<\/span>/);
  assert.match(html, /<span class="badge badge--poor" title="Performance: poor">42<\/span>/);
  assert.match(html, /class="metric metric--poor" title="Largest Contentful Paint: poor">7\.9 s/);
  assert.match(html, /gauge gauge--average/);
});

test('shows budget status, failures, issues and errors', () => {
  assert.match(html, /<span class="status status--poor">Fail \(1\)<\/span>/);
  assert.match(html, /<span class="status status--good">Pass<\/span>/);
  assert.match(html, /<li>performance 68 &lt; 90<\/li>/);
  assert.match(html, /Image elements do not have \[alt\] attributes/);
  assert.match(html, /Lighthouse could not audit this page: NO_FCP/);
  assert.match(html, /1 of 2 runs failed/);
  assert.match(html, /2 over budget/);
});

test('ids are unique and every in-page link has a target', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target), target);
});

test('escapes page content and only links http(s) URLs', () => {
  const evil = samplePages().slice(0, 1).map((p) => ({
    ...p,
    url: 'javascript:alert(1)//<b>',
    issues: [{ id: 'x', title: '<img src=x onerror=alert(1)>', score: 0 }],
  }));
  const out = renderHtml(buildReport({ pages: evil }));
  assert.doesNotMatch(out, /<img src=x/);
  assert.doesNotMatch(out, /href="javascript:/);
  assert.match(out, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.equal(escapeHtml(`a&b"'<>`), 'a&amp;b&quot;&#39;&lt;&gt;');
});

test('links the saved full Lighthouse report when there is one', () => {
  const pages = samplePages().slice(0, 1).map((p) => ({ ...p, reportFile: 'lighthouse/example.com-mobile.html' }));
  assert.match(renderHtml(buildReport({ pages })), /<a href="lighthouse\/example\.com-mobile\.html">Full Lighthouse report/);
});
