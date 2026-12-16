import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = path.join(here, '..', 'bin', 'lighthouse-batch.js');
const fixtures = path.join(here, 'fixtures', 'lhr');
const cli = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

test('--help and --version', () => {
  const help = cli('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--max-metric/);
  assert.match(cli('-v').stdout, /^\d+\.\d+\.\d+\n$/);
});

test('usage errors exit with 2', () => {
  const r = cli('example.com', '--preset', 'watch');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--preset must be mobile, desktop or both/);
});

test('a bad budget fails before any audit', () => {
  const r = cli('example.com', '--min-score', 'speed=90');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown category "speed"/);
});

test('--from builds every report from saved results', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lh-cli-'));
  try {
    const r = cli('--from', fixtures, '-o', dir, '--name', 'saved');
    // One saved page has a failed run but still has results, so no hard failure.
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /example\.com\/blog\s+mobile\s+42/);
    assert.match(r.stderr, /Read 7 saved results for 3 pages/);
    const csv = await readFile(path.join(dir, 'saved.csv'), 'utf8');
    assert.equal(csv.trim().split('\r\n').length, 4);
    const html = await readFile(path.join(dir, 'saved.html'), 'utf8');
    assert.match(html, /<h1>Lighthouse batch report<\/h1>/);
    const json = JSON.parse(await readFile(path.join(dir, 'saved.json'), 'utf8'));
    assert.equal(json.pages.length, 3);
    assert.equal(json.settings.runs, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('budgets set exit code 1 and --json prints the report', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lh-cli-'));
  try {
    const budget = path.join(dir, 'budget.json');
    await writeFile(budget, JSON.stringify({ scores: { performance: 90 }, desktop: { scores: { performance: 95 } } }));
    const r = cli('--from', fixtures, '--budget', budget, '--max-metric', 'cls=0.1', '--format', 'none', '--json');
    assert.equal(r.status, 1);
    const report = JSON.parse(r.stdout);
    assert.equal(report.totals.budgetFailed, 2);
    const desktop = report.pages.find((p) => p.formFactor === 'desktop');
    assert.equal(desktop.budget.passed, true);
    const blog = report.pages.find((p) => p.url.endsWith('/blog'));
    assert.deepEqual(blog.budget.failures.map((f) => f.text), ['performance 42 < 90', 'CLS 0.31 > 0.1']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a page that could not be audited gives exit code 2', async () => {
  const r = cli('--from', path.join(fixtures, 'blog-mobile-2.json'), '--format', 'none');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /ERROR NO_FCP/);
});
