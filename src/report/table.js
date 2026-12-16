import { scoreBand, metricBand, formatMetric } from './bands.js';

const ANSI = { good: '\x1b[32m', average: '\x1b[33m', poor: '\x1b[31m', na: '\x1b[90m', reset: '\x1b[0m', bold: '\x1b[1m' };

const SCORE_COLS = [
  ['performance', 'PERF'],
  ['accessibility', 'A11Y'],
  ['best-practices', 'BP'],
  ['seo', 'SEO'],
];
const METRIC_COLS = ['lcp', 'tbt', 'cls', 'fcp'];

/** Strip ANSI codes to measure visible width. */
const visible = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

function shortUrl(url, max = 48) {
  let s = url.replace(/^https?:\/\//, '').replace(/\/$/, '') || url;
  if (s.length > max) s = `${s.slice(0, max - 3)}...`;
  return s;
}

/**
 * Plain text summary table, one row per URL and form factor.
 * @param {object} report  from buildReport
 * @param {{ color?: boolean }} [opts]
 */
export function renderTable(report, { color = false } = {}) {
  const paint = (band, text) => (color ? `${ANSI[band]}${text}${ANSI.reset}` : text);
  const head = ['URL', 'DEVICE', ...SCORE_COLS.map((c) => c[1]), 'LCP', 'TBT', 'CLS', 'FCP', 'RUNS'];
  if (report.hasBudget) head.push('BUDGET');

  const rows = report.pages.map((p) => {
    const row = [shortUrl(p.url), p.formFactor];
    if (p.error) {
      row.push(paint('poor', `ERROR ${p.error}`));
      return row;
    }
    for (const [id] of SCORE_COLS) {
      const s = p.scores[id];
      row.push(s === undefined ? '-' : paint(scoreBand(s), s === null ? '?' : String(s)));
    }
    for (const key of METRIC_COLS) row.push(paint(metricBand(key, p.metrics[key]), formatMetric(key, p.metrics[key])));
    row.push(p.okRuns === p.runs ? String(p.runs) : `${p.okRuns}/${p.runs}`);
    if (report.hasBudget) row.push(p.budget.passed ? paint('good', 'pass') : paint('poor', `FAIL (${p.budget.failures.length})`));
    return row;
  });

  // An error row spans the remaining columns, so leave it out of width math.
  const widths = head.map((h, i) =>
    Math.max(h.length, ...rows.filter((r) => r.length === head.length || i < 2).map((r) => visible(r[i] ?? '').length))
  );
  const numeric = new Set(head.map((h, i) => (i >= 2 && h !== 'BUDGET' ? i : -1)));
  const line = (cells) =>
    cells
      .map((c, i) => {
        if (cells.length < head.length && i === cells.length - 1) return c;
        const pad = widths[i] - visible(c).length;
        return numeric.has(i) ? ' '.repeat(Math.max(0, pad)) + c : c + ' '.repeat(Math.max(0, pad));
      })
      .join('  ')
      .trimEnd();

  const out = [color ? `${ANSI.bold}${line(head)}${ANSI.reset}` : line(head), ...rows.map(line)];

  const failures = report.pages.filter((p) => p.budget.checked && !p.budget.passed);
  if (failures.length) {
    out.push('', 'Budget failures:');
    for (const p of failures) {
      out.push(`  ${shortUrl(p.url, 80)} (${p.formFactor}): ${p.budget.failures.map((f) => f.text).join(', ')}`);
    }
  }

  const avg = Object.entries(report.averages);
  if (report.pages.length > 1 && avg.length) {
    out.push('');
    for (const [form, scores] of avg) {
      const parts = SCORE_COLS.filter(([id]) => scores[id] !== undefined).map(
        ([id, label]) => `${label} ${paint(scoreBand(scores[id]), String(scores[id]))}`
      );
      out.push(`Average ${form}: ${parts.join('  ')}`);
    }
  }
  return out.join('\n');
}
