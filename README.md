# lighthouse-batch-report

**Run Google Lighthouse on a whole list of URLs from the command line, on mobile and desktop, take the median of several runs, and get one summary table plus CSV, JSON and HTML reports with colour-coded scores. Add a performance budget and the exit code tells your CI or cron job when a page gets too slow.**

[![CI](https://github.com/asimcreative/lighthouse-batch-report/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/lighthouse-batch-report/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node.js 22.19+](https://img.shields.io/badge/node-%3E%3D22.19-339933?logo=node.js&logoColor=white)
![Lighthouse 13](https://img.shields.io/badge/Lighthouse-13-F44B21?logo=lighthouse&logoColor=white)

```text
$ lighthouse-batch --file urls.txt --preset both --runs 3 --budget budget.json
Auditing 3 URLs on mobile and desktop, 3 runs each (18 Lighthouse runs)
[ 1/18] https://example.com/ mobile run 1/3: performance 71 (average) in 14.2s
...
Saved lighthouse-reports/lighthouse-2026-12-16-0930.html
Saved lighthouse-reports/lighthouse-2026-12-16-0930.csv
Saved lighthouse-reports/lighthouse-2026-12-16-0930.json

URL                DEVICE   PERF  A11Y   BP  SEO    LCP     TBT   CLS     FCP  RUNS  BUDGET
example.com        mobile     68    88   96   92  4.5 s  450 ms  0.12   2.2 s     3  FAIL (2)
example.com        desktop    96    88  100   92  1.0 s   30 ms  0.02  550 ms     3  pass
example.com/blog   mobile     42   100   78  100  7.9 s   1.3 s  0.31   3.6 s   2/3  FAIL (3)
example.com/blog   desktop    81   100   78  100  2.1 s  160 ms  0.29   0.9 s     3  FAIL (1)

Budget failures:
  example.com (mobile): accessibility 88 < 95, CLS 0.12 > 0.1
  ...

Average mobile: PERF 55  A11Y 94  BP 87  SEO 96
Average desktop: PERF 89  A11Y 94  BP 89  SEO 96
```

## Why

PageSpeed Insights checks one URL at a time, and a single Lighthouse run is
noisy: the same page can score 64 on one run and 71 on the next. When you look
after many sites, or many pages of one site, you want every page audited the
same way, the median of a few runs, one report you can send to a client, and a
clear pass or fail when something gets slower. That is what this tool does.

## Features

- **Many URLs** from the command line or a list file (`#` comments, labels, CSV).
- **Mobile, desktop or both**, using Lighthouse's own mobile and desktop
  configurations (the same emulation and throttling as PageSpeed Insights lab data).
- **Median of N runs** (`--runs 3` by default). Scores and metrics are the
  median of every successful run; issues come from the median run, picked the
  way Lighthouse itself does (closest to the median FCP and TTI). The score
  range across runs is shown, so you can see how noisy a page is.
- **Core Web Vitals and more**: LCP, TBT, CLS, FCP, Speed Index, TTI, server
  response time (TTFB), page weight and request count.
- **Summary table** in the terminal with Lighthouse colours (green 90-100,
  orange 50-89, red 0-49), per-form-factor averages, and budget failures.
- **Reports**: a self-contained **HTML** report (score gauges, colour bands,
  top failing audits per page, light and dark mode, prints nicely), **CSV** for
  Excel or Google Sheets, and **JSON** for dashboards.
- **Performance budgets** with minimum scores and maximum metrics, different
  limits for mobile and desktop, and per-page overrides with URL patterns.
  Exit code `1` when a page is over budget, so CI jobs fail.
- **Failed runs do not sink the batch**: a crashed or timed out run is
  counted and left out of the median, and the next run starts a fresh Chrome.
- **Full Lighthouse reports** for each median run with `--save-reports`, and
  raw run JSON with `--save-runs`.
- **Rebuild reports from saved results** with `--from`: JSON from this tool,
  the `lighthouse` CLI, Lighthouse CI or the PageSpeed Insights API.
- Usable as a **Node.js library**.

---

## Contents

- [Install](#install)
- [Usage](#usage)
- [URL list file](#url-list-file)
- [Budgets](#budgets)
- [Reports](#reports)
- [Options](#options)
- [Running it in CI or cron](#running-it-in-ci-or-cron)
- [Using it as a library](#using-it-as-a-library)
- [FAQ](#faq)
- [Development](#development)
- [License](#license)

---

## Install

Needs Node.js 22.19 or newer (the Lighthouse 13 requirement) and Google Chrome
or Chromium.

```bash
git clone https://github.com/asimcreative/lighthouse-batch-report.git
cd lighthouse-batch-report
npm install
npm link        # optional: makes "lighthouse-batch" available everywhere
```

Chrome is found automatically. On a server without Chrome, install Chromium
and point to it with `--chrome-path /usr/bin/chromium` or the `CHROME_PATH`
environment variable.

## Usage

```bash
# One page, mobile, median of 3 runs
lighthouse-batch https://example.com

# Several pages on mobile and desktop
lighthouse-batch https://example.com https://example.com/pricing --preset both

# Every URL in a file, 5 runs each, with a budget
lighthouse-batch --file urls.txt --runs 5 --budget budget.json

# Only performance and SEO, quick single run
lighthouse-batch --file urls.txt -c perf,seo -n 1

# Inline budget: fail when mobile performance < 80 or LCP > 2.5 s
lighthouse-batch https://example.com --min-score performance=80 --max-metric lcp=2500

# Save the full Lighthouse report of every median run, next to the summary
lighthouse-batch --file urls.txt --save-reports -o reports --name weekly

# Rebuild the report from raw results saved earlier
lighthouse-batch --file urls.txt --save-runs --name monday
lighthouse-batch --from lighthouse-reports/monday-runs --budget budget.json
```

Runs happen one at a time on purpose. Lighthouse measures CPU and network
timing, and parallel runs on one machine make every score worse and noisier.

## URL list file

```text
# urls.txt
https://example.com                  home
https://example.com/pricing          pricing
https://example.com/blog/            blog
example.org
```

One URL per line, an optional label after it, `#` for comments. `https://`
is added when the scheme is missing (`http://` for `localhost`). Every bad
line is reported before Lighthouse starts. See [`urls.example.txt`](urls.example.txt).

## Budgets

```json
{
  "scores": { "performance": 90, "accessibility": 95, "best-practices": 90, "seo": 95 },
  "metrics": { "lcp": 2500, "cls": 0.1, "tbt": 200 },
  "mobile": {
    "scores": { "performance": 75 },
    "metrics": { "lcp": 4000, "tbt": 600 }
  },
  "desktop": {
    "scores": { "performance": 95 }
  },
  "pages": [
    { "match": "/blog/**", "scores": { "performance": 70 } },
    { "match": "https://shop.example.com/**", "metrics": { "lcp": 3000 } }
  ]
}
```

- `scores` are minimums from 0 to 100: `performance`, `accessibility`,
  `best-practices`, `seo`, `agentic-browsing`.
- `metrics` are maximums: `fcp`, `lcp`, `tbt`, `si`, `tti`, `ttfb` in
  milliseconds, `cls` unitless, `bytes` for total page weight.
- Limits are layered: base, then `mobile` or `desktop`, then every matching
  `pages` entry in order. Set a limit to `null` to remove it for those pages.
- `pages[].match`: a pattern starting with `/` matches the path (and query),
  anything else matches the full URL. `*` matches within one path segment,
  `**` matches anything. A page entry can also have `"formFactor": "mobile"`.
- `--min-score` and `--max-metric` flags are merged over the file.
- Categories you did not audit (`-c perf`) are not checked.

The tool reads and validates the budget before any audit starts, so a typo
fails in a second, not after twenty minutes. See [`budget.example.json`](budget.example.json).

## Reports

Reports go to `./lighthouse-reports` (change with `-o`) named
`lighthouse-YYYY-MM-DD-HHMM` (change with `--name`):

| File | What is in it |
| --- | --- |
| `<name>.html` | One page, no scripts or external files: average score gauges per form factor, a summary table with coloured score badges and Core Web Vitals, and a card per page with every median metric, the score range across runs, budget failures, the top failing audits and Lighthouse warnings. Light and dark mode. Opens offline and as an email attachment. |
| `<name>.csv` | One row per URL and form factor: scores, every metric (ms, bytes), requests, runs, budget result and failures, errors. Cells that start with `=`, `+`, `-`, `@`, a tab or a carriage return get a leading `'` (plain numbers excepted), so spreadsheet apps show them as text instead of running them as formulas. |
| `<name>.json` | Everything above in a stable shape: settings, averages, totals and per-page data. |
| `<name>-pages/*.html` | With `--save-reports`: the standard Lighthouse HTML report of each page's median run, linked from the summary report. |
| `<name>-runs/*.json` | With `--save-runs`: every raw Lighthouse result, for `--from` later or other tools. |

Use `--format html,csv` to pick formats, or `--format none` to write nothing
and only print the table (or `--json` to print the JSON report).

Colours follow Lighthouse: scores 90-100 green, 50-89 orange, 0-49 red.
Metric colours use the Core Web Vitals and Lighthouse mobile thresholds (for
example LCP up to 2.5 s good, over 4 s poor; CLS up to 0.1 good, over 0.25 poor).

## Options

| Option | Default | Description |
| --- | --- | --- |
| `-f, --file <path>` | | URL list file |
| `-p, --preset <name>` | `mobile` | `mobile`, `desktop` or `both` |
| `-n, --runs <n>` | `3` | Runs per URL and preset (1-15); the median is reported |
| `-c, --categories <list>` | all four | `performance`, `accessibility`, `best-practices`, `seo`, `agentic-browsing`; short `perf`, `a11y`, `bp` |
| `--throttling <mode>` | `simulate` | `simulate`, `devtools` or `provided` |
| `-t, --timeout <time>` | `45s` | Maximum wait for a page load |
| `--from <path>` | | Build the report from saved Lighthouse JSON (files or folders, repeatable) |
| `-o, --out <dir>` | `lighthouse-reports` | Output folder |
| `--name <name>` | `lighthouse-<date>-<time>` | Base file name |
| `--format <list>` | `html,csv,json` | Report formats, or `none` |
| `--save-reports` | off | Save the full Lighthouse HTML report of each median run |
| `--save-runs` | off | Save every raw Lighthouse JSON result |
| `--json` | off | Print the JSON report instead of the table |
| `-b, --budget <file>` | | Budget JSON |
| `--min-score <k=v>` | | Minimum score, e.g. `performance=90`; repeatable, comma separated |
| `--max-metric <k=v>` | | Maximum metric, e.g. `lcp=2500,cls=0.1` |
| `--chrome-path <path>` | auto | Chrome or Chromium binary (or `CHROME_PATH`) |
| `--chrome-flags=<flags>` | | Extra Chrome flags, e.g. `--chrome-flags="--proxy-server=localhost:8080"` |
| `-q, --quiet` | off | Only print the final table |
| `--no-color` | | No colours (`NO_COLOR` works too) |

Exit codes: `0` every page audited and within budget, `1` at least one page
over budget, `2` a page could not be audited at all (every run failed), or a
usage, budget or Chrome error.

## Running it in CI or cron

**Weekly client report** (Linux cron, Monday 07:00):

```cron
0 7 * * 1 cd /srv/reports && lighthouse-batch -f clients.txt -p both -q --name "weekly-$(date +\%F)"
```

**Fail a deploy pipeline when the site gets slower** (any CI with Chrome):

```bash
node bin/lighthouse-batch.js --file urls.txt --runs 3 --budget budget.json --format json --name ci
# exit code 1 fails the job; ci.json can be stored as a build artifact
```

**Windows Task Scheduler**: run `node C:\tools\lighthouse-batch-report\bin\lighthouse-batch.js -f urls.txt -q`.

Tips for stable numbers: run on a quiet machine, keep `--runs` at 3 or more,
use the same machine for comparisons, and audit production URLs (or staging
with production-like caching).

## Using it as a library

```js
import fs from 'node:fs';
import { runAudits, buildReport, renderHtml, normalizeBudget, exitCodeFor } from 'lighthouse-batch-report';

const pages = await runAudits(
  [{ url: 'https://example.com' }, { url: 'https://example.com/pricing' }],
  { presets: ['mobile'], runs: 3, categories: ['performance', 'seo'], throttling: 'simulate', timeout: 45000 }
);
const report = buildReport({ pages, budget: normalizeBudget({ scores: { performance: 80 } }) });
console.log(report.averages.mobile, exitCodeFor(report));
await fs.promises.writeFile('report.html', renderHtml(report));
```

Already have Lighthouse JSON? `summarizeLhr(lhr)` turns one result into
scores, metrics and issues; `aggregateRuns([...])` takes the median of
several; `loadSavedResults(['folder'])` does both for a folder of files.

## FAQ

**Why are my scores lower than PageSpeed Insights?**
PageSpeed Insights runs on fast Google servers. Lighthouse's simulated
throttling depends on your machine's CPU speed too. Compare results from the
same machine over time, not with other tools.

**Why does one page take so long?**
Each run loads the page in a fresh Lighthouse session with throttling, about
10-30 seconds per run. 20 URLs on both presets with 3 runs is 120 runs, so plan
on half an hour or more. Use `-n 1` or `-c perf` while trying things out.

**Can it run pages in parallel?**
No, on purpose: parallel Lighthouse runs on one machine compete for CPU and
make the performance numbers meaningless. Split large lists across machines
if you need it faster.

**A page shows `NO_FCP` or `PROTOCOL_TIMEOUT`.**
The page did not paint, or Chrome stopped responding. The run is counted as
failed and the next run uses a fresh Chrome. If every run fails, try
`--timeout 90s`, check the URL in a normal browser, and check for a firewall
or bot protection that blocks headless Chrome.

**Can I audit pages behind a login?**
Not directly. Audit a staging copy without login, or use the library together
with Lighthouse user flows.

**Does it send my URLs anywhere?**
No. Lighthouse runs locally in your Chrome. Nothing is uploaded.

## Development

```bash
npm install
npm test            # unit and CLI tests, no Chrome needed
npm run test:e2e    # also runs the real Lighthouse on a local page (needs Chrome)
```

The unit tests use small Lighthouse result fixtures in `test/fixtures/lhr/`
(three mobile runs and two desktop runs of one page, a slow page with a
warning, and a failed `NO_FCP` run) to check extraction, the median and
median-run logic, budgets, the table, CSV, JSON and HTML output, the report
writer and the CLI with `--from`. CI runs the unit tests on Node.js 22 and 24, and
the end to end test against a real headless Chrome.

## License

[MIT](LICENSE) © 2026 Muhammad Asim Saleem

Built by [Asim Saleem](https://www.asimsaleem.dev).
