import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl, parseUrlList, collectTargets } from '../src/urls.js';

test('normalizeUrl adds a scheme when it is missing', () => {
  assert.equal(normalizeUrl('example.com'), 'https://example.com/');
  assert.equal(normalizeUrl('  example.com/pricing?x=1 '), 'https://example.com/pricing?x=1');
  assert.equal(normalizeUrl('//cdn.example.com/a'), 'https://cdn.example.com/a');
  assert.equal(normalizeUrl('localhost:3000'), 'http://localhost:3000/');
  assert.equal(normalizeUrl('127.0.0.1:8080/x'), 'http://127.0.0.1:8080/x');
  assert.equal(normalizeUrl('http://example.com'), 'http://example.com/');
});

test('normalizeUrl rejects bad input', () => {
  assert.throws(() => normalizeUrl(''), /empty/);
  assert.throws(() => normalizeUrl('javascript:alert(1)'), /Unsupported URL scheme/);
  assert.throws(() => normalizeUrl('ftp://example.com'), /Unsupported/);
  assert.throws(() => normalizeUrl('file:///index.html'), /Unsupported/);
  assert.throws(() => normalizeUrl('https://'), /valid URL|no host/);
});

test('parseUrlList reads names, comments and blank lines', () => {
  const list = parseUrlList(
    [
      '# my sites',
      'https://example.com   home',
      '',
      'example.com/pricing pricing # main plans page',
      '   example.org',
    ].join('\r\n')
  );
  assert.deepEqual(list, [
    { url: 'https://example.com/', name: 'home', line: 2 },
    { url: 'https://example.com/pricing', name: 'pricing', line: 4 },
    { url: 'https://example.org/', line: 5 },
  ]);
});

test('parseUrlList keeps a label of several words', () => {
  const list = parseUrlList('https://example.com/pricing   Pricing page\nexample.com/docs\tDocs home # comment');
  assert.deepEqual(
    list.map((e) => e.name),
    ['Pricing page', 'Docs home']
  );
});

test('parseUrlList keeps # fragments that are part of a URL', () => {
  const [entry] = parseUrlList('https://example.com/docs#install');
  assert.equal(entry.url, 'https://example.com/docs#install');
});

test('parseUrlList accepts CSV with a header row', () => {
  const list = parseUrlList('﻿url,name\n"https://example.com",home\nexample.net,net\n');
  assert.deepEqual(
    list.map((e) => [e.url, e.name]),
    [
      ['https://example.com/', 'home'],
      ['https://example.net/', 'net'],
    ]
  );
});

test('parseUrlList keeps commas inside quoted CSV fields', () => {
  const list = parseUrlList(
    [
      'url,name',
      '"https://example.com/search?ids=1,2,3",search',
      '"https://example.com/img/w_100,h_100/a.png", "Image, resized"',
      'https://example.com/about,"About ""us"""',
    ].join('\n')
  );
  assert.deepEqual(
    list.map((e) => [e.url, e.name]),
    [
      ['https://example.com/search?ids=1,2,3', 'search'],
      ['https://example.com/img/w_100,h_100/a.png', 'Image, resized'],
      ['https://example.com/about', 'About "us"'],
    ]
  );
});

test('parseUrlList reports every bad line at once', () => {
  assert.throws(
    () => parseUrlList('example.com\nmailto:a@example.com\nftp://x.example\n'),
    (err) => err.details.length === 2 && /line 2/.test(err.message) && /line 3/.test(err.message)
  );
});

test('collectTargets merges and removes duplicates', () => {
  const t = collectTargets(['example.com', 'https://example.com/'], [
    { url: 'https://example.com/', name: 'home' },
    { url: 'https://example.com/', name: 'home' },
  ]);
  assert.deepEqual(t, [
    { url: 'https://example.com/' },
    { url: 'https://example.com/', name: 'home' },
  ]);
});
