import { expect, type Page, test } from '@playwright/test';

// Forced colors (Windows high contrast) and reduced motion, emulated in Chromium against the built catalog.
// The token CSS maps the focus ring, borders and status marks to system colors under forced-colors and zeroes
// the motion tokens under reduced motion; these specs show it on Button, Dialog and DataTable.

const story = (id: string) => `/iframe.html?id=${id}&viewMode=story&globals=theme:observatory;mode:dark`;

async function open(page: Page, id: string) {
  await page.goto(story(id));
  await page.waitForSelector('body.sb-show-main');
  await page.waitForLoadState('networkidle');
}

// systemColor resolves a CSS system color keyword to the rgb value the browser paints it with.
async function systemColor(page: Page, keyword: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = name;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, keyword);
}

// toMs reads a computed time (the browser serializes 150ms as .15s).
const toMs = (value: string) => (value.endsWith('ms') ? Number.parseFloat(value) : Number.parseFloat(value) * 1000);

const focusStyle = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const style = getComputedStyle(el);
    return { tag: el.tagName, role: el.getAttribute('role'), style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth), color: style.outlineColor };
  });

test.describe('forced colors', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
  });

  test('PageNavigation keeps selection visible when focus moves away', async ({ page }) => {
    await open(page, 'page-pagenavigation--default');
    const runs = page.getByRole('button', { name: 'Runs' });
    const logs = page.getByRole('button', { name: 'Logs' });
    await runs.press('ArrowRight');
    await expect(logs).toBeFocused();
    await expect(runs).toHaveAttribute('aria-pressed', 'true');
    await expect(runs).toHaveCSS('text-decoration-line', 'underline');
    await expect(logs).toHaveCSS('text-decoration-line', 'none');
  });

  test('CountRows keeps its bars when the browser replaces the palette', async ({ page }) => {
    await open(page, 'charts-countrows--default');
    await expect(page.getByRole('img', { name: 'Running: 8' }).locator('[data-fill]')).toHaveCSS('background-color', await systemColor(page, 'Highlight'));
  });

  test('the emulation is on and the shipped CSS maps the focus tokens to system colors', async ({ page }) => {
    await open(page, 'aria-actionbutton--primary');
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    const tokens = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return { focus: s.getPropertyValue('--focus').trim(), ring: s.getPropertyValue('--focus-ring').trim(), border: s.getPropertyValue('--border-strong').trim() };
    });
    expect(tokens).toEqual({ focus: 'Highlight', ring: 'Highlight', border: 'CanvasText' });
  });

  test('Button: a visible focus ring in a system color, and a real border instead of the dropped box-shadow', async ({ page }) => {
    await open(page, 'aria-actionbutton--primary');
    const button = page.getByRole('button').first();
    const box = await button.boundingBox();
    if (!box) throw new Error('the button has no box');
    const clip = { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: box.width + 16, height: box.height + 16 };
    const before = await page.screenshot({ clip });
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    const ring = await focusStyle(page);
    expect(ring.style).toBe('solid');
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.color).toBe(await systemColor(page, 'Highlight'));
    expect((await page.screenshot({ clip })).equals(before)).toBe(false);
    const border = await button.evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.borderTopStyle, width: Number.parseFloat(s.borderTopWidth) };
    });
    expect(border).toEqual({ style: 'solid', width: 1 });
  });

  test('Dialog: the focused control inside the open dialog has a visible focus ring', async ({ page }) => {
    await open(page, 'aria-dialog--confirm');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.keyboard.press('Tab');
    const ring = await focusStyle(page);
    expect(['BUTTON', 'DIV']).toContain(ring.tag);
    expect(await page.getByRole('alertdialog').evaluate((el) => el.contains(document.activeElement))).toBe(true);
    expect(ring.style).toBe('solid');
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.color).toBe(await systemColor(page, 'Highlight'));
    const border = await page
      .getByRole('alertdialog')
      .evaluate((el) => ({ style: getComputedStyle(el).borderTopStyle, width: Number.parseFloat(getComputedStyle(el).borderTopWidth) }));
    expect(border).toEqual({ style: 'solid', width: 1 });
  });

  test('DataTable: the focused header cell has a visible focus ring', async ({ page }) => {
    await open(page, 'aria-datatable--sorted-by-duration');
    await page.keyboard.press('Tab');
    const focused = await focusStyle(page);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).closest('table, [role="grid"]') !== null)).toBe(true);
    expect(focused.style).toBe('solid');
    expect(focused.width).toBeGreaterThanOrEqual(2);
    expect(focused.color).toBe(await systemColor(page, 'Highlight'));
  });
});

test('negative control: without forced colors the focus tokens keep the theme colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'none' });
  await open(page, 'aria-actionbutton--primary');
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(false);
  const focus = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--focus').trim());
  expect(focus).toMatch(/^oklch\(/);
  await page.keyboard.press('Tab');
  expect((await focusStyle(page)).color).not.toBe(await systemColor(page, 'Highlight'));
});

test.describe('reduced motion', () => {
  test('the motion tokens resolve to zero and a button transitions for zero seconds', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'aria-actionbutton--primary');
    const result = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const button = getComputedStyle(document.querySelector('button') as HTMLElement);
      return {
        fast: root.getPropertyValue('--dur-fast').trim(),
        base: root.getPropertyValue('--dur-base').trim(),
        drawer: root.getPropertyValue('--dur-drawer').trim(),
        transition: button.transitionDuration,
      };
    });
    expect([result.fast, result.base, result.drawer, result.transition].map(toMs)).toEqual([0, 0, 0, 0]);
  });

  test('without the preference the tokens keep their durations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, 'aria-actionbutton--primary');
    const fast = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dur-fast').trim());
    expect(toMs(fast)).toBe(150);
  });
});
