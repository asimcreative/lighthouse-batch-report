import { readFile } from 'node:fs/promises';

/**
 * Normalise a URL typed by a person: adds https:// when no scheme is given,
 * keeps http and https URLs, rejects anything else.
 */
export function normalizeUrl(input) {
  let raw = String(input ?? '').trim();
  if (!raw) throw new Error('URL is empty');
  if (raw.startsWith('//')) raw = `https:${raw}`;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw) || /^localhost:\d+/i.test(raw)) {
    raw = /^(localhost|127\.|\[::1\])/i.test(raw) ? `http://${raw}` : `https://${raw}`;
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Not a valid URL: ${input}`);
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`Unsupported URL scheme "${url.protocol}" in ${input}`);
  }
  if (!url.hostname) throw new Error(`URL has no host: ${input}`);
  return url.href;
}

/**
 * Parse the text of a URL list file.
 *
 * One URL per line. Blank lines and lines starting with # are ignored, and
 * so is anything after " #" on a line. An optional label can follow the URL,
 * separated by whitespace, and is shown in the reports:
 *
 *     https://example.com           home
 *     https://example.com/pricing   pricing   # main plans page
 *
 * CSV exports work too: "url,name" with or without a header row.
 *
 * @returns {{ url: string, name?: string, line: number }[]}
 */
export function parseUrlList(text) {
  const out = [];
  const errors = [];
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  lines.forEach((rawLine, i) => {
    const line = rawLine.replace(/(^|\s)#.*$/, '').trim();
    if (!line) return;
    const parts = (line.includes(',') ? splitCsvLine(line) : /^(\S+)\s*(.*)$/.exec(line).slice(1)).filter(Boolean);
    if (i === 0 && /^url$/i.test(parts[0])) return; // CSV header
    const [first, name] = parts;
    try {
      const entry = { url: normalizeUrl(first), line: i + 1 };
      if (name) entry.name = name;
      out.push(entry);
    } catch (err) {
      errors.push(`line ${i + 1}: ${err.message}`);
    }
  });
  if (errors.length) {
    const e = new Error(`Invalid entries in URL list:\n  ${errors.join('\n  ')}`);
    e.details = errors;
    throw e;
  }
  return out;
}

/**
 * Split one CSV line into trimmed fields. A field in double quotes may
 * contain commas (a URL such as "https://example.com/?ids=1,2") and "" for
 * a literal quote, as spreadsheet apps write them.
 */
function splitCsvLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.trim() === '') {
      field = '';
      quoted = true;
    } else if (ch === ',') {
      fields.push(field.trim());
      field = '';
    } else {
      field += ch;
    }
  }
  fields.push(field.trim());
  return fields;
}

export async function readUrlList(file) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (err) {
    throw new Error(`Cannot read URL list ${file}: ${err.code ?? err.message}`);
  }
  return parseUrlList(text);
}

/** Merge URLs from the command line and the list file, dropping exact duplicates. */
export function collectTargets(cliUrls = [], listEntries = []) {
  const seen = new Set();
  const out = [];
  for (const entry of [...cliUrls.map((u) => ({ url: normalizeUrl(u) })), ...listEntries]) {
    const key = `${entry.url}\u0000${entry.name ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out;
}
