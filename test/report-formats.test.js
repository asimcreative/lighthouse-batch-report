import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderTable } from '../src/report/table.js';
import { renderCsv, csvCell } from '../src/report/csv.js';
import { renderJson } from '../src/report/json.js';
import { buildReport } from '../src/report/model.js';
import { normalizeBudget } from '../src/budget.js';
import { samplePages } from './helpers.js';

const report = buildReport({
  pages: samplePages(),
  budget: normalizeBudget({ scores: { performance: 90 }, metrics: { lcp: 2500 } }),
  version: '1.0.0',
  startedAt: '2026-12-16T09:00:00.000Z',
});

test('table has one aligned row per page and form factor', () => {
  const lines = renderTable(report).split('\n');
  assert.match(lines[0], /^URL\s+DEVICE\s+PERF\s+A11Y\s+BP\s+SEO\s+LCP\s+TBT\s+CLS\s+FCP\s+RUNS\s+BUDGET$/);
  assert.match(lines[1], /^example\.com\s+mobile\s+68\s+88\s+96\s+92\s+4\.5 s\s+450 ms\s+0\.12\s+2\.2 s\s+3\s+FAIL \(2\)$/);
  assert.match(lines[2], /^example\.com\s+desktop\s+96\s+88\s+100\s+92\s+1\.0 s\s+30 ms\s+0\.02\s+550 ms\s+2\s+pass$/);
  assert.match(lines[3], /example\.com\/blog\s+mobile\s+42 .* 1\/2\s+FAIL \(2\)$/);
  assert.match(lines[4], /example\.com\/old-page\s+mobile\s+ERROR NO_FCP: The page did not paint any content\.$/);
  assert.equal(lines[1].indexOf('mobile'), lines[0].indexOf('DEVICE'));
});

test('table lists budget failures and averages', () => {
  const text = renderTable(report);
  assert.match(text, /Budget failures:\n {2}example\.com \(mobile\): performance 68 < 90, LCP 4500 ms > 2500 ms/);
  assert.match(text, /Average mobile: PERF 55 {2}A11Y 94 {2}BP 87 {2}SEO 96/);
  assert.match(text, /Average desktop: PERF 96/);
});

test('table colours are ANSI and only on request', () => {
  assert.doesNotMatch(renderTable(report), /\x1b\[/);
  const colored = renderTable(report, { color: true });
  assert.match(colored, /\x1b\[31m42\x1b\[0m/); // poor score in red
  assert.match(colored, /\x1b\[32m96\x1b\[0m/); // good score in green
  assert.match(colored, /\x1b\[33m68\x1b\[0m/); // average in orange
});

test('csv has a header, one row per page and safe cells', () => {
  const csv = renderCsv(report);
  const lines = csv.trimEnd().split('\r\n');
  assert.equal(lines.length, 5);
  assert.equal(
    lines[0],
    'url,final_url,form_factor,performance,accessibility,best_practices,seo,fcp_ms,lcp_ms,tbt_ms,cls,si_ms,tti_ms,ttfb_ms,bytes_bytes,requests,runs,ok_runs,budget,budget_failures,error'
  );
  assert.equal(
    lines[1],
    'https://example.com/,https://example.com/,mobile,68,88,96,92,2200,4500,450,0.12,4000,6400,460,2155000,64,3,3,fail,performance 68 < 90; LCP 4500 ms > 2500 ms,'
  );
  assert.match(lines[4], /,mobile,{14}1,0,,,NO_FCP: The page did not paint any content\.$/);
});

test('csvCell quotes and defuses formulas', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell(-5), '-5');
  assert.equal(csvCell(null), '');
});

test('csvCell defuses every formula trigger (= + - @ tab CR) but keeps numbers', () => {
  const quote = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  for (const ch of ['=', '+', '-', '@', '\t', '\r']) {
    const value = `${ch}HYPERLINK("http://evil.example")`;
    assert.equal(csvCell(value), quote(`'${value}`), JSON.stringify(ch));
  }
  assert.equal(csvCell('-1+1'), "'-1+1");
  assert.equal(csvCell('+5'), "'+5");
  assert.equal(csvCell(-0.25), '-0.25');
  assert.equal(csvCell('-12'), '-12');
  assert.equal(csvCell('Performance 68 < 90'), 'Performance 68 < 90');
});

test('csv rows defuse formulas in page URLs and error text', () => {
  const evil = '=HYPERLINK("http://evil.example")';
  const pages = samplePages().map((p, i) => (i === 0 ? { ...p, url: evil, finalUrl: `@${evil}`, error: `-${evil}` } : p));
  const csv = renderCsv(buildReport({ pages, budget: null, version: '1.0.1', startedAt: '2026-12-16T09:00:00.000Z' }));
  const row = csv.split('\r\n')[1];
  assert.ok(row.startsWith(`"'=HYPERLINK(""http://evil.example"")","'@=HYPERLINK(`), row);
  assert.ok(row.endsWith(`"'-=HYPERLINK(""http://evil.example"")"`), row);
});

test('json round-trips the full report', () => {
  const parsed = JSON.parse(renderJson(report));
  assert.equal(parsed.tool.name, 'lighthouse-batch-report');
  assert.equal(parsed.pages.length, 4);
  assert.equal(parsed.pages[0].metrics.lcp, 4500);
  assert.equal(parsed.totals.budgetFailed, 2);
});
