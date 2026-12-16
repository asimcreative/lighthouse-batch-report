import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeLhr, toScore, stripMarkdown } from '../src/extract.js';
import { fixture } from './helpers.js';

test('reads scores, metrics and request count', () => {
  const s = summarizeLhr(fixture('home-mobile-1'));
  assert.equal(s.requestedUrl, 'https://example.com/');
  assert.equal(s.formFactor, 'mobile');
  assert.equal(s.lighthouseVersion, '13.8.0');
  assert.equal(s.error, null);
  assert.deepEqual(s.scores, { performance: 71, accessibility: 88, 'best-practices': 96, seo: 92 });
  assert.deepEqual(s.metrics, {
    fcp: 2100, lcp: 4200, tbt: 380, cls: 0.12, si: 3900, tti: 6100, ttfb: 420, bytes: 2150000,
  });
  assert.equal(s.requests, 64);
});

test('lists failing audits worst first, without metrics, passes or manual checks', () => {
  const { issues } = summarizeLhr(fixture('home-mobile-1'));
  assert.deepEqual(
    issues.map((i) => i.id),
    ['color-contrast', 'image-alt', 'render-blocking-insight', 'uses-long-cache-ttl']
  );
  assert.equal(issues[1].title, 'Image elements do not have [alt] attributes');
  assert.equal(issues[2].displayValue, 'Est savings of 600 ms');
  assert.equal(issues[3].score, 50);
});

test('follows redirects and keeps run warnings', () => {
  const s = summarizeLhr(fixture('blog-mobile-1'));
  assert.equal(s.requestedUrl, 'https://example.com/blog');
  assert.equal(s.finalUrl, 'https://example.com/blog/');
  assert.equal(s.warnings.length, 1);
});

test('turns a runtime error into a short message with null scores', () => {
  const s = summarizeLhr(fixture('blog-mobile-2'));
  assert.equal(s.error, 'NO_FCP: The page did not paint any content.');
  assert.equal(s.scores.performance, null);
  assert.equal(s.metrics.lcp, null);
});

test('rejects things that are not Lighthouse results', () => {
  assert.throws(() => summarizeLhr({}), /Not a Lighthouse result/);
  assert.throws(() => summarizeLhr(null), /Not a Lighthouse result/);
});

test('toScore and stripMarkdown', () => {
  assert.equal(toScore(0.995), 100);
  assert.equal(toScore(0.444), 44);
  assert.equal(toScore(null), null);
  assert.equal(toScore(Number.NaN), null);
  assert.equal(stripMarkdown('Use `<title>` [Learn more](https://example.com)'), 'Use <title> Learn more');
});
