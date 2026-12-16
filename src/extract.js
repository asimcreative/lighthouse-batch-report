/**
 * Pull the numbers that matter out of a Lighthouse result (LHR) object.
 * Works with the JSON Lighthouse writes (`--output json`) and with the
 * `lhr` property returned by the Node API.
 */

export const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];

/**
 * Metrics we report. `audit` is the Lighthouse audit id, `unit` how the
 * value is stored (ms, unitless or bytes).
 */
export const METRICS = {
  fcp: { audit: 'first-contentful-paint', label: 'FCP', title: 'First Contentful Paint', unit: 'ms' },
  lcp: { audit: 'largest-contentful-paint', label: 'LCP', title: 'Largest Contentful Paint', unit: 'ms' },
  tbt: { audit: 'total-blocking-time', label: 'TBT', title: 'Total Blocking Time', unit: 'ms' },
  cls: { audit: 'cumulative-layout-shift', label: 'CLS', title: 'Cumulative Layout Shift', unit: 'unitless' },
  si: { audit: 'speed-index', label: 'SI', title: 'Speed Index', unit: 'ms' },
  tti: { audit: 'interactive', label: 'TTI', title: 'Time to Interactive', unit: 'ms' },
  ttfb: { audit: 'server-response-time', label: 'TTFB', title: 'Server response time', unit: 'ms' },
  bytes: { audit: 'total-byte-weight', label: 'Weight', title: 'Total page weight', unit: 'bytes' },
};

const ISSUE_MODES = new Set(['binary', 'numeric', 'metricSavings']);
const METRIC_AUDITS = new Set(Object.values(METRICS).map((m) => m.audit));

/** Lighthouse scores are 0..1 (or null); reports use 0..100. */
export function toScore(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) : null;
}

function numeric(audit) {
  const v = audit?.numericValue;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * @param {object} lhr  Lighthouse result
 * @returns {{
 *   requestedUrl: string, finalUrl: string, formFactor: string, fetchTime: string,
 *   lighthouseVersion: string, error: string|null, warnings: string[],
 *   scores: Record<string, number|null>, metrics: Record<string, number|null>,
 *   requests: number|null, issues: {id:string,title:string,score:number,displayValue?:string}[]
 * }}
 */
export function summarizeLhr(lhr) {
  if (!lhr || typeof lhr !== 'object' || !lhr.audits && !lhr.runtimeError) {
    throw new Error('Not a Lighthouse result: missing "audits"');
  }
  const audits = lhr.audits ?? {};
  const scores = {};
  for (const [id, cat] of Object.entries(lhr.categories ?? {})) scores[id] = toScore(cat.score);

  const metrics = {};
  for (const [key, def] of Object.entries(METRICS)) metrics[key] = numeric(audits[def.audit]);

  const diag = audits.diagnostics?.details?.items?.[0];
  const requests = typeof diag?.numRequests === 'number' ? diag.numRequests : null;

  const issues = Object.values(audits)
    .filter(
      (a) =>
        a &&
        ISSUE_MODES.has(a.scoreDisplayMode) &&
        typeof a.score === 'number' &&
        a.score < 0.9 &&
        !METRIC_AUDITS.has(a.id)
    )
    .sort((a, b) => a.score - b.score || a.id.localeCompare(b.id))
    .map((a) => ({
      id: a.id,
      title: stripMarkdown(a.title),
      score: toScore(a.score),
      ...(a.displayValue ? { displayValue: a.displayValue } : {}),
    }));

  const runtime = lhr.runtimeError;
  const error = runtime && runtime.code !== 'NO_ERROR' ? `${runtime.code}: ${firstSentence(runtime.message)}` : null;

  return {
    requestedUrl: lhr.requestedUrl ?? lhr.finalDisplayedUrl ?? '',
    finalUrl: lhr.finalDisplayedUrl ?? lhr.finalUrl ?? lhr.requestedUrl ?? '',
    formFactor: lhr.configSettings?.formFactor ?? 'mobile',
    fetchTime: lhr.fetchTime ?? '',
    lighthouseVersion: lhr.lighthouseVersion ?? '',
    error,
    warnings: (lhr.runWarnings ?? []).map(String),
    scores,
    metrics,
    requests,
    issues,
  };
}

/** Lighthouse titles contain markdown code spans like `[alt]`. */
export function stripMarkdown(text) {
  return String(text ?? '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .trim();
}

function firstSentence(text) {
  const s = String(text ?? '').trim();
  const code = /\(([A-Z_]+)\)\s*$/.exec(s);
  const body = code ? s.slice(0, code.index).trim() : s;
  const end = body.search(/\.\s/);
  return end > 0 ? body.slice(0, end + 1) : body;
}
