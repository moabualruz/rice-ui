import { expect, type Page, test } from '@playwright/test';
import { openStory } from './catalog';

// The data display specs in a real Chromium (ticket rice-ui-v1/18): a windowed table keeps aria-rowcount and reaches its
// last row, selection and the select-all box work from the keyboard and the pointer, a column resizes and the width lands in
// the view, the filter bar is a search landmark, and a saved view is stored and applied again.
const state = (page: Page) => page.getByLabel('State').textContent();

test.describe('DataTable', () => {
  test('Virtualized: 10,000 rows, aria-rowcount 10001, a handful of rows in the DOM, the last row is reachable by scrolling', async ({ page }) => {
    await openStory(page, 'aria-datatable--virtualized');
    const grid = page.getByRole('grid', { name: 'Ten thousand runs' });
    await expect(grid).toHaveAttribute('aria-rowcount', '10001');
    const rendered = await grid.getByRole('row').count();
    expect(rendered).toBeGreaterThan(5);
    expect(rendered).toBeLessThan(60);
    await expect(grid.getByRole('row').nth(1)).toHaveAttribute('aria-rowindex', '2');
    await grid.evaluate((el) => {
      let node: HTMLElement | null = el as HTMLElement;
      while (node && !(node.scrollHeight > node.clientHeight + 50)) node = node.parentElement;
      if (node) node.scrollTop = node.scrollHeight;
    });
    await expect(grid.getByRole('rowheader', { name: 'job-10000' })).toBeVisible();
    const last = grid.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'job-10000' }) });
    await expect(last).toHaveAttribute('aria-rowindex', '10001');
  });

  test('Virtualized: arrow keys move through rows that were not in the DOM', async ({ page }) => {
    await openStory(page, 'aria-datatable--virtualized');
    const grid = page.getByRole('grid', { name: 'Ten thousand runs' });
    await page.keyboard.press('Tab');
    expect(await grid.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown');
    const active = await page.evaluate(() => document.activeElement?.getAttribute('aria-rowindex'));
    expect(Number(active)).toBeGreaterThan(30);
  });

  test('Selectable: the select-all box selects every row, a row box toggles one, Space toggles the focused row', async ({ page }) => {
    await openStory(page, 'aria-datatable--selectable');
    const grid = page.getByRole('grid', { name: 'Pipeline runs' });
    // The checkbox input is visually hidden; the drawn box is the last span of its label.
    const all = grid.getByRole('columnheader').first().locator('label > span').last();
    await expect(page.getByLabel('State')).toContainText('selected 0');
    await all.click();
    await expect(page.getByLabel('State')).toContainText('selected 4');
    await all.click();
    await expect(page.getByLabel('State')).toContainText('selected 0');
    await grid.getByRole('row').nth(1).locator('label > span').last().click();
    await expect(page.getByLabel('State')).toContainText('selected 1');
    await expect(grid.getByRole('row').nth(1)).toHaveAttribute('aria-selected', 'true');
    await grid.getByRole('checkbox', { name: /select all/i }).focus();
    await page.keyboard.press('Space');
    await expect(page.getByLabel('State')).toContainText('selected 4');
  });

  test('Resizable: dragging a column edge changes its width and the width lands in the view', async ({ page }) => {
    await openStory(page, 'aria-datatable--resizable');
    const grid = page.getByRole('grid', { name: 'Pipeline runs' });
    const header = grid.getByRole('columnheader', { name: /Name/ });
    const before = (await header.boundingBox())?.width ?? 0;
    const box = await header.boundingBox();
    if (!box) throw new Error('no header');
    await page.mouse.move(box.x + box.width - 3, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 77, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    const after = (await header.boundingBox())?.width ?? 0;
    expect(after).toBeGreaterThan(before + 40);
    expect(await state(page)).toMatch(/widths \{"name":\d+/);
  });

  test('ColumnsHidden: the view hides a column and puts the others in its order', async ({ page }) => {
    await openStory(page, 'aria-datatable--columns-hidden');
    const grid = page.getByRole('grid', { name: 'Pipeline runs' });
    expect(await grid.getByRole('columnheader').allTextContents()).toEqual(['Duration (ms)', 'Name']);
  });

  test('StickyHeader: the header stays in view while the rows scroll', async ({ page }) => {
    await openStory(page, 'aria-datatable--sticky-header');
    const grid = page.getByRole('grid', { name: 'Pipeline runs' });
    const header = grid.getByRole('columnheader').first();
    const top = (await header.boundingBox())?.y ?? 0;
    await grid.evaluate((el) => {
      let node: HTMLElement | null = el as HTMLElement;
      while (node && !(node.scrollHeight > node.clientHeight + 50)) node = node.parentElement;
      if (node) node.scrollTop = 300;
    });
    await expect(header).toBeInViewport();
    expect(Math.abs(((await header.boundingBox())?.y ?? 0) - top)).toBeLessThan(2);
  });

  test('RowActions: action labels stay single-line and standard headers avoid horizontal clipping at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openStory(page, 'aria-datatable--row-actions');
    const grid = page.getByRole('grid', { name: 'Pipeline runs' });
    const actionsWrap = grid.getByRole('button', { name: 'Retry' }).first().locator('xpath=../..');
    expect(await actionsWrap.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('nowrap');
    const firstCell = grid.getByRole('gridcell').first();
    expect(await firstCell.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('nowrap');
    const durationHeader = grid.getByRole('columnheader', { name: 'Duration (ms)' });
    expect(await durationHeader.evaluate((el) => el.scrollWidth <= Math.ceil(el.getBoundingClientRect().width) + 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  });
});

test('FilterBar: a search landmark with a search field and the Columns panel', async ({ page }) => {
  await openStory(page, 'data-filterbar--default');
  await expect(page.getByRole('search', { name: 'Filter runs' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search' }).fill('lint');
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeVisible();
  await page.getByRole('button', { name: 'Columns' }).click();
  await expect(page.getByRole('dialog', { name: 'Visible columns' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Columns' })).toBeFocused();
});

test('SavedViewMenu: save the current view under a name, then it is listed and can be applied', async ({ page }) => {
  await openStory(page, 'data-savedviewmenu--default');
  await page.getByRole('button', { name: 'Views' }).click();
  const panel = page.getByRole('dialog', { name: 'Saved views' });
  await expect(panel.getByText('No saved views yet.')).toBeVisible();
  await panel.getByRole('textbox', { name: 'View name' }).fill('Slow lint');
  await panel.getByRole('button', { name: 'Save current view' }).click();
  await expect(panel.getByRole('button', { name: 'Apply Slow lint' })).toBeVisible();
  await panel.getByRole('button', { name: 'Apply Slow lint' }).click();
  await expect(panel).toBeHidden();
});
