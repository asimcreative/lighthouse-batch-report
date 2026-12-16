import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { summarizeLhr } from './extract.js';
import { aggregateRuns } from './aggregate.js';

/**
 * Build pages from Lighthouse JSON files saved earlier (by this tool, by the
 * lighthouse CLI with --output json, by Lighthouse CI, or downloaded from
 * PageSpeed Insights). Runs are grouped by requested URL and form factor.
 *
 * @param {string[]} inputs  files or folders (folders are read for *.json, not recursively)
 */
export async function loadSavedResults(inputs) {
  const files = [];
  for (const input of inputs) {
    let info;
    try {
      info = await stat(input);
    } catch {
      throw new Error(`Cannot find ${input}`);
    }
    if (info.isDirectory()) {
      const names = (await readdir(input)).filter((n) => n.toLowerCase().endsWith('.json')).sort();
      files.push(...names.map((n) => path.join(input, n)));
    } else {
      files.push(input);
    }
  }
  if (files.length === 0) throw new Error('No Lighthouse JSON files found');

  const groups = new Map();
  const skipped = [];
  for (const file of files) {
    let json;
    try {
      json = JSON.parse(await readFile(file, 'utf8'));
    } catch (err) {
      skipped.push(`${path.basename(file)}: ${err.message}`);
      continue;
    }
    // PageSpeed Insights API responses wrap the result.
    const lhr = json.lighthouseResult ?? json.lhr ?? json;
    let summary;
    try {
      summary = summarizeLhr(lhr);
    } catch (err) {
      skipped.push(`${path.basename(file)}: ${err.message}`);
      continue;
    }
    const key = `${summary.requestedUrl}\u0000${summary.formFactor}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(summary);
  }
  const pages = [...groups.values()].map((runs) => aggregateRuns(runs));
  return { pages, skipped, files: files.length };
}
