# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## 1.0.4 - 2026-12-31

Published from GitHub Actions with npm provenance, so npm shows where and how this version was built.

## 1.0.3 - 2026-12-31

Published to npm as `@asimcreative/lighthouse-batch-report`.

### Fixed

- A typo inside a budget section, such as `"score"` under `mobile` or `"formfactor"` in a page entry, was ignored, so the limit was silently dropped and pages passed the budget. Unknown keys in `mobile`, `desktop` and `pages[]`, a `formFactor` other than `mobile` or `desktop`, and `scores` or `metrics` that are not objects are now errors. A budget file with extra keys in those sections has to drop them.

## 1.0.2 - 2026-12-21

### Fixed

- URL lists in CSV form now read quoted fields properly: a quoted URL or label that contains commas (such as `"https://example.com/?ids=1,2",search`) is kept whole, and `""` inside quotes is a literal quote. Before, every comma split the line, so Lighthouse audited a truncated URL.
- `--save-runs` wrote the raw results of two URLs to the same file when their names shorten to the same text (`/a/b` and `/a?b`, `http` and `https`, `www.` and without, or long URLs that differ after 100 characters), so one page was missing when the report was rebuilt with `--from`. Such files now get `-2`, `-3` and so on. The same numbering for `--save-reports` could also repeat a name in rare cases.
- URL lists: a label of several words (`https://example.com/pricing Pricing page`) was cut to its first word. The whole label is now used.

## 1.0.1 - 2026-12-16

### Security

- CSV report: new tests check that every formula trigger (`=`, `+`, `-`, `@`, tab, carriage return) is defused with a leading `'`, in the cell helper and in real rows (page URL, final URL, error text), while plain numbers such as `-12` stay numbers. The guard itself was already in place; the README now says exactly what it does.

### Changed

- README: the static "tests" badge is removed; `npm test` is documented under Development.

## 1.0.0 - 2026-12-16

First public release.

### Added

- `lighthouse-batch` CLI: runs Lighthouse 13 on many URLs with chrome-launcher, one run at a time.
- Mobile, desktop or both presets using Lighthouse's own configurations.
- Median of several runs per page (`--runs`), Lighthouse-style median run selection, score range across runs, and failed runs left out of the median.
- Scores for performance, accessibility, best practices and SEO (and the optional agentic browsing category), plus FCP, LCP, TBT, CLS, Speed Index, TTI, TTFB, page weight and request count.
- Terminal summary table with Lighthouse colours and per form factor averages.
- Self-contained HTML report with score gauges, colour bands, top failing audits, warnings, light and dark mode.
- CSV report safe for Excel and Google Sheets, and a JSON report.
- Performance budgets from a JSON file or flags, with mobile/desktop limits and per-page URL patterns; exit code 1 when over budget.
- `--save-reports` for the full Lighthouse HTML report of each median run, `--save-runs` for raw results.
- `--from` to build reports from saved Lighthouse, Lighthouse CI or PageSpeed Insights JSON.
- Node.js library API.
- Unit tests with small Lighthouse result fixtures, CLI tests, and an opt-in end-to-end test.
