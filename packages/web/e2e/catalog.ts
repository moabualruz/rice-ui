import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { type APIRequestContext, type Browser, type BrowserContext, test as base, type Page, type Request, type Response } from '@playwright/test';
import axe from 'axe-core';
import { selectedStories } from './selection';
import { catalogBudgets, NETWORK_CHANGED, retryStorySetup, storySetupDelay } from './timeouts';

// Shared worker browser for Chromium and WebKit; Firefox recycles per test because its parent process retains memory across suites.
// biome-ignore lint/complexity/noBannedTypes: Playwright TestType.extend requires an empty test-fixture object when adding only worker fixtures.
export const test = base.extend<{}, { workerBrowser: Browser | null }>({
  workerBrowser: [
    async ({ playwright, browserName, headless, channel, launchOptions }, use) => {
      if (browserName === 'firefox') {
        await use(null);
        return;
      }
      const browser = await playwright[browserName].launch({ ...launchOptions, headless, channel });
      try {
        await use(browser);
      } finally {
        await browser.close({ reason: 'Worker ended.' });
      }
    },
    { scope: 'worker', timeout: 0 },
  ],
  context: async (
    {
      playwright,
      browserName,
      headless,
      channel,
      launchOptions,
      workerBrowser,
      baseURL,
      viewport,
      deviceScaleFactor,
      colorScheme,
      reducedMotion,
      forcedColors,
      locale,
      ignoreHTTPSErrors,
      contextOptions,
    },
    use,
  ) => {
    const owned = workerBrowser ? null : await playwright[browserName].launch({ ...launchOptions, headless, channel });
    const browser = workerBrowser ?? owned;
    if (!browser) throw new Error(`Missing Playwright browser for ${browserName}`);
    const context = await browser.newContext({
      ...contextOptions,
      baseURL,
      viewport,
      deviceScaleFactor,
      colorScheme,
      reducedMotion,
      forcedColors,
      locale,
      ignoreHTTPSErrors,
    });
    try {
      await use(context);
    } finally {
      await context.close();
      if (owned) await owned.close({ reason: 'Test ended.' });
    }
  },
});

export async function withStoryPage<T>(context: BrowserContext, fn: (page: Page) => Promise<T>): Promise<T> {
  const page = await context.newPage();
  try {
    return await fn(page);
  } finally {
    await page.close();
  }
}

// Shared helpers of the catalog gate. Stories are read from Storybook's index.json, never from a hand list, so
// a new story is covered with no spec edit.
export type Entry = { id: string; type: string; title: string; name: string; tags?: string[] };

export const THEMES = ['observatory', 'atelier', 'terminal'] as const;
export const MODES = ['dark', 'light'] as const;
// 320 is the WCAG 1.4.10 reflow width, 768 a tablet portrait, 1280 a desktop.
export const WIDTHS = [320, 768, 1280] as const;

export async function loadIndex(request: APIRequestContext): Promise<Entry[]> {
  const index = (await (await request.get('/index.json', { timeout: catalogBudgets.wait })).json()) as { entries: Record<string, Entry> };
  return Object.values(index.entries);
}

// stories returns every story of the catalog; a story tagged `negative` (the gate's own negative control)
// is excluded unless asked for, because it is built to fail. A story tagged `bench` is a measurement fixture (a 5,000 line
// diff in three libraries, ticket 21), not a component, and is never part of the gate; bench/*.mjs open them by id.
export async function stories(request: APIRequestContext, { negative = false }: { negative?: boolean } = {}): Promise<Entry[]> {
  // STORY_FILTER (a regular expression on the story id) narrows a local run to the stories being worked on; CI never sets it.
  const only = process.env.STORY_FILTER ? new RegExp(process.env.STORY_FILTER) : null;
  const every = (await loadIndex(request)).filter((e) => e.type === 'story');
  const selected = selectedStories(every.map((e) => e.id));
  const all = every.filter((e) => selected.has(e.id) && (!only || only.test(e.id)));
  return all.filter((e) => Boolean(e.tags?.includes('negative')) === negative && !e.tags?.includes('bench'));
}

export const DENSITIES = ['comfortable', 'compact'] as const;

