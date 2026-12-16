# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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
