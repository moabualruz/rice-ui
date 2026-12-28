import { expect, test } from '@playwright/test';
import { afterStory, openStory } from './catalog';

// Keyboard specs for the navigation shell and the command palette in a real Chromium (ticket rice-ui-v1/17): the skip link,
// focus on the page heading after a navigation, rail roving focus, the overlay rail on a narrow screen, the detail drawer trap,
// and the palette: open (button and Mod+K), type, arrows, Enter, Escape and focus return.

test.describe('AppShell', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the skip link is the first tab stop and moves focus to main', async ({ page }) => {
    await openStory(page, 'shell-appshell--default');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
  });

  test('the rail is one tab stop with roving arrows, and following a link focuses the new page heading and sets the title', async ({ page }) => {
    await openStory(page, 'shell-appshell--default');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    const current = nav.getByRole('link', { name: /Frontier/ });
    await expect(current).toHaveAttribute('aria-current', 'page');
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      if (await current.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(current).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(nav.getByRole('link', { name: /Items/ })).toBeFocused();
    await page.keyboard.press('End');
    await expect(nav.getByRole('link', { name: 'Sources' })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(current).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Items' })).toBeFocused();
    await expect(page).toHaveTitle('Items - Rice Observe');
    const next = await afterStory(page);
    // Tab from the rail leaves it: it is one stop, not a trap.
    await nav.getByRole('link', { name: /Items/ }).focus();
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
  });

  test('a layout of 320 px has no horizontal page scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openStory(page, 'shell-appshell--long-text');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe('AppShell on a narrow screen', () => {
  test.use({ viewport: { width: 500, height: 800 } });

  test('the rail opens from the toggle with focus inside, and Escape closes it and returns focus to the toggle', async ({ page }) => {
    await openStory(page, 'shell-appshell--default');
    const nav = page.locator('#rice-shell-rail');
    await expect(nav).toHaveAttribute('inert', '');
    const toggle = page.getByRole('button', { name: 'Open navigation' });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(nav).not.toHaveAttribute('inert', '');
    await expect(nav.getByRole('link', { name: /Frontier/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(nav).toHaveAttribute('inert', '');
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused();
  });
});

test.describe('detail drawer', () => {
  test.use({ viewport: { width: 1000, height: 800 } });

  test('below 1440 px the detail is a modal drawer: focus is trapped, Escape closes it and focus returns to its opener', async ({ page }) => {
    await openStory(page, 'shell-appshell--with-detail');
    const opener = page.getByRole('button', { name: 'Open details' });
    await opener.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Context packet' });
    await expect(drawer).toBeVisible();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      expect(await drawer.evaluate((el) => el.contains(document.activeElement)), `Tab ${i + 1} stays inside`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe('CommandPalette', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the button opens it with the input focused; type, arrows, Enter closes and focus returns to the opener', async ({ page }) => {
    await openStory(page, 'shell-commandpalette--closed');
    const opener = page.getByRole('button', { name: 'Open palette' });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Command palette' });
    await expect(dialog).toBeVisible();
    const input = dialog.getByRole('searchbox');
    await expect(input).toBeFocused();
    await page.keyboard.type('r');
    await expect(dialog.getByRole('status')).toContainText('results');
    const options = dialog.getByRole('option');
    const before = await options.count();
    expect(before).toBeGreaterThan(1);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(input).toBeFocused();
    const active = await input.getAttribute('aria-activedescendant');
    expect(active).toBeTruthy();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('Mod+K opens and closes it from anywhere, and Escape closes at once even with text typed', async ({ page }) => {
    await openStory(page, 'shell-commandpalette--closed');
    const dialog = page.getByRole('dialog', { name: 'Command palette' });
    await page.keyboard.press('ControlOrMeta+k');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('searchbox')).toBeFocused();
    await page.keyboard.type('front');
    await expect(dialog.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.keyboard.press('ControlOrMeta+k');
    await expect(dialog.getByRole('searchbox')).toHaveValue('');
    await page.keyboard.press('ControlOrMeta+k');
    await expect(dialog).toBeHidden();
  });

  test('a server search shows its rows after the local ones', async ({ page }) => {
    await openStory(page, 'shell-commandpalette--found-on-server');
    const dialog = page.getByRole('dialog', { name: 'Command palette' });
    const input = dialog.getByRole('searchbox');
    await expect(input).toBeFocused();
    await page.keyboard.type('zzzq');
    await expect(input).toHaveValue('zzzq');
    await expect(dialog.getByRole('option', { name: /Item about zzzq/ })).toBeVisible();
  });
});

// Text spacing (WCAG 1.4.12): with the letter and word spacing a reader sets, no part of the line is cut.
test('a status line with a long readout keeps every key hint in view, also with wide text spacing', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStory(page, 'shell-statusline--long-text');
  const hint = page.getByText('close', { exact: true });
  await expect(hint).toBeInViewport({ ratio: 1 });
  await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }' });
  await expect(hint).toBeInViewport({ ratio: 1 });
});
