import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { writeReports, writeRun, uniqueSlugs, urlSlug } from '../src/writer.js';
import { buildReport } from '../src/report/model.js';
import { loadSavedResults } from '../src/load-results.js';
import { samplePages, fixture } from './helpers.js';

test('urlSlug', () => {
  assert.equal(urlSlug('https://www.example.com/'), 'example.com');
  assert.equal(urlSlug('https://example.com/blog/post-1?page=2'), 'example.com_blog_post-1_page_2');
  assert.equal(urlSlug('http://localhost:8000/admin'), 'localhost-8000_admin');
  assert.equal(urlSlug('not a url'), 'page');
});

test('writes html, csv and json and links saved Lighthouse reports', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lh-write-'));
  try {
    const pages = samplePages();
    pages[0].reportHtml = '<html>mobile</html>';
    pages[1].reportHtml = '<html>desktop</html>';
    const { written, report } = await writeReports(buildReport({ pages }), { outDir: dir, name: 'weekly', formats: ['html', 'csv', 'json'] });
    assert.deepEqual(
      written.map((f) => path.relative(dir, f).split(path.sep).join('/')),
      ['weekly-pages/example.com-mobile.html', 'weekly-pages/example.com-desktop.html', 'weekly.html', 'weekly.csv', 'weekly.json']
    );
    const json = JSON.parse(await readFile(path.join(dir, 'weekly.json'), 'utf8'));
    assert.equal(json.pages[0].reportFile, 'weekly-pages/example.com-mobile.html');
    assert.equal('reportHtml' in json.pages[0], false);
    assert.equal('reportHtml' in report.pages[0], false);
    const html = await readFile(path.join(dir, 'weekly.html'), 'utf8');
    assert.match(html, /href="weekly-pages\/example\.com-desktop\.html"/);
    assert.equal(await readFile(path.join(dir, 'weekly-pages', 'example.com-mobile.html'), 'utf8'), '<html>mobile</html>');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('saved runs can be read back with --from', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lh-runs-'));
  try {
    for (const [i, n] of ['home-mobile-1', 'home-mobile-2', 'home-mobile-3'].entries()) {
      await writeRun(fixture(n), { outDir: dir, name: 'r', url: 'https://example.com/', preset: 'mobile', run: i + 1 });
    }
    const files = await readdir(path.join(dir, 'r-runs'));
    assert.deepEqual(files, ['example.com-mobile-run1.json', 'example.com-mobile-run2.json', 'example.com-mobile-run3.json']);
    const { pages } = await loadSavedResults([path.join(dir, 'r-runs')]);
    assert.equal(pages[0].scores.performance, 68);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('uniqueSlugs never gives two URLs the same file name', () => {
  assert.deepEqual(
    uniqueSlugs(['https://example.com/a/b', 'https://example.com/a?b', 'http://www.example.com/a/b', 'https://example.com/a/b-2']),
    ['example.com_a_b', 'example.com_a_b-2', 'example.com_a_b-3', 'example.com_a_b-2-2']
  );
  const long = `https://example.com/${'x'.repeat(120)}`;
  assert.equal(new Set(uniqueSlugs([`${long}1`, `${long}2`])).size, 2);
});

test('saved runs of URLs with the same slug do not overwrite each other', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lh-runs-'));
  try {
    const urls = ['https://example.com/a/b', 'https://example.com/a?b'];
    const slugs = uniqueSlugs(urls);
    for (const [i, url] of urls.entries()) {
      await writeRun({ ...fixture('home-mobile-1'), requestedUrl: url }, { outDir: dir, name: 'r', url, slug: slugs[i], preset: 'mobile', run: 1 });
    }
    const { pages } = await loadSavedResults([path.join(dir, 'r-runs')]);
    assert.deepEqual(pages.map((p) => p.url).sort(), [...urls].sort());
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
