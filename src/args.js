import { parseArgs } from 'node:util';

export class UsageError extends Error {}

export const ALL_CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo', 'agentic-browsing'];
const CATEGORY_ALIASES = {
  perf: 'performance',
  a11y: 'accessibility',
  bp: 'best-practices',
  'best-practice': 'best-practices',
  agentic: 'agentic-browsing',
};
export const DEFAULT_CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];
export const FORMATS = ['html', 'csv', 'json'];

const OPTIONS = {
  file: { type: 'string', short: 'f' },
  from: { type: 'string', multiple: true },
  preset: { type: 'string', short: 'p' },
  runs: { type: 'string', short: 'n' },
  categories: { type: 'string', short: 'c' },
  out: { type: 'string', short: 'o' },
  name: { type: 'string' },
  format: { type: 'string', multiple: true },
  'save-reports': { type: 'boolean' },
  'save-runs': { type: 'boolean' },
  budget: { type: 'string', short: 'b' },
  'min-score': { type: 'string', multiple: true },
  'max-metric': { type: 'string', multiple: true },
  throttling: { type: 'string' },
  'chrome-path': { type: 'string' },
  'chrome-flags': { type: 'string' },
  timeout: { type: 'string', short: 't' },
  json: { type: 'boolean' },
  quiet: { type: 'boolean', short: 'q' },
  'no-color': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

function list(values) {
  return (Array.isArray(values) ? values : [values])
    .filter((v) => v !== undefined)
    .flatMap((v) => String(v).split(','))
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
}

export function parseDuration(value, flag) {
  if (value === undefined) return undefined;
  const m = /^(\d+(?:\.\d+)?)\s*(ms|s|m)?$/i.exec(String(value).trim());
  if (!m) throw new UsageError(`${flag} must be a duration like 45s, 90000 or 2m, got "${value}"`);
  const unit = (m[2] ?? 'ms').toLowerCase();
  return Math.round(Number(m[1]) * (unit === 'm' ? 60000 : unit === 's' ? 1000 : 1));
}

function pad(n) {
  return String(n).padStart(2, '0');
}

/** Default report name: lighthouse-2026-12-16-0930 (local time). */
export function defaultName(now = new Date()) {
  return `lighthouse-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export function parseCli(argv, now = new Date()) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (err) {
    throw new UsageError(err.message);
  }
  const v = parsed.values;

  const preset = (v.preset ?? 'mobile').toLowerCase();
  if (!['mobile', 'desktop', 'both'].includes(preset)) {
    throw new UsageError(`--preset must be mobile, desktop or both, got "${v.preset}"`);
  }

  let runs = 3;
  if (v.runs !== undefined) {
    if (!/^\d+$/.test(v.runs) || Number(v.runs) < 1 || Number(v.runs) > 15) {
      throw new UsageError(`--runs must be a whole number from 1 to 15, got "${v.runs}"`);
    }
    runs = Number(v.runs);
  }

  const categories = v.categories ? list(v.categories).map((c) => CATEGORY_ALIASES[c] ?? c) : [...DEFAULT_CATEGORIES];
  for (const c of categories) {
    if (!ALL_CATEGORIES.includes(c)) {
      throw new UsageError(`Unknown category "${c}". Use ${ALL_CATEGORIES.join(', ')} (or perf, a11y, bp)`);
    }
  }

  let formats = v.format ? list(v.format) : [...FORMATS];
  if (formats.includes('none')) formats = [];
  for (const f of formats) {
    if (!FORMATS.includes(f)) throw new UsageError(`--format must be html, csv, json or none, got "${f}"`);
  }

  const throttling = (v.throttling ?? 'simulate').toLowerCase();
  if (!['simulate', 'devtools', 'provided'].includes(throttling)) {
    throw new UsageError(`--throttling must be simulate, devtools or provided, got "${v.throttling}"`);
  }

  const timeout = parseDuration(v.timeout, '--timeout') ?? 45000;
  if (timeout < 5000 || timeout > 300000) throw new UsageError('--timeout must be between 5s and 5m');

  const name = v.name ?? defaultName(now);
  if (!/^[\w.-]+$/.test(name) || name.startsWith('.')) {
    throw new UsageError('--name may only use letters, digits, dot, dash and underscore');
  }

  const options = {
    urls: parsed.positionals,
    file: v.file,
    from: v.from ?? [],
    presets: preset === 'both' ? ['mobile', 'desktop'] : [preset],
    runs,
    categories: [...new Set(categories)],
    outDir: v.out ?? 'lighthouse-reports',
    name,
    formats: [...new Set(formats)],
    saveReports: Boolean(v['save-reports']),
    saveRuns: Boolean(v['save-runs']),
    budgetFile: v.budget,
    minScores: v['min-score'] ?? [],
    maxMetrics: v['max-metric'] ?? [],
    throttling,
    chromePath: v['chrome-path'] ?? process.env.CHROME_PATH,
    chromeFlags: v['chrome-flags'] ? v['chrome-flags'].split(/\s+/).filter(Boolean) : [],
    timeout,
    json: Boolean(v.json),
    quiet: Boolean(v.quiet),
    color: !v['no-color'],
    help: Boolean(v.help),
    version: Boolean(v.version),
  };

  if (options.from.length && (options.urls.length || options.file)) {
    throw new UsageError('--from reads saved results; do not combine it with URLs or --file');
  }
  if (options.from.length && (options.saveReports || options.saveRuns)) {
    throw new UsageError('--save-reports and --save-runs only work when Lighthouse runs');
  }
  if (!options.help && !options.version && !options.from.length && !options.urls.length && !options.file) {
    throw new UsageError('Give at least one URL, a list with --file, or saved results with --from');
  }
  return options;
}

export const HELP = `lighthouse-batch: run Lighthouse on many URLs and get one report

Usage
  lighthouse-batch <url...> [options]
  lighthouse-batch --file urls.txt [options]
  lighthouse-batch --from saved-results/ [options]

What to audit
  -f, --file <path>         URL list: one URL per line, optional label, # comments
  -p, --preset <name>       mobile (default), desktop or both
  -n, --runs <n>            Runs per URL and preset, median is reported (default 3)
  -c, --categories <list>   performance,accessibility,best-practices,seo (default)
                            Short names: perf, a11y, bp. Also: agentic-browsing
      --throttling <mode>   simulate (default), devtools or provided
  -t, --timeout <time>      Max wait for each page load (default 45s)
      --from <path>         Skip Lighthouse and build the report from saved JSON
                            results (files or folders, repeatable)

Reports
  -o, --out <dir>           Output folder (default: lighthouse-reports)
      --name <name>         Base file name (default: lighthouse-YYYY-MM-DD-HHMM)
      --format <list>       html, csv, json (default: all three) or none
      --save-reports        Also save the full Lighthouse HTML report of each median run
      --save-runs           Also save every raw Lighthouse JSON result (use with --from later)
      --json                Print the JSON report to stdout instead of the table

Budgets (exit code 1 when a page is over budget)
  -b, --budget <file>       Budget JSON (see budget.example.json)
      --min-score <k=v>     Minimum score, e.g. performance=90 (repeatable, comma separated)
      --max-metric <k=v>    Maximum metric, e.g. lcp=2500,cls=0.1,tbt=200
                            Metrics: fcp lcp tbt cls si tti ttfb (ms) and bytes

Chrome
      --chrome-path <path>  Chrome or Chromium binary (or set CHROME_PATH)
      --chrome-flags=<str>  Extra flags, e.g. --chrome-flags="--proxy-server=localhost:8080"

Other
  -q, --quiet               Only print the final table
      --no-color            Plain output without colours (NO_COLOR is honoured too)
  -h, --help                Show this help
  -v, --version             Show the version

Exit codes: 0 all good, 1 over budget, 2 a page could not be audited or usage error.
`;
