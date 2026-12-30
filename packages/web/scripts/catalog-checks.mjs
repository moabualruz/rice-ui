// Shared catalog check helpers for the Storybook catalog gate. Products carry the same small helpers; this
// file is the single copy, published with the web package (docs/ADOPTION.md). Plain Node ES module: no
// Playwright and no axe-core at run time; a consumer passes its own page and request, typed by the
// hand-written catalog-checks.d.mts beside this file.

import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// The theme and mode names the token preview decorator applies. The tokens package is the single source
// (packages/tokens/src/values.ts, its `themes` map); scripts/catalog-checks.test.mjs pins these lists to it.
export const THEMES = ['observatory', 'atelier', 'terminal'];
export const MODES = ['dark', 'light'];
// 320 is the WCAG 1.4.10 reflow width, 1280 a desktop.
export const WIDTHS = [320, 1280];

// What a story-level axe run ignores: the checks that need a whole page, which a lone component never is.
export const PAGE_LEVEL_RULES = ['landmark-one-main', 'page-has-heading-one', 'region'];

// The only retry the gate allows: axe-core throws this when two analyses overlap on a loaded host.
const AXE_RACE = 'Axe is already running';

export const RETRY_LOG = process.env.AXE_RETRY_LOG ?? 'test-results/axe-retries.jsonl';

// stories reads Storybook's index.json and keeps the story entries, so a new story is covered with no spec
// edit. STORY_FILTER (a regular expression on the story id) narrows a local run; CI never sets it. A broken
// answer throws instead of looking like an empty catalog.
export async function stories(request, { negative = false } = {}) {
  const response = await request.get('/index.json');
  if (!response.ok()) throw new Error(`index.json responded HTTP ${response.status()}`);
  const index = await response.json();
  const entries = Object.values(index?.entries ?? {});
  if (entries.length === 0) throw new Error('index.json holds no entries');
  const only = process.env.STORY_FILTER ? new RegExp(process.env.STORY_FILTER) : null;
  return entries.filter((entry) => entry.type === 'story' && (!only || only.test(entry.id))).filter((entry) => Boolean(entry.tags?.includes('negative')) === negative);
}

// openStory loads one story in a theme and mode and waits for the preview decorator to apply both. The browser prefers the
// same mode, so a product that follows the browser does not set it back.
export async function openStory(page, id, theme = THEMES[0], mode = MODES[0]) {
  await page.emulateMedia({ colorScheme: mode });
  await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=theme:${theme};mode:${mode}`);
  await page.waitForSelector('body.sb-show-main');
  await page.waitForLoadState('networkidle');
  await page.locator(`html[data-theme="${theme}"][data-mode="${mode}"]`).waitFor({ state: 'attached' });
}

// switchMode flips the theme and mode on the loaded page and waits for the attributes to land.
export async function switchMode(page, theme, mode) {
  await page.emulateMedia({ colorScheme: mode });
  await page.evaluate(
    ([th, m]) => {
      document.documentElement.dataset.theme = th;
      document.documentElement.dataset.mode = m;
    },
    [theme, mode],
  );
  await page.locator(`html[data-theme="${theme}"][data-mode="${mode}"]`).waitFor({ state: 'attached' });
}

// withAxeRetry runs fn and retries it once, only when it fails with the known race; every retry is appended
// to RETRY_LOG (read by the CI job summary). onResult receives every completed result once, so a consumer
// writes its own report there. Any other error is thrown at once; a second race is thrown.
export async function withAxeRetry(label, fn, { onResult } = {}) {
  const done = (result) => {
    onResult?.(result);
    return result;
  };
  try {
    return done(await fn());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes(AXE_RACE)) throw error;
    mkdirSync(dirname(RETRY_LOG), { recursive: true });
    appendFileSync(RETRY_LOG, `${JSON.stringify({ label, at: new Date().toISOString() })}\n`);
    return done(await fn());
  }
}
