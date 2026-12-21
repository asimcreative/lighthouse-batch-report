import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { renderHtml } from './report/html.js';
import { renderCsv } from './report/csv.js';
import { renderJson } from './report/json.js';

/** A short, file system safe slug for a URL: example.com_blog_post */
export function urlSlug(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 'page';
  }
  const host = u.hostname.replace(/^www\./, '') + (u.port ? `-${u.port}` : '');
  const rest = (u.pathname + u.search)
    .split(/[/?&=]+/)
    .filter(Boolean)
    .join('_');
  return `${host}${rest ? `_${rest}` : ''}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, 100)
    .replace(/[-._]+$/, '');
}

function uniqueNames(names) {
  const used = new Set();
  return names.map((name) => {
    let candidate = name;
    for (let i = 2; used.has(candidate); i += 1) candidate = `${name}-${i}`;
    used.add(candidate);
    return candidate;
  });
}

/**
 * One slug per URL, in order, with -2, -3... where different URLs would get
 * the same one (/a/b and /a?b, http and https, or long URLs cut to 100 characters).
 */
export function uniqueSlugs(urls) {
  return uniqueNames(urls.map(urlSlug));
}

/**
 * Write the requested report files, plus the full Lighthouse report of each
 * median run when the pages carry one. Returns the written paths.
 */
export async function writeReports(report, { outDir, name, formats }) {
  const written = [];
  await mkdir(outDir, { recursive: true });

  const withHtml = report.pages.filter((p) => p.reportHtml);
  if (withHtml.length) {
    const folder = `${name}-pages`;
    await mkdir(path.join(outDir, folder), { recursive: true });
    const names = uniqueNames(withHtml.map((p) => `${urlSlug(p.url)}-${p.formFactor}`));
    for (const [i, p] of withHtml.entries()) {
      const rel = `${folder}/${names[i]}.html`;
      await writeFile(path.join(outDir, rel), p.reportHtml);
      p.reportFile = rel;
      written.push(path.join(outDir, rel));
    }
  }
  // The full Lighthouse HTML is large and lives in its own file.
  const clean = { ...report, pages: report.pages.map(({ reportHtml, ...rest }) => rest) };

  const renderers = { html: renderHtml, csv: renderCsv, json: renderJson };
  for (const format of formats) {
    const file = path.join(outDir, `${name}.${format}`);
    await writeFile(file, renderers[format](clean));
    written.push(file);
  }
  return { written, report: clean };
}

/**
 * Save one raw Lighthouse result (for --save-runs). Pass a `slug` from
 * uniqueSlugs() when saving several URLs, so none overwrites another.
 */
export async function writeRun(lhr, { outDir, name, url, preset, run, slug = urlSlug(url) }) {
  const folder = path.join(outDir, `${name}-runs`);
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, `${slug}-${preset}-run${run}.json`);
  await writeFile(file, JSON.stringify(lhr));
  return file;
}
