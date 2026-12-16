import { METRICS } from '../extract.js';
import { scoreBand, metricBand, formatMetric } from './bands.js';

const CATS = [
  ['performance', 'Performance'],
  ['accessibility', 'Accessibility'],
  ['best-practices', 'Best Practices'],
  ['seo', 'SEO'],
];
const SUMMARY_METRICS = ['lcp', 'tbt', 'cls', 'fcp'];
const BAND_TEXT = { good: 'good', average: 'needs improvement', poor: 'poor', na: 'not measured' };

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Only http(s) links are written as links; anything else is shown as text. */
function safeHref(url) {
  return /^https?:\/\//i.test(String(url)) ? escapeHtml(url) : null;
}

function gauge(score, label, size = 72) {
  const band = scoreBand(score);
  const r = 28;
  const c = 2 * Math.PI * r;
  const filled = score === null || score === undefined ? 0 : (score / 100) * c;
  return `<figure class="gauge gauge--${band}">
      <svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="32" cy="32" r="${r}" class="gauge__track"/>
        <circle cx="32" cy="32" r="${r}" class="gauge__arc" stroke-dasharray="${filled.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 32 32)"/>
        <text x="32" y="37" text-anchor="middle">${score ?? '?'}</text>
      </svg>
      <figcaption>${escapeHtml(label)}<span class="sr-only">: ${score ?? 'not measured'} (${BAND_TEXT[band]})</span></figcaption>
    </figure>`;
}

function badge(score, label) {
  if (score === undefined) return '<td class="num">-</td>';
  const band = scoreBand(score);
  return `<td class="num"><span class="badge badge--${band}" title="${escapeHtml(label)}: ${BAND_TEXT[band]}">${score ?? '?'}</span></td>`;
}

function metricCell(key, value) {
  const band = metricBand(key, value);
  return `<td class="num"><span class="metric metric--${band}" title="${METRICS[key].title}: ${BAND_TEXT[band]}">${escapeHtml(formatMetric(key, value))}</span></td>`;
}

function pageId(p, i) {
  return `page-${i + 1}`;
}