// openStory loads a story with the theme, mode and density globals (the preview decorator applies them).
export async function openStory(page: Page, id: string, theme: string = THEMES[0], mode: string = MODES[0], density: string = DENSITIES[0]) {
  await test.step(`open ${id} [${theme} ${mode} ${density}]`, async () => {
    const pending = new Map<Request, string>();
    const httpErrors: { path: string; status: number }[] = [];
    const pageErrors: string[] = [];
    const failures: { path: string; code: string }[] = [];
    const path = (url: string) => {
      try {
        return new URL(url).pathname;
      } catch {
        return 'non-http-request';
      }
    };
    let networkChanged: (() => void) | undefined;
    const requested = (request: Request) => pending.set(request, path(request.url()));
    const finished = (request: Request) => pending.delete(request);
    const failed = (request: Request) => {
      pending.delete(request);
      failures.push({ path: path(request.url()), code: request.failure()?.errorText.match(/(?:ERR|NS_ERROR)_[A-Z_]+/)?.[0] ?? 'request-failed' });
      if (failures.length > 8) failures.shift();
      if (failures.at(-1)?.code === NETWORK_CHANGED) networkChanged?.();
    };
    const responded = (response: Response) => {
      if (response.status() >= 400) {
        httpErrors.push({ path: path(response.url()), status: response.status() });
        if (httpErrors.length > 8) httpErrors.shift();
      }
    };
    const errored = (error: Error) => {
      pageErrors.push(error.name);
      if (pageErrors.length > 8) pageErrors.shift();
    };
    page.on('request', requested);
    page.on('requestfinished', finished);
    page.on('requestfailed', failed);
    page.on('response', responded);
    page.on('pageerror', errored);
    const started = performance.now();
    let phase = 'navigation';
    let status: number | null = null;
    try {
      for (let attempt = 1; ; attempt += 1) {
        // A load that loses requests to a network change fails this attempt at once instead of waiting out the budget.
        const lost = new Promise<never>((_, reject) => {
          networkChanged = () => reject(new Error(`Story ${id}: ${NETWORK_CHANGED}`));
        });
        lost.catch(() => undefined);
        try {
          phase = 'navigation';
          const response = await Promise.race([
            page.goto(`/iframe.html?id=${id}&viewMode=story&globals=theme:${theme};mode:${mode};density:${density}`, {
              waitUntil: 'domcontentloaded',
              timeout: catalogBudgets.wait,
            }),
            lost,
          ]);
          status = response?.status() ?? null;
          if (!response?.ok()) throw new Error(`Story ${id} failed with HTTP ${status ?? 'no-response'}`);
          phase = 'story-rendered';
          await Promise.race([
            page.waitForFunction(
              ([story, th, m]) =>
                document.documentElement.dataset.storyRendered === story &&
                document.documentElement.dataset.theme === th &&
                document.documentElement.dataset.mode === m &&
                document.body.classList.contains('sb-show-main'),
              [id, theme, mode],
              { timeout: catalogBudgets.wait },
            ),
            lost,
          ]);
          phase = 'fonts';
          await Promise.race([page.waitForFunction(() => document.fonts.status === 'loaded', undefined, { timeout: catalogBudgets.wait }), lost]);
          break;
        } catch (error) {
          if (!retryStorySetup(failures, attempt)) throw error;
          console.error('STORY_SETUP_RETRY', JSON.stringify({ id, theme, mode, phase, attempt, failures }));
          await page.waitForTimeout(storySetupDelay(attempt));
          failures.length = 0;
        }
      }
    } catch (error) {
      const bodyClass = await page
        .locator('body')
        .getAttribute('class', { timeout: catalogBudgets.diagnostic })
        .catch(() => null);
      const rendered = await page
        .locator('html')
        .evaluate(
          (element) => ({
            story: element.dataset.storyRendered?.slice(0, 200) ?? null,
            theme: element.dataset.theme?.slice(0, 200) ?? null,
            mode: element.dataset.mode?.slice(0, 200) ?? null,
          }),
          undefined,
          { timeout: catalogBudgets.diagnostic },
        )
        .catch(() => null);
      console.error(
        'STORY_SETUP_FAILURE',
        JSON.stringify({
          id,
          theme,
          mode,
          phase,
          status,
          elapsedMs: Math.round(performance.now() - started),
          bodyClass,
          rendered,
          pending: [...pending.values()].slice(0, 8),
          httpErrors,
          pageErrors,
          failures,
        }),
      );
      throw error;
    } finally {
      page.off('request', requested);
      page.off('requestfinished', finished);
      page.off('requestfailed', failed);
      page.off('response', responded);
      page.off('pageerror', errored);
    }
  });
}

