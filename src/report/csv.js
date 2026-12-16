import { METRICS } from '../extract.js';

const SCORES = ['performance', 'accessibility', 'best-practices', 'seo'];

export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // Stop spreadsheet apps from running cell text as a formula.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per URL and form factor. Opens cleanly in Excel and Google Sheets. */
export function renderCsv(report) {
  const metricKeys = Object.keys(METRICS);
  const extraCats = [
    ...new Set(report.pages.flatMap((p) => Object.keys(p.scores)).filter((id) => !SCORES.includes(id))),
  ];
  const head = [
    'url',
    'final_url',
    'form_factor',
    ...SCORES.map((s) => s.replace('-', '_')),
    ...extraCats.map((s) => s.replace(/-/g, '_')),
    ...metricKeys.map((k) => `${k}${METRICS[k].unit === 'ms' ? '_ms' : METRICS[k].unit === 'bytes' ? '_bytes' : ''}`),
    'requests',
    'runs',
    'ok_runs',
    'budget',
    'budget_failures',
    'error',
  ];
  const rows = report.pages.map((p) => [
    p.url,
    p.finalUrl,
    p.formFactor,
    ...SCORES.map((s) => p.scores[s]),
    ...extraCats.map((s) => p.scores[s]),
    ...metricKeys.map((k) => p.metrics[k]),
    p.requests,
    p.runs,
    p.okRuns,
    !p.budget.checked ? '' : p.budget.passed ? 'pass' : 'fail',
    p.budget.failures.map((f) => f.text).join('; '),
    p.error ?? '',
  ]);
  return `${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
