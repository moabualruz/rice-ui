import { expect, test } from '@playwright/test';
import { openStory } from './catalog';
import { catalogBudgets } from './timeouts';

test('a committed story is ready when its addon completion event is withheld', async ({ page }) => {
  test.setTimeout(catalogBudgets.test);
  await page.addInitScript(() => {
    let installed: { emit: (event: string, ...args: unknown[]) => unknown } | undefined;
    Object.defineProperty(globalThis, '__STORYBOOK_ADDONS_CHANNEL__', {
      configurable: true,
      get: () => installed,
      set(channel: NonNullable<typeof installed>) {
        const emit = channel.emit.bind(channel);
        channel.emit = (event, ...args) => {
          if (event === 'storyRendered') {
            document.documentElement.dataset.heldCompletionEvent = event;
            return;
          }
          return emit(event, ...args);
        };
        installed = channel;
      },
    });
  });
  await openStory(page, 'forms-switch--default', 'atelier', 'dark');
  await expect(page.getByRole('switch')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-held-completion-event', 'storyRendered');
});

test('story readiness waits for its actual story module to render', async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route('**/assets/Switch.stories-*.js', async (route) => {
    requested = true;
    await held;
    await route.continue().catch(() => {});
  });
  let ready = false;
  const opening = openStory(page, 'forms-switch--default').then(() => {
    ready = true;
  });
  try {
    await expect.poll(() => requested).toBe(true);
    expect(ready).toBe(false);
    await expect(page.locator('html')).not.toHaveAttribute('data-story-rendered', 'forms-switch--default');
    release();
    await opening;
    await expect(page.getByRole('switch')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-story-rendered', 'forms-switch--default');
  } finally {
    release();
    await opening.catch(() => {});
  }
});

test('a rendered story is ready while its optional axe addon request is pending', async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route('**/assets/axe-*.js', async (route) => {
    requested = true;
    await held;
    await route.continue().catch(() => {});
  });
  try {
    await openStory(page, 'forms-switch--default', 'atelier', 'dark');
    await expect.poll(() => requested).toBe(true);
    await expect(page.getByRole('switch')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-story-rendered', 'forms-switch--default');
    expect(await page.evaluate(() => document.fonts.status)).toBe('loaded');
  } finally {
    release();
  }
});

test('story readiness waits for its rendered font to finish loading', async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route('**/assets/inter-latin-wght-normal-*.woff2', async (route) => {
    requested = true;
    await held;
    await route.continue().catch(() => {});
  });
  let ready = false;
  const opening = openStory(page, 'forms-switch--default').then(() => {
    ready = true;
  });
  try {
    await expect.poll(() => requested).toBe(true);
    await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe('loading');
    expect(ready).toBe(false);
    release();
    await opening;
    expect(await page.evaluate(() => document.fonts.status)).toBe('loaded');
    await expect(page.getByRole('switch')).toBeVisible();
  } finally {
    release();
    await opening.catch(() => {});
  }
});

test('story navigation preserves an actual HTTP refusal', async ({ page }) => {
  await page.route('**/iframe.html?**', (route) => route.fulfill({ status: 503, body: 'Owned setup fixture' }));
  await expect(openStory(page, 'owned-fixture')).rejects.toThrow('failed with HTTP 503');
});