// A real next stop distinguishes component focus containment from Firefox's document-boundary wrap.
export async function afterStory(page: Page) {
  await page.locator('#storybook-root').evaluate((el) => {
    const next = document.createElement('button');
    next.id = 'after-story';
    next.tabIndex = 0;
    next.textContent = 'After the story';
    el.after(next);
  });
  return page.locator('#after-story');
}

// switchMode flips the theme and mode attributes the preview decorator sets from the globals, without a reload.
// Motion is reduced in the axe run, so no color transition is mid-flight when the contrast is measured.
export async function switchMode(page: Page, theme: string, mode: string) {
  await page.evaluate(
    ([th, m]) => {
      document.documentElement.dataset.theme = th;
      document.documentElement.dataset.mode = m;
    },
    [theme, mode],
  );
  await page.locator(`html[data-theme="${theme}"][data-mode="${mode}"]`).waitFor({ state: 'attached', timeout: catalogBudgets.wait });
}

// The only retry the gate allows: axe-core throws this when two analyses overlap on a loaded host.
const AXE_RACE = 'Axe is already running';

export const RETRY_LOG = process.env.AXE_RETRY_LOG ?? 'test-results/axe-retries.jsonl';

// withAxeRetry runs fn and retries it once, only when it fails with the known race. Every retry is appended to
// RETRY_LOG (read by the CI job summary); any other error is rethrown at once.
export async function withAxeRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes(AXE_RACE)) throw error;
    mkdirSync(dirname(RETRY_LOG), { recursive: true });
    appendFileSync(RETRY_LOG, `${JSON.stringify({ label, at: new Date().toISOString() })}\n`);
    return await fn();
  }
}

// Page-level rules (main landmark, h1, regions) do not apply to an isolated component story.
export const PAGE_RULES = ['landmark-one-main', 'page-has-heading-one', 'region'] as const;

const PRIVATE_AXE_KEY = '__riceAxe';
const PRIVATE_AXE_LOADER = `(() => {
  const prev = Object.getOwnPropertyDescriptor(window, 'axe');
  try {
    delete window.axe;
    ${axe.source}
    if (typeof window.axe?.run !== 'function' || (prev && window.axe === prev.value)) {
      throw new Error('failed to isolate private axe-core instance');
    }
    Object.defineProperty(window, ${JSON.stringify(PRIVATE_AXE_KEY)}, {
      value: window.axe,
      configurable: true,
      writable: false,
    });
  } finally {
    if (prev) Object.defineProperty(window, 'axe', prev);
    else delete window.axe;
  }
})();`;

// runAxe evaluates axe-core against the whole document with violations-only output. For single-frame stories it
// injects its own isolated axe-core instance once per page load under window.__riceAxe (never reading or sharing
// Storybook's window.axe, which addon-a11y configures and runs concurrently), avoiding @axe-core/playwright's
// per-call blank-page spawn and duplicate 500 KB script injection (which only merge cross-origin frames). Stories
// with child frames fall back to AxeBuilder.
export async function runAxe(
  page: Page,
  { disableRules, withRules }: { disableRules?: readonly string[]; withRules?: readonly string[] } = {},
): Promise<Pick<axe.AxeResults, 'violations'>> {
  const options: axe.RunOptions = { resultTypes: ['violations'] };
  if (disableRules?.length) options.rules = Object.fromEntries(disableRules.map((id) => [id, { enabled: false }]));
  if (withRules?.length) options.runOnly = { type: 'rule', values: [...withRules] };
  if (page.frames().length > 1) return new AxeBuilder({ page, axeSource: axe.source }).options(options).analyze();
  const loaded = await page.evaluate((key) => typeof (window as unknown as Record<string, { run?: unknown }>)[key]?.run === 'function', PRIVATE_AXE_KEY);
  if (!loaded) await page.evaluate(PRIVATE_AXE_LOADER);
  return page.evaluate(
    async ([key, runOptions]) => {
      const runner = (window as unknown as Record<string, typeof axe>)[key];
      const result = await runner.run(document, runOptions);
      return { violations: result.violations };
    },
    [PRIVATE_AXE_KEY, options] as const,
  );
}

// The all-stories specs are cut into CHUNKS tests, each taking every CHUNKS-th story, so one test stays well inside its
// timeout on a slow shared runner and Playwright can spread the chunks over workers and CI shards.
export const CHUNKS = 48;
export const inChunk = <T>(list: readonly T[], chunk: number): T[] => list.filter((_, i) => i % CHUNKS === chunk);
