import { readFile } from 'node:fs/promises';
import { METRICS } from './extract.js';

/**
 * Budgets: minimum category scores (0-100) and maximum metric values.
 *
 * {
 *   "scores":  { "performance": 90, "accessibility": 95, "seo": 95 },
 *   "metrics": { "lcp": 2500, "cls": 0.1, "tbt": 200 },
 *   "mobile":  { "scores": { "performance": 75 }, "metrics": { "lcp": 4000 } },
 *   "desktop": { "scores": { "performance": 95 } },
 *   "pages": [
 *     { "match": "/blog/*", "scores": { "performance": 70 } }
 *   ]
 * }
 *
 * Later sections override earlier ones: base, then "mobile"/"desktop", then
 * every matching entry in "pages" in order. A limit of null removes it.
 */

const SCORE_IDS = ['performance', 'accessibility', 'best-practices', 'seo', 'agentic-browsing'];

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function checkSection(section, where, extraKeys = []) {
  if (section === undefined) return;
  if (!isObject(section)) throw new Error(`${where} must be an object`);
  const allowed = ['scores', 'metrics', ...extraKeys];
  for (const key of Object.keys(section)) {
    // A misspelt key would silently drop the limit and let the page pass.
    if (!allowed.includes(key)) throw new Error(`Unknown key "${key}" in ${where} (use ${allowed.join(', ')})`);
  }
  for (const key of ['scores', 'metrics']) {
    if (section[key] != null && !isObject(section[key])) throw new Error(`${where}.${key} must be an object`);
  }
  for (const [key, value] of Object.entries(section.scores ?? {})) {
    if (!SCORE_IDS.includes(key)) throw new Error(`${where}.scores: unknown category "${key}" (use ${SCORE_IDS.join(', ')})`);
    if (value !== null && (typeof value !== 'number' || value < 0 || value > 100)) {
      throw new Error(`${where}.scores.${key} must be a number from 0 to 100`);
    }
  }
  for (const [key, value] of Object.entries(section.metrics ?? {})) {
    if (!METRICS[key]) throw new Error(`${where}.metrics: unknown metric "${key}" (use ${Object.keys(METRICS).join(', ')})`);
    if (value !== null && (typeof value !== 'number' || value < 0)) {
      throw new Error(`${where}.metrics.${key} must be a positive number`);
    }
  }
}

/** Validate a budget object and return it with defaults filled in. */
export function normalizeBudget(budget = {}) {
  if (!budget || typeof budget !== 'object' || Array.isArray(budget)) throw new Error('Budget must be a JSON object');
  const allowed = new Set(['$schema', 'scores', 'metrics', 'mobile', 'desktop', 'pages']);
  for (const key of Object.keys(budget)) {
    if (!allowed.has(key)) throw new Error(`Unknown budget key "${key}"`);
  }
  checkSection({ scores: budget.scores, metrics: budget.metrics }, 'budget');
  checkSection(budget.mobile, 'budget.mobile');
  checkSection(budget.desktop, 'budget.desktop');
  const pages = budget.pages ?? [];
  if (!Array.isArray(pages)) throw new Error('budget.pages must be an array');
  pages.forEach((p, i) => {
    if (typeof p?.match !== 'string' || !p.match) throw new Error(`budget.pages[${i}].match must be a URL or path pattern`);
    checkSection(p, `budget.pages[${i}]`, ['match', 'formFactor']);
    if (p.formFactor !== undefined && p.formFactor !== 'mobile' && p.formFactor !== 'desktop') {
      throw new Error(`budget.pages[${i}].formFactor must be "mobile" or "desktop"`);
    }
  });
  return {
    scores: { ...(budget.scores ?? {}) },
    metrics: { ...(budget.metrics ?? {}) },
    mobile: budget.mobile ?? {},
    desktop: budget.desktop ?? {},
    pages,
  };
}

