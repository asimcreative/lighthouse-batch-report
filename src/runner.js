import { summarizeLhr } from './extract.js';
import { aggregateRuns } from './aggregate.js';

export class ChromeMissingError extends Error {}

/** Load Lighthouse and chrome-launcher lazily so pure modules stay fast. */
async function loadDeps() {
  const [{ default: lighthouse }, chromeLauncher, { default: desktopConfig }] = await Promise.all([
    import('lighthouse'),
    import('chrome-launcher'),
    import('lighthouse/core/config/desktop-config.js'),
  ]);
  return { lighthouse, chromeLauncher, desktopConfig };
}

export async function launchChrome(chromeLauncher, { chromePath, chromeFlags = [] } = {}) {
  const flags = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', ...chromeFlags];
  try {
    return await chromeLauncher.launch({ chromeFlags: flags, ...(chromePath ? { chromePath } : {}), logLevel: 'silent' });
  } catch (err) {
    if (/No Chrome installations found|CHROME_PATH|ENOENT|not found/i.test(String(err.message))) {
      throw new ChromeMissingError(
        'Google Chrome (or Chromium) was not found. Install Chrome, or point to a Chromium build with --chrome-path or the CHROME_PATH environment variable.'
      );
    }
    throw err;
  }
}

/**
 * Run Lighthouse `runs` times for every target and form factor, one run at a
 * time (parallel runs on one machine skew performance numbers).
 *
 * @param {{url:string,name?:string}[]} targets
 * @param {object} options  { presets, runs, categories, throttling, timeout, chromePath, chromeFlags, saveReports }
 * @param {{ onRun?: Function, onPage?: Function, deps?: object }} [hooks]
 * @returns {Promise<object[]>} aggregated pages; with saveReports each page has `reportHtml`
 */
export async function runAudits(targets, options, hooks = {}) {
  const deps = hooks.deps ?? (await loadDeps());
  const { lighthouse, chromeLauncher, desktopConfig } = deps;
  let chrome = await launchChrome(chromeLauncher, options);
  const pages = [];
  const total = targets.length * options.presets.length * options.runs;
  let done = 0;

  try {
    for (const target of targets) {
      for (const preset of options.presets) {
        const summaries = [];
        const htmlByRun = [];
        for (let run = 1; run <= options.runs; run++) {
          const flags = {
            port: chrome.port,
            output: options.saveReports ? ['json', 'html'] : 'json',
            logLevel: 'error',
            onlyCategories: options.categories,
            throttlingMethod: options.throttling,
            maxWaitForLoad: options.timeout,
          };
          const config = preset === 'desktop' ? desktopConfig : undefined;
          const started = Date.now();
          let summary;
          let html = null;
          let lhr = null;
          try {
            const result = await lighthouse(target.url, flags, config);
            if (!result?.lhr) throw new Error('Lighthouse returned no result');
            lhr = result.lhr;
            summary = summarizeLhr(lhr);
            if (options.saveReports && Array.isArray(result.report)) html = result.report[1];
          } catch (err) {
            summary = failedRun(target.url, preset, err);
            // Chrome may have crashed or hung; start a fresh one for the next run.
            await killQuietly(chrome);
            chrome = await launchChrome(chromeLauncher, options);
          }
          summary.formFactor = preset;
          summaries.push(summary);
          htmlByRun.push(html);
          done += 1;
          hooks.onRun?.({ target, preset, run, runs: options.runs, done, total, summary, lhr, ms: Date.now() - started });
        }
        const page = aggregateRuns(summaries);
        page.url = target.url;
        if (target.name) page.name = target.name;
        if (options.saveReports && page.medianRun >= 0) page.reportHtml = htmlByRun[page.medianRun];
        pages.push(page);
        hooks.onPage?.(page);
      }
    }
  } finally {
    await killQuietly(chrome);
  }
  return pages;
}

function failedRun(url, preset, err) {
  const msg = String(err?.message ?? err).split('\n')[0];
  return {
    requestedUrl: url,
    finalUrl: url,
    formFactor: preset,
    fetchTime: new Date().toISOString(),
    lighthouseVersion: '',
    error: `${err?.code ?? 'LIGHTHOUSE_ERROR'}: ${msg}`,
    warnings: [],
    scores: {},
    metrics: {},
    requests: null,
    issues: [],
  };
}

async function killQuietly(chrome) {
  try {
    await chrome?.kill();
  } catch {
    // already gone
  }
  // Helper processes Chrome leaves behind (crash handler) can keep the
  // stdio pipes open, which would stop Node from exiting. Let go of them.
  const proc = chrome?.process;
  if (proc) {
    for (const stream of [proc.stdin, proc.stdout, proc.stderr]) stream?.destroy?.();
    proc.unref?.();
  }
}
