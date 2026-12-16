/**
 * Runs the real Lighthouse against a local page. It needs Chrome and takes
 * around half a minute, so it only runs when asked:
 *
 *     npm run test:e2e        (or LIGHTHOUSE_E2E=1 npm test)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { runAudits } from '../src/runner.js';
import { buildReport } from '../src/report/model.js';
import { normalizeBudget } from '../src/budget.js';

const wanted = process.env.LIGHTHOUSE_E2E || process.env.npm_lifecycle_event === 'test:e2e';
const skip = wanted ? false : 'run "npm run test:e2e" (or set LIGHTHOUSE_E2E=1) to run Lighthouse against a local page';

test('audits a local page on mobile and desktop', { skip, timeout: 240000 }, async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Local test page</title><meta name="description" content="A small page for testing.">
      </head><body><main><h1>Hello</h1><p>Small and fast.</p></main></body></html>`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  try {
    const runs = [];
    const pages = await runAudits(
      [{ url }],
      { presets: ['mobile', 'desktop'], runs: 1, categories: ['performance', 'seo'], throttling: 'simulate', timeout: 30000, saveReports: true },
      { onRun: (r) => runs.push(r) }
    );
    assert.equal(runs.length, 2);
    assert.deepEqual(pages.map((p) => p.formFactor), ['mobile', 'desktop']);
    for (const p of pages) {
      assert.equal(p.error, null);
      assert.ok(p.scores.performance >= 50, `performance ${p.scores.performance}`);
      assert.equal(typeof p.scores.seo, 'number');
      assert.equal(p.scores.accessibility, undefined);
      assert.ok(p.metrics.lcp > 0);
      assert.match(p.reportHtml, /<html/);
    }
    const report = buildReport({ pages, budget: normalizeBudget({ scores: { performance: 50 } }) });
    assert.equal(report.totals.budgetFailed, 0);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
