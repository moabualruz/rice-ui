import { expect, type Page, test } from '@playwright/test';
import { openStory } from './catalog';

// Keyboard specs for Button, Dialog and DataTable in a real Chromium: Tab order, Enter and Space, Escape and
// focus return, the dialog focus trap, arrow-key row navigation, sort by keyboard and no keyboard trap.
// Each spec runs at the desktop width and again at 640 CSS px with a device scale factor of 2, which is what a
// browser reports at 200 percent zoom on a 1280 px window (WCAG 1.4.4 and 1.4.10).
const SETUPS = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: '200 percent zoom', viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
];

// Firefox hands the focus to its own chrome when Tab leaves the last stop of a page, and then keeps reporting the old element as
// document.activeElement while document.hasFocus() is false; Chromium and WebKit put the focus on the body. Both are "focus left the
// document", which is what no keyboard trap means, so the specs accept either. Recorded in docs/platform-matrix.md.
const left = (page: Page, inside: () => Promise<boolean>) =>
  page
    .evaluate(() => !document.hasFocus() || document.activeElement === document.body || document.activeElement === document.documentElement)
    .then(async (gone) => gone || !(await inside()));

const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el ? (el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName) : null;
  });

for (const setup of SETUPS) {
  test.describe(`keyboard, ${setup.name}`, () => {
    test.use({ viewport: setup.viewport, deviceScaleFactor: setup.deviceScaleFactor });

    test('Button: Tab order skips the disabled button, Enter and Space activate, Shift+Tab goes back, Tab leaves (no trap)', async ({ page }) => {
      await openStory(page, 'aria-actionbutton--sequence');
      const count = page.getByLabel('Activations');
      await page.keyboard.press('Tab');
      expect(await focusedName(page)).toBe('First');
      await page.keyboard.press('Enter');
      await expect(count).toHaveText('1');
      await page.keyboard.press('Tab');
      expect(await focusedName(page)).toBe('Second');
      await page.keyboard.press('Space');
      await expect(count).toHaveText('2');
      await page.keyboard.press('Tab');
      expect(await focusedName(page)).toBe('Third');
      await page.keyboard.press('Shift+Tab');
      expect(await focusedName(page)).toBe('Second');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      // Past the last control focus has left the story: it is not trapped.
      expect(await left(page, () => page.locator('#storybook-root').evaluate((el) => el.contains(document.activeElement)))).toBe(true);
      // A pending button ignores the keys.
      await openStory(page, 'aria-actionbutton--pending');
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name: 'Saving' })).toHaveAttribute('aria-disabled', 'true');
    });

    test('Dialog: Enter opens, focus moves in and is trapped, Escape closes and focus returns to the trigger', async ({ page }) => {
      await openStory(page, 'aria-dialog--confirm');
      // The alertdialog story opens at once. Its focus is inside and Tab cycles within it.
      const dialog = page.getByRole('alertdialog', { name: 'Delete the item' });
      await expect(dialog).toBeVisible();
      const inside = () => dialog.evaluate((el) => el.contains(document.activeElement));
      expect(await inside()).toBe(true);
      const seen = new Set<string | null>();
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab');
        expect(await inside(), `Tab ${i + 1} stays inside`).toBe(true);
        seen.add(await focusedName(page));
      }
      expect([...seen].sort()).toEqual(expect.arrayContaining(['Cancel', 'Delete']));
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Shift+Tab');
        expect(await inside(), `Shift+Tab ${i + 1} stays inside`).toBe(true);
      }

      await openStory(page, 'aria-dialog--closed');
      await page.keyboard.press('Tab');
      const trigger = page.getByRole('button', { name: 'Open dialog' });
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Enter');
      const plain = page.getByRole('dialog', { name: 'Delete the item' });
      await expect(plain).toBeVisible();
      expect(await plain.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(plain).toBeHidden();
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Space');
      await expect(plain).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    });

    test('DataTable: arrows move between cells and rows, Enter and Space sort a column, Tab leaves the grid', async ({ page }) => {
      await openStory(page, 'aria-datatable--default');
      const grid = page.getByRole('grid', { name: 'Pipeline runs' });
      await page.keyboard.press('Tab');
      expect(await grid.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      const cell = () =>
        page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          return { role: el.getAttribute('role'), text: el.textContent?.trim().replace(/[^\p{L}\p{N} ()]/gu, '') ?? '' };
        });
      // Tab lands on the first body row (the header row is reached with the arrows), ArrowDown moves row to row,
      // ArrowRight enters the cells, ArrowUp climbs back to the column headers.
      expect(await cell()).toMatchObject({ role: 'row', text: 'buildsuccess420' });
      await page.keyboard.press('ArrowDown');
      expect(await cell()).toMatchObject({ role: 'row', text: 'lintdanger90' });
      await page.keyboard.press('ArrowRight');
      expect(await cell()).toMatchObject({ role: 'rowheader', text: 'lint' });
      await page.keyboard.press('ArrowRight');
      expect(await cell()).toMatchObject({ role: 'gridcell', text: 'danger' });
      await page.keyboard.press('ArrowUp');
      expect(await cell()).toMatchObject({ role: 'gridcell', text: 'success' });
      await page.keyboard.press('ArrowUp');
      expect(await cell()).toMatchObject({ role: 'columnheader', text: 'Status' });
      await page.keyboard.press('ArrowLeft');
      expect(await cell()).toMatchObject({ role: 'columnheader', text: 'Name' });

      // Sort by keyboard: Enter on the Name header sorts ascending, then descending; Space does the same.
      const name = grid.getByRole('columnheader', { name: /Name/ });
      await expect(name).toBeFocused();
      await expect(name).not.toHaveAttribute('aria-sort', 'ascending');
      await page.keyboard.press('Enter');
      await expect(name).toHaveAttribute('aria-sort', 'ascending');
      const firstRow = () => grid.getByRole('row').nth(1).getByRole('rowheader').textContent();
      expect(await firstRow()).toBe('build');
      await page.keyboard.press('Space');
      await expect(name).toHaveAttribute('aria-sort', 'descending');
      expect(await firstRow()).toBe('test');

      // No keyboard trap: Tab leaves the grid. A button is put after it, so the next stop exists in every engine (the grid is the
      // story's only stop, and Firefox wraps to it when nothing follows).
      await grid.evaluate((el) => {
        const probe = document.createElement('button');
        probe.id = 'after-grid';
        probe.tabIndex = 0;
        probe.textContent = 'After the grid';
        el.after(probe);
      });
      await page.keyboard.press('Tab');
      await expect(page.locator('#after-grid')).toBeFocused();
    });
  });
}
