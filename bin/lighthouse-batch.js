#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseCli, HELP, UsageError } from '../src/args.js';
import { readUrlList, collectTargets } from '../src/urls.js';
import { loadBudget, budgetFromFlags } from '../src/budget.js';
import { runAudits, ChromeMissingError } from '../src/runner.js';
import { loadSavedResults } from '../src/load-results.js';
import { buildReport, exitCodeFor } from '../src/report/model.js';
import { renderTable } from '../src/report/table.js';
import { renderJson } from '../src/report/json.js';
import { writeReports, writeRun, uniqueSlugs } from '../src/writer.js';
import { scoreBand } from '../src/report/bands.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

async function main(argv) {
  let options;
  try {
    options = parseCli(argv);
  } catch (err) {
    if (err instanceof UsageError) {
      process.stderr.write(`Error: ${err.message}\nRun "lighthouse-batch --help" for usage.\n`);
      return 2;
    }
    throw err;
  }
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`${pkg.version}\n`);
    return 0;
  }

  const color = options.color && !process.env.NO_COLOR && process.stdout.isTTY;
  const log = options.quiet || options.json ? () => {} : (line) => process.stderr.write(`${line}\n`);

  // Read the budget first so a typo fails before minutes of auditing.
  let budget = null;
  try {
    if (options.budgetFile) budget = await loadBudget(options.budgetFile);
    if (options.minScores.length || options.maxMetrics.length) {
      budget = budgetFromFlags(options.minScores, options.maxMetrics, budget ?? undefined);
    }
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    return 2;
  }

  const started = Date.now();
  let pages;
  if (options.from.length) {
    const loaded = await loadSavedResults(options.from);
    for (const s of loaded.skipped) log(`Skipped ${s}`);
    log(`Read ${loaded.files - loaded.skipped.length} saved results for ${loaded.pages.length} pages`);
    pages = loaded.pages;
  } else {
    const listed = options.file ? await readUrlList(options.file) : [];
    const targets = collectTargets(options.urls, listed);
    const slugs = uniqueSlugs(targets.map((t) => t.url));
    const slugFor = new Map(targets.map((t, i) => [t, slugs[i]]));
    const total = targets.length * options.presets.length * options.runs;
    log(`Auditing ${targets.length} URL${targets.length === 1 ? '' : 's'} on ${options.presets.join(' and ')}, ${options.runs} run${options.runs === 1 ? '' : 's'} each (${total} Lighthouse runs)`);
    pages = await runAudits(targets, options, {
      onRun: async ({ target, preset, run, runs, done, total: all, summary, lhr, ms }) => {
        const pos = `[${String(done).padStart(String(all).length)}/${all}]`;
        const what = `${target.url} ${preset} run ${run}/${runs}`;
        if (summary.error) {
          log(`${pos} ${what}: ${summary.error}`);
        } else {
          const perf = summary.scores.performance;
          log(`${pos} ${what}: ${perf === undefined ? 'done' : `performance ${perf ?? '?'} (${scoreBand(perf)})`} in ${(ms / 1000).toFixed(1)}s`);
        }
        if (options.saveRuns && lhr) {
          await writeRun(lhr, { outDir: options.outDir, name: options.name, url: target.url, slug: slugFor.get(target), preset, run });
        }
      },
    });
  }

  let report = buildReport({
    pages,
    budget,
    settings: {
      presets: options.from.length ? [...new Set(pages.map((p) => p.formFactor))] : options.presets,
      runs: options.from.length ? null : options.runs,
      categories: options.categories,
      throttling: options.from.length ? null : options.throttling,
    },
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    version: pkg.version,
  });

  if (options.formats.length || report.pages.some((p) => p.reportHtml)) {
    const result = await writeReports(report, options);
    report = result.report;
    for (const file of result.written.filter((f) => !/-pages[\\/]/.test(f))) log(`Saved ${file}`);
  }

  if (options.json) {
    process.stdout.write(renderJson(report));
  } else {
    process.stdout.write(`\n${renderTable(report, { color })}\n`);
  }
  return exitCodeFor(report);
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    process.stderr.write(err instanceof ChromeMissingError ? `Error: ${err.message}\n` : `Error: ${err.stack ?? err.message}\n`);
    process.exitCode = 2;
  }
);
