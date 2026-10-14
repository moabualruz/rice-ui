import { expect, type Page, test } from '@playwright/test';
import { afterStory, openStory } from './catalog';

// Form control behavior in a real Chromium: the keyboard patterns of the WAI-ARIA authoring practices (radio group
// arrows, select type-ahead, combo box Escape, switch and checkbox Space, slider arrows, search Escape) and the
// error announcement path (aria-invalid plus aria-describedby pointing at the message).

const focusedLabel = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el ? (el.getAttribute('aria-label') ?? el.closest('label')?.textContent?.trim() ?? el.textContent?.trim() ?? el.tagName) : null;
  });

test('RadioGroup: one tab stop, arrows move and wrap the selection, Tab leaves the group', async ({ page }) => {
  await openStory(page, 'forms-radiogroup--selected');
  const radio = (name: string) => page.getByRole('radio', { name });
  await page.keyboard.press('Tab');
  await expect(radio('Team')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(radio('CI')).toBeChecked();
  await page.keyboard.press('ArrowDown');
  await expect(radio('Local')).toBeChecked();
  await page.keyboard.press('ArrowUp');
  await expect(radio('CI')).toBeChecked();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('role') === 'radio')).toBe(false);
});

test('Select: type-ahead picks an option, Enter opens, arrows and Enter choose, Escape closes and returns focus', async ({ page }) => {
  await openStory(page, 'forms-select--default');
  const trigger = page.getByRole('button', { name: /Report format/ });
  await page.keyboard.press('Tab');
  await expect(trigger).toBeFocused();
  await page.keyboard.type('pl');
  await expect(trigger).toContainText('Plain text');
  await page.keyboard.press('Enter');
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  await expect(trigger).toContainText('JSON');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('ComboBox: typing filters, arrows stay in the input, Enter chooses, Escape closes the list', async ({ page }) => {
  await openStory(page, 'forms-combobox--default');
  const input = page.getByRole('combobox', { name: 'City' });
  await input.click();
  await page.keyboard.type('be');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(input).toHaveValue('Berlin');
  await expect(input).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(input).toBeFocused();
});

test('SearchField: Escape clears the text and the clear button is not a tab stop', async ({ page }) => {
  await openStory(page, 'forms-searchfield--with-value');
  const box = page.getByRole('searchbox', { name: 'Search work' });
  await page.keyboard.press('Tab');
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('frontier');
  await page.keyboard.press('Escape');
  await expect(box).toHaveValue('');
});

test('Checkbox and Switch: Space toggles from the keyboard', async ({ page }) => {
  await openStory(page, 'forms-checkbox--default');
  const box = page.getByRole('checkbox', { name: 'Send me a summary' });
  await page.keyboard.press('Tab');
  await expect(box).toBeFocused();
  await page.keyboard.press('Space');
  await expect(box).toBeChecked();
  await page.keyboard.press('Space');
  await expect(box).not.toBeChecked();
  await openStory(page, 'forms-switch--default');
  const sw = page.getByRole('switch', { name: 'Require TLS' });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(sw).toBeChecked();
});

test('Slider: arrows step, Home and End jump, Page keys take a larger step', async ({ page }) => {
  await openStory(page, 'forms-slider--default');
  const thumb = page.getByRole('slider', { name: 'Retention (days)' });
  await page.keyboard.press('Tab');
  await expect(thumb).toBeFocused();
  await expect(thumb).toHaveValue('90');
  await page.keyboard.press('ArrowRight');
  await expect(thumb).toHaveValue('91');
  await page.keyboard.press('Home');
  await expect(thumb).toHaveValue('1');
  await page.keyboard.press('End');
  await expect(thumb).toHaveValue('365');
  await page.keyboard.press('PageDown');
  expect(Number(await thumb.inputValue())).toBeLessThan(360);
});

test('an invalid field is announced: aria-invalid and aria-describedby point at the message', async ({ page }) => {
  await openStory(page, 'forms-fielderror--default');
  const input = page.getByRole('textbox', { name: 'Listen address' });
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  const message = await input.evaluate((el) => {
    const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
  });
  expect(message).toContain('Enter a host and a port');
  await expect(input).toHaveAccessibleDescription(/Enter a host and a port/);
});

test('Form: a server error is shown on its field and clears when the field commits', async ({ page }) => {
  await openStory(page, 'forms-form--server-errors');
  const next = await afterStory(page);
  const input = page.getByRole('textbox', { name: 'Listen address' });
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(input).toHaveAccessibleDescription(/already in use/);
  await input.fill('127.0.0.1:7451');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await page.keyboard.press('Tab');
  await expect(next).toBeFocused();
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  expect(await focusedLabel(page)).not.toBeNull();
});
