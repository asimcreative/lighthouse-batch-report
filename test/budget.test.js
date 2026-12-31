import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  normalizeBudget, loadBudget, matchesPattern, limitsFor, checkBudget, budgetFromFlags, describeFailure,
} from '../src/budget.js';
import { aggregateRuns } from '../src/aggregate.js';
import { summarizeLhr } from '../src/extract.js';
import { fixture } from './helpers.js';

const page = (...names) => aggregateRuns(names.map((n) => summarizeLhr(fixture(n))));

const budget = normalizeBudget({
  scores: { performance: 90, accessibility: 90, seo: 90 },
  metrics: { lcp: 2500, cls: 0.1, tbt: 200 },
  mobile: { scores: { performance: 60 }, metrics: { lcp: 5000 } },
  pages: [{ match: '/blog/**', scores: { performance: 40 }, metrics: { tbt: null } }],
});

test('rejects typos inside sections instead of dropping the limit', () => {
  assert.throws(() => normalizeBudget({ mobile: { score: { performance: 90 } } }), /Unknown key "score" in budget\.mobile/);
  assert.throws(() => normalizeBudget({ desktop: { lcp: 2500 } }), /Unknown key "lcp" in budget\.desktop/);
  assert.throws(() => normalizeBudget({ pages: [{ match: '/a', metric: { lcp: 2500 } }] }), /Unknown key "metric" in budget\.pages\[0\]/);
  assert.throws(() => normalizeBudget({ pages: [{ match: '/a', formfactor: 'mobile' }] }), /Unknown key "formfactor"/);
  assert.throws(() => normalizeBudget({ pages: [{ match: '/a', formFactor: 'phone' }] }), /formFactor must be "mobile" or "desktop"/);
  assert.throws(() => normalizeBudget({ scores: 90 }), /budget\.scores must be an object/);
  assert.throws(() => normalizeBudget({ mobile: { metrics: [2500] } }), /budget\.mobile\.metrics must be an object/);
});

test('validates the budget shape', () => {
  assert.throws(() => normalizeBudget({ score: {} }), /Unknown budget key "score"/);
  assert.throws(() => normalizeBudget({ scores: { speed: 90 } }), /unknown category "speed"/);
  assert.throws(() => normalizeBudget({ scores: { seo: 120 } }), /0 to 100/);
  assert.throws(() => normalizeBudget({ metrics: { fid: 100 } }), /unknown metric "fid"/);
  assert.throws(() => normalizeBudget({ pages: [{ scores: {} }] }), /match/);
  assert.throws(() => normalizeBudget([]), /JSON object/);
});

test('matchesPattern', () => {
  assert.ok(matchesPattern('/blog/*', 'https://example.com/blog/post'));
  assert.ok(!matchesPattern('/blog/*', 'https://example.com/blog/2026/post'));
  assert.ok(matchesPattern('/blog/**', 'https://example.com/blog/2026/post'));
  assert.ok(matchesPattern('/blog', 'https://example.com/blog/'));
  assert.ok(matchesPattern('/', 'https://example.com'));
  assert.ok(matchesPattern('https://shop.example.com/**', 'https://shop.example.com/cart'));
  assert.ok(!matchesPattern('https://shop.example.com/**', 'https://example.com/cart'));
  assert.ok(matchesPattern('/search?q=*', 'https://example.com/search?q=shoes'));
});

test('limitsFor layers base, form factor and pages', () => {
  assert.deepEqual(limitsFor(budget, 'https://example.com/', 'desktop'), {
    scores: { performance: 90, accessibility: 90, seo: 90 },
    metrics: { lcp: 2500, cls: 0.1, tbt: 200 },
  });
  assert.deepEqual(limitsFor(budget, 'https://example.com/', 'mobile').scores.performance, 60);
  const blog = limitsFor(budget, 'https://example.com/blog/post', 'mobile');
  assert.equal(blog.scores.performance, 40);
  assert.equal('tbt' in blog.metrics, false);
});

test('checkBudget lists every failed score and metric', () => {
  const failures = checkBudget(page('home-mobile-1', 'home-mobile-2', 'home-mobile-3'), budget);
  assert.deepEqual(failures, [
    { kind: 'score', key: 'accessibility', actual: 88, limit: 90 },
    { kind: 'metric', key: 'cls', actual: 0.12, limit: 0.1 },
    { kind: 'metric', key: 'tbt', actual: 450, limit: 200 },
  ]);
  assert.deepEqual(checkBudget(page('home-desktop-1', 'home-desktop-2'), budget).map(describeFailure), [
    'accessibility 88 < 90',
  ]);
});

test('checkBudget ignores failed pages and categories that were not run', () => {
  assert.deepEqual(checkBudget(page('blog-mobile-2'), budget), []);
  const onlyPerf = { ...page('home-desktop-1'), scores: { performance: 95 } };
  assert.deepEqual(checkBudget(onlyPerf, normalizeBudget({ scores: { seo: 99 } })), []);
  assert.deepEqual(checkBudget(page('home-desktop-1'), null), []);
});

test('budgetFromFlags merges over a file budget', () => {
  const b = budgetFromFlags(['performance=95,seo=100'], ['lcp=2000', 'cls:0.05'], budget);
  assert.equal(b.scores.performance, 95);
  assert.equal(b.scores.seo, 100);
  assert.equal(b.scores.accessibility, 90);
  assert.equal(b.metrics.lcp, 2000);
  assert.equal(b.metrics.cls, 0.05);
  assert.equal(b.mobile.scores.performance, 60);
  assert.throws(() => budgetFromFlags(['performance']), /name=value/);
  assert.throws(() => budgetFromFlags([], ['speed=1']), /unknown metric/);
});

test('describeFailure formats units', () => {
  assert.equal(describeFailure({ kind: 'metric', key: 'lcp', actual: 4512.4, limit: 2500 }), 'LCP 4512 ms > 2500 ms');
  assert.equal(describeFailure({ kind: 'metric', key: 'bytes', actual: 2150000, limit: 1600000 }), 'Weight 2100 KiB > 1563 KiB');
  assert.equal(describeFailure({ kind: 'metric', key: 'cls', actual: 0.31, limit: 0.1 }), 'CLS 0.31 > 0.1');
  assert.equal(describeFailure({ kind: 'score', key: 'seo', actual: null, limit: 90 }), 'seo n/a < 90');
});

test('loadBudget reads and validates a file', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lh-budget-'));
  try {
    const good = path.join(dir, 'b.json');
    await writeFile(good, JSON.stringify({ scores: { performance: 80 } }));
    assert.equal((await loadBudget(good)).scores.performance, 80);
    const bad = path.join(dir, 'bad.json');
    await writeFile(bad, '{ nope');
    await assert.rejects(loadBudget(bad), /not valid JSON/);
    await assert.rejects(loadBudget(path.join(dir, 'missing.json')), /Cannot read budget file/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
