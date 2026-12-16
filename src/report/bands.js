/**
 * Colour bands, matching the ones Lighthouse and PageSpeed Insights use.
 *
 * Scores: 90-100 good (green), 50-89 needs improvement (orange), 0-49 poor (red).
 * Metrics use the Core Web Vitals / Lighthouse mobile thresholds.
 */

export const COLORS = {
  good: '#0c8a4a',
  average: '#b45309',
  poor: '#c5221f',
  na: '#6b7280',
};

export function scoreBand(score) {
  if (score === null || score === undefined || Number.isNaN(score)) return 'na';
  if (score >= 90) return 'good';
  if (score >= 50) return 'average';
  return 'poor';
}

/** [good up to, poor above] */
export const METRIC_THRESHOLDS = {
  fcp: [1800, 3000],
  lcp: [2500, 4000],
  tbt: [200, 600],
  cls: [0.1, 0.25],
  si: [3400, 5800],
  tti: [3800, 7300],
  ttfb: [800, 1800],
  bytes: [1600 * 1024, 4000 * 1024],
};

export function metricBand(key, value) {
  const t = METRIC_THRESHOLDS[key];
  if (!t || value === null || value === undefined) return 'na';
  if (value <= t[0]) return 'good';
  if (value <= t[1]) return 'average';
  return 'poor';
}

export function formatMetric(key, value) {
  if (value === null || value === undefined) return '-';
  if (key === 'cls') return String(Math.round(value * 1000) / 1000);
  if (key === 'bytes') {
    const kib = value / 1024;
    return kib >= 1024 ? `${(kib / 1024).toFixed(1)} MiB` : `${Math.round(kib)} KiB`;
  }
  return value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${Math.round(value)} ms`;
}
