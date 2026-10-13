import { expect, type Page, test } from '@playwright/test';
import { openStory } from './catalog';

// Keyboard specs for the overlays in a real Chromium: open from the keyboard, focus inside, Escape and focus return,
// the focus trap of the drawer and the confirm dialog, menu movement and type-ahead, the tooltip on focus, and the
// toast region (the status is polite, the error assertive and persistent). Each spec runs at the desktop width and at 640 CSS px with a device scale factor of 2 (200 percent zoom).
const SETUPS = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: '200 percent zoom', viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
];

const inside = (page: Page, role: 'dialog' | 'alertdialog' | 'menu', name: string | RegExp) => page.getByRole(role, { name }).evaluate((el) => el.contains(document.activeElement));

for (const setup of SETUPS) {
  test.describe(`overlay keyboard, ${setup.name}`, () => {
    test.use({ viewport: setup.viewport, deviceScaleFactor: setup.deviceScaleFactor });

    test('Popover: Enter opens, focus moves in, Escape closes and returns to the trigger, an outside press closes', async ({ page }) => {
      await openStory(page, 'overlays-popover--closed');
      await page.keyboard.press('Tab');
      const trigger = page.getByRole('button', { name: 'Filters' });
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Enter');
      const panel = page.getByRole('dialog', { name: 'Filters' });
      await expect(panel).toBeVisible();
      expect(await inside(page, 'dialog', 'Filters')).toBe(true);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Space');
      await expect(panel).toBeVisible();
      await page.mouse.click(2, 2);
      await expect(panel).toBeHidden();
    });

    test('Menu: Enter opens on the first item, arrows move, typing jumps, Enter runs the item, Escape returns focus', async ({ page }) => {
      await openStory(page, 'overlays-menu--closed');
      await page.keyboard.press('Tab');
      const trigger = page.getByRole('button', { name: 'Actions' });
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Enter');
      const menu = page.getByRole('menu', { name: 'Actions' });
      await expect(menu).toBeVisible();
      await expect(page.getByRole('menuitem', { name: /^Open/ })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('menuitem', { name: 'Copy link' })).toBeFocused();
      // The disabled item is skipped.
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('menuitem', { name: 'Delete run' })).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Home');
      await expect(page.getByRole('menuitem', { name: /^Open/ })).toBeFocused();
      await page.keyboard.type('del');
      await expect(page.getByRole('menuitem', { name: 'Delete run' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test('Tooltip: keyboard focus shows the hint, Escape hides it and focus stays on the trigger', async ({ page }) => {
      await openStory(page, 'overlays-tooltip--default');
      await page.keyboard.press('Tab');
      const trigger = page.getByRole('button', { name: 'Retry' });
      await expect(trigger).toBeFocused();
      const tip = page.getByRole('tooltip');
      await expect(tip).toBeVisible();
      await expect(trigger).toHaveAccessibleDescription('Re-run the failed jobs');
      await page.keyboard.press('Escape');
      await expect(tip).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test('Drawer: focus is trapped, Escape closes and focus returns to the trigger', async ({ page }) => {
      await openStory(page, 'overlays-drawer--closed');
      await page.keyboard.press('Tab');
      const trigger = page.getByRole('button', { name: 'Open details' });
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Enter');
      const drawer = page.getByRole('dialog', { name: 'Run 4821' });
      await expect(drawer).toBeVisible();
      expect(await inside(page, 'dialog', 'Run 4821')).toBe(true);
      const names = new Set<string | null>();
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab');
        expect(await inside(page, 'dialog', 'Run 4821'), `Tab ${i + 1} stays inside`).toBe(true);
        names.add(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? null));
      }
      expect([...names]).toEqual(expect.arrayContaining(['Close', 'Done']));
      await page.keyboard.press('Shift+Tab');
      expect(await inside(page, 'dialog', 'Run 4821')).toBe(true);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test('ConfirmDialog: Cancel has the initial focus, focus is trapped, Escape cancels; the typed confirmation gates Confirm', async ({ page }) => {
      await openStory(page, 'overlays-confirmdialog--closed');
      await page.keyboard.press('Tab');
      const trigger = page.getByRole('button', { name: 'Delete generation' });
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('alertdialog', { name: 'Delete generation 42' });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab');
        expect(await inside(page, 'alertdialog', 'Delete generation 42'), `Tab ${i + 1} stays inside`).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();

      await openStory(page, 'overlays-confirmdialog--typed-confirmation');
      const confirm = page.getByRole('button', { name: 'Confirm' });
      await expect(confirm).toBeDisabled();
      await page.getByRole('textbox', { name: 'Type gen-42 to confirm' }).fill('gen-42');
      await expect(confirm).toBeEnabled();
    });

    for (const action of ['Confirm', 'Cancel']) {
      test(`ConfirmDialog: ${action} dismisses on pointer press and restores trigger focus`, async ({ page }) => {
        await openStory(page, 'overlays-confirmdialog--closed');
        const trigger = page.getByRole('button', { name: 'Delete generation' });
        await trigger.click();
        const dialog = page.getByRole('alertdialog', { name: 'Delete generation 42' });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: action, exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
      });
    }

    for (const story of ['async-parent', 'controlled']) {
      test(`ConfirmDialog: ${story} closes once despite parent updates`, async ({ page }) => {
        await openStory(page, `overlays-confirmdialog--${story}`);
        const trigger = page.getByRole('button', { name: 'Delete generation' });
        await trigger.click();
        const dialog = page.getByRole('alertdialog', { name: 'Delete generation 42' });
        await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByLabel('Confirmations')).toHaveText('1');
        if (story === 'async-parent') await expect(page.getByLabel('Revision')).toHaveText('2');
        await expect(dialog).toBeHidden();
        // A keyed replacement removes the original focus target. Focus return requires a stable trigger.
        if (story === 'controlled') await expect(trigger).toBeFocused();
        await trigger.click();
        await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByLabel('Confirmations')).toHaveText('1');
      });
    }

    for (const action of ['Cancel', 'Escape']) {
      test(`ConfirmDialog: ${action} clears typed authorization before reopening`, async ({ page }) => {
        await openStory(page, 'overlays-confirmdialog--typed-confirmation');
        const dialog = page.getByRole('alertdialog');
        await page.getByRole('textbox', { name: 'Type gen-42 to confirm' }).fill('gen-42');
        await expect(dialog.getByRole('button', { name: 'Confirm', exact: true })).toBeEnabled();
        if (action === 'Escape') await page.keyboard.press('Escape');
        else await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
        await expect(dialog).toBeHidden();
        await page.getByRole('button', { name: 'Delete generation' }).click();
        await expect(page.getByRole('textbox', { name: 'Type gen-42 to confirm' })).toHaveValue('');
        await expect(dialog.getByRole('button', { name: 'Confirm', exact: true })).toBeDisabled();
      });
    }

    test('Toast: a status is announced politely, an error stays until dismissed with the keyboard', async ({ page }) => {
      await openStory(page, 'overlays-toast--default');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const status = page.getByRole('status').filter({ hasText: 'Export ready' });
      await expect(status).toBeVisible();
      await expect(status).toHaveAttribute('aria-live', 'polite');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const alert = page.getByRole('alert').filter({ hasText: 'Export failed' });
      await expect(alert).toBeVisible();
      await expect(alert).toHaveAttribute('aria-live', 'assertive');
      const region = page.getByRole('region', { name: 'Notifications' });
      // Tab reaches the toasts and their Dismiss buttons in order; Enter on the focused Dismiss closes that toast.
      const failed = page.getByRole('alertdialog', { name: /Export failed/ });
      const dismiss = failed.getByRole('button', { name: 'Dismiss' });
      for (let i = 0; i < 6 && !(await dismiss.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
      await expect(dismiss).toBeFocused();
      expect(await region.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Enter');
      await expect(page.getByText('Export failed')).toBeHidden();
      await expect(page.getByRole('status').filter({ hasText: 'Export ready' })).toBeVisible();
    });
  });
}
