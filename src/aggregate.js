import { METRICS } from './extract.js';

/** Median of the numbers in a list, ignoring null/undefined. Null when empty. */
export function median(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

/**
 * Pick the most representative run, the way Lighthouse's own
 * computeMedianRun does: the run whose FCP and TTI are closest to the
 * medians of all runs (normalised distance). Falls back to LCP when TTI is
 * missing. Returns an index into `runs`.
 */
export function medianRunIndex(runs) {
  if (runs.length === 0) return -1;
  if (runs.length <= 2) return 0;
  const second = runs.every((r) => typeof r.metrics.tti === 'number') ? 'tti' : 'lcp';
  const mFcp = median(runs.map((r) => r.metrics.fcp));
  const m2 = median(runs.map((r) => r.metrics[second]));
  if (mFcp === null || m2 === null) return 0;
  let best = 0;
  let bestDistance = Infinity;
  runs.forEach((r, i) => {
    const a = mFcp ? ((r.metrics.fcp ?? mFcp) - mFcp) / mFcp : 0;
    const b = m2 ? ((r.metrics[second] ?? m2) - m2) / m2 : 0;
    const d = a * a + b * b;
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return best;
}

/**
 * Combine several runs of the same URL and form factor.
 *
 * Scores and metrics are the median of every successful run, so one noisy
 * run does not decide the result. Issues and warnings come from the median
 * run. Failed runs are counted and their errors kept.
 *
 * @param {ReturnType<import('./extract.js').summarizeLhr>[]} runs
 */
export function aggregateRuns(runs) {
  const ok = runs.filter((r) => !r.error);
  const errors = runs.filter((r) => r.error).map((r) => r.error);
  const first = runs[0] ?? {};
  const base = {
    url: first.requestedUrl ?? '',
    finalUrl: first.finalUrl ?? '',
    formFactor: first.formFactor ?? 'mobile',
    lighthouseVersion: first.lighthouseVersion ?? '',
    runs: runs.length,
    okRuns: ok.length,
    errors,
  };
  if (ok.length === 0) {
    return { ...base, error: errors[0] ?? 'No runs', scores: {}, metrics: {}, spread: {}, requests: null, issues: [], warnings: [], medianRun: -1 };
  }

  const categoryIds = [...new Set(ok.flatMap((r) => Object.keys(r.scores)))];
  const scores = {};
  const spread = {};
  for (const id of categoryIds) {
    const values = ok.map((r) => r.scores[id]).filter((v) => v !== null && v !== undefined);
    scores[id] = values.length ? Math.round(median(values)) : null;
    if (values.length) spread[id] = { min: Math.min(...values), max: Math.max(...values) };
  }

  const metrics = {};
  for (const key of Object.keys(METRICS)) {
    const m = median(ok.map((r) => r.metrics[key]));
    metrics[key] = m === null ? null : METRICS[key].unit === 'unitless' ? Math.round(m * 1000) / 1000 : Math.round(m);
  }

  const idx = medianRunIndex(ok);
  const rep = ok[idx];
  return {
    ...base,
    finalUrl: rep.finalUrl,
    error: null,
    scores,
    metrics,
    spread,
    requests: median(ok.map((r) => r.requests)),
    issues: rep.issues,
    warnings: [...new Set(ok.flatMap((r) => r.warnings))],
    medianRun: runs.indexOf(rep),
    fetchTime: rep.fetchTime,
  };
}

/** Average of every page's median scores, per form factor. */
export function overallAverages(pages) {
  const byForm = {};
  for (const p of pages) {
    if (p.error) continue;
    const bucket = (byForm[p.formFactor] ??= {});
    for (const [id, s] of Object.entries(p.scores)) {
      if (s === null) continue;
      (bucket[id] ??= []).push(s);
    }
  }
  const out = {};
  for (const [form, cats] of Object.entries(byForm)) {
    out[form] = {};
    for (const [id, list] of Object.entries(cats)) {
      out[form][id] = Math.round(list.reduce((a, b) => a + b, 0) / list.length);
    }
  }
  return out;
}
