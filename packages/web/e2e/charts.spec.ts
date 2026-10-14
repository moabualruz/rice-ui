import { expect, test } from '@playwright/test';
import { afterStory, openStory } from './catalog';

// Keyboard and reading specs for the charts in a real Chromium (ticket rice-ui-v1/20): the plot is one tab stop with arrow
// stepping, every step is named with its values, the table toggle swaps the drawing for a table, unknown readings read as
// unknown, and a 10,000 point series is thinned for drawing while the table and summary keep the full data.
test.use({ viewport: { width: 1280, height: 800 } });

test('LineChart: Tab reaches one step, arrows and Home and End move, each step is read with its values, and the toggle shows the table', async ({ page }) => {
  await openStory(page, 'charts-linechart--default');
  const next = await afterStory(page);
  const figure = page.getByRole('figure', { name: 'Runs per day' });
  await expect(figure).toContainText('Runs per day: 2 series, 7 points.');
  const steps = figure.getByRole('img', { name: /: Builds / });
  await expect(steps).toHaveCount(7);
  await page.getByRole('button', { name: 'View as table' }).focus();
  await page.keyboard.press('Tab');
  await expect(steps.first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(steps.nth(1)).toBeFocused();
  await expect(steps.nth(1)).toHaveAttribute('aria-label', 'Tue: Builds 18, Tests 28');
  await page.keyboard.press('End');
  await expect(steps.nth(6)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(steps.first()).toBeFocused();
  // One tab stop: Tab leaves the plot.
  await page.keyboard.press('Tab');
  await expect(next).toBeFocused();
  expect(await figure.evaluate((el) => el.querySelector('svg')?.contains(document.activeElement))).toBe(false);
  await page.getByRole('button', { name: 'View as table' }).click();
  const table = figure.getByRole('table', { name: 'Runs per day, data table' });
  await expect(table.getByRole('row')).toHaveCount(8);
  await expect(page.getByRole('button', { name: 'View as chart' })).toHaveAttribute('aria-pressed', 'true');
});

test('LineChart: an unknown reading is read as unknown and is Unknown in the table', async ({ page }) => {
  await openStory(page, 'charts-linechart--unknown-readings');
  const figure = page.getByRole('figure', { name: 'Latency with unreadings' });
  await expect(figure.getByRole('img', { name: /^Wed: Latency p50 unknown/ })).toBeAttached();
  await page.getByRole('button', { name: 'View as table' }).click();
  await expect(figure.getByRole('cell', { name: 'Unknown' }).first()).toBeVisible();
});

test('LineChart with bands: the bands are drawn and named in the legend with their ranges', async ({ page }) => {
  await openStory(page, 'charts-linechart--with-bands');
  const figure = page.getByRole('figure', { name: 'Disk use over a week' });
  await expect(figure.locator('[data-band]')).toHaveCount(3);
  await expect(figure).toContainText('Watch (70 to 85)');
});

test('LineChart: 10,000 points are thinned for drawing; the summary reads all of them and the table is capped with a note', async ({ page }) => {
  await openStory(page, 'charts-linechart--ten-thousand-points');
  const figure = page.getByRole('figure', { name: 'A long series, thinned for drawing' });
  await expect(figure).toContainText('10000 points');
  const steps = await figure.getByRole('img', { name: /: Signal / }).count();
  expect(steps).toBeLessThanOrEqual(400);
  expect(steps).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'View as table' }).click();
  await expect(figure.getByText('Showing the first 1000 of 10000 rows.')).toBeVisible();
});

test('BarChart: patterns tell the series apart, unknown is a question mark, arrows step the groups', async ({ page }) => {
  await openStory(page, 'charts-barchart--unknown-readings');
  const figure = page.getByRole('figure', { name: 'Runs with unreported days' });
  // one pattern for the second series in the plot and one in its legend swatch; the first series is solid
  await expect(figure.locator('pattern')).toHaveCount(2);
  await expect(figure.locator('[data-unknown]')).toHaveCount(3);
  const steps = figure.getByRole('img', { name: /: Passed / });
  await steps.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(steps.nth(1)).toBeFocused();
  await expect(steps.nth(1)).toHaveAttribute('aria-label', 'Tue: Passed unknown, Failed 1');
});

test('Histogram and StackedRatioBar: counts, the outside and unknown notes, and the unknown segment inside the whole', async ({ page }) => {
  await openStory(page, 'charts-histogram--with-unknown-and-outside');
  const hist = page.getByRole('figure', { name: 'Build time distribution' });
  await expect(hist).toContainText('1 outside the range.');
  await expect(hist).toContainText('2 unknown.');
  await openStory(page, 'charts-stackedratiobar--with-unknown');
  const bar = page.getByRole('figure', { name: 'Checks of the last run' });
  await expect(bar).toContainText('Unknown 10 (17%)');
  await expect(bar).toContainText('of 60');
});