export async function loadBudget(file) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (err) {
    throw new Error(`Cannot read budget file ${file}: ${err.code ?? err.message}`);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new Error(`Budget file ${file} is not valid JSON: ${err.message}`);
  }
  return normalizeBudget(json);
}

/**
 * Glob-ish matching: "*" matches anything except "/", "**" matches anything.
 * Patterns starting with "/" match the URL path (plus query); others match
 * the full URL.
 */
export function matchesPattern(pattern, url) {
  const u = new URL(url);
  const subject = pattern.startsWith('/') ? u.pathname + u.search : u.href;
  const re = new RegExp(
    '^' +
      pattern
        .split('**')
        .map((part) => part.split('*').map(escapeRe).join('[^/]*'))
        .join('.*') +
      '$'
  );
  return re.test(subject) || (pattern.startsWith('/') && re.test(u.pathname.replace(/\/$/, '') || '/'));
}

function escapeRe(s) {
  return s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

/** The effective limits for one URL and form factor. */
export function limitsFor(budget, url, formFactor) {
  const scores = { ...budget.scores, ...(budget[formFactor]?.scores ?? {}) };
  const metrics = { ...budget.metrics, ...(budget[formFactor]?.metrics ?? {}) };
  for (const page of budget.pages) {
    if (page.formFactor && page.formFactor !== formFactor) continue;
    if (!matchesPattern(page.match, url)) continue;
    Object.assign(scores, page.scores ?? {});
    Object.assign(metrics, page.metrics ?? {});
  }
  for (const map of [scores, metrics]) {
    for (const k of Object.keys(map)) if (map[k] === null) delete map[k];
  }
  return { scores, metrics };
}

/**
 * Compare an aggregated page result against the budget.
 * @returns {{ kind: 'score'|'metric', key: string, actual: number|null, limit: number }[]}
 */
export function checkBudget(page, budget) {
  if (!budget || page.error) return [];
  const { scores, metrics } = limitsFor(budget, page.url, page.formFactor);
  const failures = [];
  for (const [key, limit] of Object.entries(scores)) {
    const actual = page.scores[key];
    if (actual === undefined) continue; // category not audited
    if (actual === null || actual < limit) failures.push({ kind: 'score', key, actual, limit });
  }
  for (const [key, limit] of Object.entries(metrics)) {
    const actual = page.metrics[key];
    if (actual === null || actual === undefined) continue;
    if (actual > limit) failures.push({ kind: 'metric', key, actual, limit });
  }
  return failures;
}

/**
 * Build a budget from CLI flags: --min-score performance=90 and
 * --max-metric lcp=2500. Values are merged over `base`.
 */
export function budgetFromFlags(minScores = [], maxMetrics = [], base) {
  const budget = base ? structuredClone(base) : { scores: {}, metrics: {}, mobile: {}, desktop: {}, pages: [] };
  const parse = (item, flag) => {
    const m = /^([a-z-]+)\s*[=:]\s*(\d+(?:\.\d+)?)$/i.exec(String(item).trim());
    if (!m) throw new Error(`${flag} must look like name=value, got "${item}"`);
    return [m[1].toLowerCase(), Number(m[2])];
  };
  for (const item of minScores.flatMap((v) => v.split(','))) {
    const [k, v] = parse(item, '--min-score');
    budget.scores[k] = v;
  }
  for (const item of maxMetrics.flatMap((v) => v.split(','))) {
    const [k, v] = parse(item, '--max-metric');
    budget.metrics[k] = v;
  }
  return normalizeBudget(budget);
}

export function describeFailure(f) {
  if (f.kind === 'score') return `${f.key} ${f.actual ?? 'n/a'} < ${f.limit}`;
  const def = METRICS[f.key];
  const fmt = (v) => (def.unit === 'ms' ? `${Math.round(v)} ms` : def.unit === 'bytes' ? `${Math.round(v / 1024)} KiB` : String(v));
  return `${def.label} ${fmt(f.actual)} > ${fmt(f.limit)}`;
}
