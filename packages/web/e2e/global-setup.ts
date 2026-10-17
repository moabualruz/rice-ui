import { type BrowserType, chromium, type FullConfig, firefox, request, webkit } from '@playwright/test';

import { catalogBudgets } from './timeouts';

const STORYBOOK_WARMUP_TIMEOUT = catalogBudgets.wait;
const BROWSER_TYPES: Record<'chromium' | 'firefox' | 'webkit', BrowserType> = { chromium, firefox, webkit };

type StorybookIndex = { entries: Record<string, { id: string; type: string }> };

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (typeof baseURL !== 'string') throw new Error('Playwright baseURL is required for Storybook warm-up');

  const engines = (process.env.PW_ENGINES ?? 'chromium')
    .split(',')
    .map((engine) => engine.trim())
    .filter(Boolean) as Array<keyof typeof BROWSER_TYPES>;
  const api = await request.newContext({ baseURL });
  try {
    const indexResponse = await api.get('/index.json', { timeout: STORYBOOK_WARMUP_TIMEOUT });
    if (!indexResponse.ok()) throw new Error(`Storybook index warm-up failed with HTTP ${indexResponse.status()}`);
    const index = (await indexResponse.json()) as StorybookIndex;
    const story = Object.values(index.entries).find((entry) => entry.type === 'story');
    if (!story) throw new Error('Storybook index warm-up found no story');

    for (const engine of engines) {
      const browser = await BROWSER_TYPES[engine].launch({ timeout: catalogBudgets.wait });
      try {
        const context = await browser.newContext({ baseURL });
        const page = await context.newPage();
        await page.goto(`/iframe.html?id=${story.id}&viewMode=story&globals=theme:observatory;mode:dark`, {
          waitUntil: 'domcontentloaded',
          timeout: STORYBOOK_WARMUP_TIMEOUT,
        });
        await page.locator('body.sb-show-main').waitFor({ state: 'attached', timeout: STORYBOOK_WARMUP_TIMEOUT });
      } finally {
        await browser.close();
      }
    }
  } finally {
    await api.dispose();
  }
}
