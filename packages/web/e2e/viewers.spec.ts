import { expect, test } from '@playwright/test';
import { openStory } from './catalog';

// Keyboard and reading specs for the code and diff viewer, the log viewer and the timeline in a real Chromium (ticket
// rice-ui-v1/21): hunk navigation by key, one tab stop in a diff, a windowed log that stays small however long it is, follow
// and pause by scrolling, search, and a timeline that reads in order.
test.use({ viewport: { width: 1280, height: 800 } });

test('Diff: one tab stop, arrows move between lines, bracket keys between changes, and each row is read in words', async ({ page }) => {
  await openStory(page, 'viewers-diff--default');
  const grid = page.getByRole('grid', { name: 'Changes to resolver.ts' });
  await expect(grid.locator('[data-nav][tabindex="0"]')).toHaveCount(1);
  await grid.locator('[data-nav][tabindex="0"]').focus();
  await expect(page.locator(':focus')).toContainText('Change 1 of 2');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /^(Unchanged|Added|Removed) line \d+: /);
  await page.keyboard.press(']');
  await expect(page.locator(':focus')).toContainText('Change 2 of 2');
  await page.keyboard.press('[');
  await expect(page.locator(':focus')).toContainText('Change 1 of 2');
  await page.keyboard.press('End');
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /^Unchanged line 45: /);
  await expect(grid.locator('[data-nav][tabindex="0"]')).toHaveCount(1);
  await expect(grid.getByRole('row', { name: /^Removed line 12: / })).toBeAttached();
  await expect(grid.getByRole('row', { name: /^Added line 12: / })).toBeAttached();
  // Tab leaves the diff: one stop.
  await page.keyboard.press('Shift+Tab');
  expect(await grid.evaluate((el) => el.contains(document.activeElement))).toBe(false);
});

test('Diff: split layout, and the selected anchor is scrolled into view', async ({ page }) => {
  await openStory(page, 'viewers-diff--selected');
  const selected = page.locator('[aria-current="location"]');
  await expect(selected).toHaveCount(1);
  await expect(selected).toBeInViewport();
  await page.getByRole('button', { name: 'Split' }).click();
  await expect(page.getByRole('row', { name: /^Removed line 12: .*\. Added line 12: / })).toBeAttached();
});

test('Diff: a 400 line change (45 changes) draws, and the hunk below the fold is skipped by the browser until it is near', async ({ page }) => {
  await openStory(page, 'viewers-diff--dense');
  const grid = page.getByRole('grid');
  await expect(grid.getByRole('rowgroup').first()).toBeVisible();
  const rows = await grid.locator('[role="row"]').count();
  expect(rows).toBeGreaterThan(200);
  const skipped = await grid.locator('[role="rowgroup"]').evaluateAll((groups) => groups.filter((g) => getComputedStyle(g).contentVisibility === 'auto').length);
  expect(skipped).toBeGreaterThan(0);
});

test('LogViewer: 10,000 lines keep the DOM small; scrolling up pauses following and End or Follow resumes it', async ({ page }) => {
  await openStory(page, 'viewers-logviewer--dense');
  const log = page.getByRole('log', { name: 'Build log, job 4471' });
  await expect(log).toHaveAttribute('aria-live', 'off');
  const rowsInDom = () => log.locator('[data-line]').count();
  expect(await rowsInDom()).toBeLessThan(80);
  await expect(page.getByText(/^Lines 1 to \d+ of 10000$/)).toBeVisible();
  await log.focus();
  await page.keyboard.press('End');
  await expect(page.getByText(/^Lines \d+ to 10000 of 10000$/)).toBeVisible();
  await expect(page.getByText('Following the end of the log')).toBeVisible();
  await page.keyboard.press('PageUp');
  await expect(page.getByText('Paused')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(log.locator('[data-line="1"]')).toBeVisible();
  expect(await rowsInDom()).toBeLessThan(80);
  await page.getByRole('button', { name: 'Follow' }).click();
  await expect(page.getByText(/^Lines \d+ to 10000 of 10000$/)).toBeVisible();
  await expect(page.getByText('Following the end of the log')).toBeVisible();
});

test('LogViewer: search counts matches, Enter steps, the match line scrolls into view', async ({ page }) => {
  await openStory(page, 'viewers-logviewer--dense');
  await page.getByRole('searchbox', { name: 'Search the log' }).fill('line 7000:');
  await expect(page.getByText('1 of 1')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search the log' }).press('Enter');
  await expect(page.getByRole('log').locator('[data-line="7000"]')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search the log' }).fill('retrying request');
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await page.getByRole('button', { name: 'Next match' }).click();
  await expect(page.getByText(/^2 of \d+$/)).toBeVisible();
});

test('LogViewer: hostile lines are text with visible markers and nothing runs', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await openStory(page, 'viewers-logviewer--adversarial');
  const log = page.getByRole('log');
  await expect(log).toContainText('<script>alert(1)</script>');
  await expect(log).toContainText('<U+202E>');
  await expect(log).toContainText('more characters not shown');
  await expect(log.locator('img, script')).toHaveCount(0);
  await expect(log).not.toContainText('pwned');
  expect(dialogs).toEqual([]);
});

test('Timeline: day headings in order, an unrecorded time last, and a link goes to its target', async ({ page }) => {
  await openStory(page, 'viewers-timeline--default');
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['2026-10-13', '2026-10-12', 'Time not recorded']);
  await expect(page.getByRole('link', { name: 'Open diff' })).toHaveAttribute('href', '#diff-f0-R1');
  await expect(page.locator('span', { hasText: /^time not recorded$/ })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toBeVisible();
});

test('Timeline: the dense story is bounded with a Show more button', async ({ page }) => {
  await openStory(page, 'viewers-timeline--dense');
  await expect(page.getByRole('listitem')).toHaveCount(60);
  await page.getByRole('button', { name: 'Show 60 more' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(120);
});
