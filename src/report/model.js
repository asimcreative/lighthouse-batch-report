import { overallAverages } from '../aggregate.js';
import { checkBudget, describeFailure } from '../budget.js';

/**
 * Build the report object every formatter (table, CSV, JSON, HTML) reads.
 *
 * @param {{ pages: object[], budget?: object|null, settings?: object,
 *   startedAt?: string, durationMs?: number, version?: string }} input
 */
export function buildReport({ pages, budget = null, settings = {}, startedAt, durationMs = 0, version = '' }) {
  const withBudget = pages.map((p) => {
    const failures = budget ? checkBudget(p, budget) : [];
    return {
      ...p,
      budget: {
        checked: Boolean(budget) && !p.error,
        passed: failures.length === 0,
        failures: failures.map((f) => ({ ...f, text: describeFailure(f) })),
      },
    };
  });
  const lighthouseVersion = pages.find((p) => p.lighthouseVersion)?.lighthouseVersion ?? '';
  return {
    tool: { name: 'lighthouse-batch-report', version },
    lighthouseVersion,
    startedAt: startedAt ?? new Date().toISOString(),
    durationMs,
    settings,
    averages: overallAverages(pages),
    totals: {
      pages: pages.length,
      failed: pages.filter((p) => p.error).length,
      budgetFailed: withBudget.filter((p) => p.budget.checked && !p.budget.passed).length,
    },
    hasBudget: Boolean(budget),
    pages: withBudget,
  };
}

/** Exit code: 2 when a page could not be audited, 1 when a budget failed, else 0. */
export function exitCodeFor(report) {
  if (report.totals.failed > 0) return 2;
  if (report.totals.budgetFailed > 0) return 1;
  return 0;
}