function urlCell(p, i) {
  const href = safeHref(p.url);
  const text = escapeHtml(p.url.replace(/^https?:\/\//, ''));
  return `<th scope="row" class="url"><a href="#${pageId(p, i)}">${text}</a>${href ? ` <a class="ext" href="${href}" rel="noopener noreferrer" aria-label="Open ${text}">&#8599;</a>` : ''}</th>`;
}

function summaryRow(p, i, hasBudget) {
  const head = `<tr>${urlCell(p, i)}<td>${escapeHtml(p.formFactor)}</td>`;
  if (p.error) {
    return `${head}<td colspan="${CATS.length + SUMMARY_METRICS.length + 1 + (hasBudget ? 1 : 0)}" class="error">${escapeHtml(p.error)}</td></tr>`;
  }
  let row = head;
  for (const [id, label] of CATS) row += badge(p.scores[id], label);
  for (const key of SUMMARY_METRICS) row += metricCell(key, p.metrics[key]);
  row += `<td class="num">${p.okRuns === p.runs ? p.runs : `${p.okRuns}/${p.runs}`}</td>`;
  if (hasBudget) {
    row += p.budget.passed
      ? '<td><span class="status status--good">Pass</span></td>'
      : `<td><span class="status status--poor">Fail (${p.budget.failures.length})</span></td>`;
  }
  return `${row}</tr>`;
}

function pageDetails(p, i) {
  const title = `${escapeHtml(p.url)} <span class="tag">${escapeHtml(p.formFactor)}</span>`;
  let body = '';
  if (p.error) {
    body += `<p class="error">Lighthouse could not audit this page: ${escapeHtml(p.error)}</p>`;
  } else {
    body += `<div class="gauges">${CATS.filter(([id]) => p.scores[id] !== undefined)
      .map(([id, label]) => gauge(p.scores[id], label, 64))
      .join('')}</div>`;
    const spread = CATS.filter(([id]) => p.spread?.[id] && p.spread[id].min !== p.spread[id].max).map(
      ([id, label]) => `${label} ${p.spread[id].min}-${p.spread[id].max}`
    );
    if (spread.length) body += `<p class="muted">Range over ${p.okRuns} runs: ${escapeHtml(spread.join(', '))}</p>`;

    body += '<table class="metrics"><caption>Median metrics</caption><tbody>';
    for (const [key, def] of Object.entries(METRICS)) {
      if (p.metrics[key] === null || p.metrics[key] === undefined) continue;
      body += `<tr><th scope="row">${def.title}${def.label !== def.title ? ` <span class="muted">(${def.label})</span>` : ""}</th>${metricCell(key, p.metrics[key])}</tr>`;
    }
    if (p.requests !== null && p.requests !== undefined) body += `<tr><th scope="row">Requests</th><td class="num">${p.requests}</td></tr>`;
    body += '</tbody></table>';

    if (p.budget.checked && !p.budget.passed) {
      body += `<h4>Budget failures</h4><ul class="fails">${p.budget.failures.map((f) => `<li>${escapeHtml(f.text)}</li>`).join('')}</ul>`;
    }
    if (p.issues?.length) {
      const top = p.issues.slice(0, 10);
      body += `<h4>Top issues (median run)</h4><ul class="issues">${top
        .map(
          (x) =>
            `<li><span class="badge badge--${scoreBand(x.score)}" aria-label="score ${x.score}">${x.score}</span> ${escapeHtml(x.title)}${x.displayValue ? ` <span class="muted">${escapeHtml(x.displayValue)}</span>` : ''}</li>`
        )
        .join('')}</ul>`;
      if (p.issues.length > top.length) body += `<p class="muted">and ${p.issues.length - top.length} more in the full Lighthouse report.</p>`;
    }
  }
  if (p.errors?.length && !p.error) {
    body += `<p class="muted">${p.errors.length} of ${p.runs} runs failed: ${escapeHtml([...new Set(p.errors)].join('; '))}</p>`;
  }
  if (p.warnings?.length) {
    body += `<h4>Lighthouse warnings</h4><ul>${p.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`;
  }
  if (p.reportFile) {
    body += `<p><a href="${escapeHtml(encodeURI(p.reportFile))}">Full Lighthouse report for the median run</a></p>`;
  }
  return `<section class="page" id="${pageId(p, i)}" aria-labelledby="${pageId(p, i)}-title">
    <h3 id="${pageId(p, i)}-title">${title}</h3>
    ${body}
  </section>`;
}

const CSS = `
:root { color-scheme: light dark; --bg: #ffffff; --fg: #1f2937; --muted: #5b6472; --line: #e5e7eb; --card: #f8fafc;
  --good: #0c8a4a; --average: #b45309; --poor: #c5221f; --na: #6b7280; --good-bg: #e6f4ea; --average-bg: #fef3e2; --poor-bg: #fde8e7; --na-bg: #f1f3f4; --link: #1d4ed8; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #111418; --fg: #e5e7eb; --muted: #9ca3af; --line: #2b313a; --card: #181c22;
    --good: #34d07f; --average: #fbbf24; --poor: #ff6b5e; --na: #9ca3af; --good-bg: #0f2e1d; --average-bg: #33260b; --poor-bg: #3a1513; --na-bg: #24282e; --link: #8ab4ff; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
a { color: var(--link); }
.wrap { max-width: 1200px; margin: 0 auto; padding: 24px 16px 48px; }
h1 { font-size: 1.6rem; margin: 0 0 4px; }
h2 { font-size: 1.2rem; margin: 32px 0 12px; }
h3 { font-size: 1.05rem; margin: 0 0 12px; word-break: break-all; }
h4 { font-size: .95rem; margin: 16px 0 6px; }
.muted { color: var(--muted); }
.meta { color: var(--muted); margin: 0; }
.cards { display: flex; flex-wrap: wrap; gap: 16px; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 16px; }
.card h2 { margin: 0 0 8px; font-size: 1rem; text-transform: capitalize; }
.gauges { display: flex; flex-wrap: wrap; gap: 12px; }
.gauge { margin: 0; text-align: center; font-size: .8rem; }
.gauge svg { display: block; margin: 0 auto 4px; }
.gauge text { font: 700 18px system-ui, sans-serif; fill: currentColor; }
.gauge__track { fill: none; stroke: var(--line); stroke-width: 6; }
.gauge__arc { fill: none; stroke-width: 6; stroke-linecap: round; }
.gauge--good { color: var(--good); } .gauge--good .gauge__arc { stroke: var(--good); }
.gauge--average { color: var(--average); } .gauge--average .gauge__arc { stroke: var(--average); }
.gauge--poor { color: var(--poor); } .gauge--poor .gauge__arc { stroke: var(--poor); }
.gauge--na { color: var(--na); } .gauge--na .gauge__arc { stroke: var(--na); }
.gauge figcaption { color: var(--fg); }
.table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; }
table { border-collapse: collapse; width: 100%; }
th, td { padding: 8px 10px; border-bottom: 1px solid var(--line); text-align: left; white-space: nowrap; }
thead th { font-size: .8rem; text-transform: uppercase; letter-spacing: .03em; color: var(--muted); background: var(--card); position: sticky; top: 0; }
tbody tr:last-child th, tbody tr:last-child td { border-bottom: 0; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
th.url { font-weight: 500; max-width: 360px; overflow: hidden; text-overflow: ellipsis; }
.ext { text-decoration: none; }
.badge, .status { display: inline-block; min-width: 2.4em; padding: 2px 6px; border-radius: 999px; text-align: center; font-weight: 700; font-size: .85rem; }
.badge--good, .status--good { color: var(--good); background: var(--good-bg); }
.badge--average { color: var(--average); background: var(--average-bg); }
.badge--poor, .status--poor { color: var(--poor); background: var(--poor-bg); }
.badge--na { color: var(--na); background: var(--na-bg); }
.metric--good { color: var(--good); } .metric--average { color: var(--average); } .metric--poor { color: var(--poor); font-weight: 600; } .metric--na { color: var(--na); }
.error { color: var(--poor); white-space: normal; }
.page { border: 1px solid var(--line); border-radius: 12px; padding: 16px; margin: 16px 0; background: var(--card); }
.tag { font-size: .75rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--line); color: var(--muted); vertical-align: middle; }
.metrics { width: auto; margin-top: 12px; }
.metrics caption { text-align: left; font-weight: 600; padding-bottom: 4px; }
.metrics th { font-weight: 400; }
ul.issues, ul.fails { padding-left: 0; list-style: none; }
ul.issues li, ul.fails li { margin: 4px 0; white-space: normal; }
ul.fails li::before { content: "\\2716  "; color: var(--poor); }
.legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: .85rem; margin-top: 12px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
footer { margin-top: 40px; color: var(--muted); font-size: .85rem; }
@media print { .page { break-inside: avoid; } thead th { position: static; } }
`;

/**
 * Self-contained HTML report: no scripts, no external files, works offline
 * and as an email attachment.
 */
export function renderHtml(report) {
  const date = report.startedAt ? new Date(report.startedAt) : new Date();
  const when = date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const s = report.settings ?? {};
  const settings = [
    s.runs ? `${s.runs} run${s.runs === 1 ? '' : 's'} per page (median)` : null,
    s.throttling ? `${s.throttling} throttling` : null,
    report.lighthouseVersion ? `Lighthouse ${report.lighthouseVersion}` : null,
    report.durationMs ? `took ${Math.round(report.durationMs / 1000)} s` : null,
  ].filter(Boolean);

  const averages = Object.entries(report.averages)
    .map(
      ([form, scores]) => `<section class="card" aria-label="Average ${escapeHtml(form)} scores">
      <h2>Average ${escapeHtml(form)}</h2>
      <div class="gauges">${CATS.filter(([id]) => scores[id] !== undefined).map(([id, label]) => gauge(scores[id], label)).join('')}</div>
    </section>`
    )
    .join('');

  const t = report.totals;
  const status = [
    `${t.pages} result${t.pages === 1 ? '' : 's'}`,
    t.failed ? `${t.failed} could not be audited` : null,
    report.hasBudget ? (t.budgetFailed ? `${t.budgetFailed} over budget` : 'all within budget') : null,
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Lighthouse batch report - ${escapeHtml(when)}</title>
<style>${CSS}</style>
</head>
<body>
<main class="wrap">
  <header>
    <h1>Lighthouse batch report</h1>
    <p class="meta">${escapeHtml(when)}${settings.length ? ` &middot; ${escapeHtml(settings.join(' · '))}` : ''}</p>
    <p class="meta">${escapeHtml(status.join(' · '))}</p>
  </header>

  ${averages ? `<div class="cards">${averages}</div>` : ''}

  <h2 id="summary">Summary</h2>
  <div class="table-wrap" role="region" aria-labelledby="summary" tabindex="0">
    <table>
      <thead><tr>
        <th scope="col">URL</th><th scope="col">Device</th>
        ${CATS.map(([, label]) => `<th scope="col" class="num">${label}</th>`).join('')}
        ${SUMMARY_METRICS.map((k) => `<th scope="col" class="num"><abbr title="${METRICS[k].title}">${METRICS[k].label}</abbr></th>`).join('')}
        <th scope="col" class="num">Runs</th>${report.hasBudget ? '<th scope="col">Budget</th>' : ''}
      </tr></thead>
      <tbody>
        ${report.pages.map((p, i) => summaryRow(p, i, report.hasBudget)).join('\n        ')}
      </tbody>
    </table>
  </div>
  <p class="legend" aria-label="Colour legend">
    <span><span class="badge badge--good">90-100</span> good</span>
    <span><span class="badge badge--average">50-89</span> needs improvement</span>
    <span><span class="badge badge--poor">0-49</span> poor</span>
    <span class="muted">Metric colours use the Core Web Vitals thresholds.</span>
  </p>

  <h2>Pages</h2>
  ${report.pages.map(pageDetails).join('\n  ')}

  <footer>
    <p>Created with <a href="https://github.com/asimcreative/lighthouse-batch-report">lighthouse-batch-report</a>${report.tool?.version ? ` ${escapeHtml(report.tool.version)}` : ''}. Scores and metrics are medians of every successful run.</p>
  </footer>
</main>
</body>
</html>
`;
}
