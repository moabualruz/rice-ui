import { expect, type Locator, type Page, test } from '@playwright/test';
import { luminance, type Rgb, ratio } from '../../tokens/src/contrast.ts';
import { staticCss } from '../../tokens/src/static-css.ts';
import type { StaticSkin } from '../../tokens/src/static-skins.ts';

// The static skins have no component in this catalog, so a page with the rules their sites use measures them: the colors
// the browser paints for text, a link and a filled button at rest, hovered, pressed and focused, on every surface.
const SURFACES = ['bg', 'bg-elev', 'surface', 'surface-raised', 'accent-quiet'];
const TEXT = ['fg', 'fg-muted', 'fg-subtle'];

const RULES = `
section { padding: 12px; }
a { color: var(--link); }
a:hover { color: var(--link-hover); }
button { background: var(--action); color: var(--on-action); border: 0; padding: 8px; }
button:hover { background: var(--action-hover); }
button:active { background: var(--action-pressed); }
button:disabled { background: var(--disabled-bg); color: var(--disabled-fg); }`;

function markup(skin: StaticSkin, mode?: string) {
  const text = TEXT.map((role) => `<p class="${role}" style="color: var(--${role})">Text</p>`).join('');
  const controls = '<a href="#top">Link</a> <button type="button">Action</button> <button type="button" disabled>Off</button>';
  const sections = SURFACES.map((surface) => `<section id="${surface}" style="background: var(--${surface})">${text}${controls}</section>`).join('');
  const root = mode ? `<html lang="en" data-mode="${mode}">` : '<html lang="en">';
  return `<!doctype html>${root}<head><title>${skin}</title><style>${staticCss(skin)}${RULES}</style></head><body>${sections}</body></html>`;
}

// Reads a computed color through a canvas pixel, so oklch() and hsl() arrive as the sRGB bytes that are painted.
const paint = (target: Locator, property: 'color' | 'backgroundColor' | 'outlineColor') =>
  target.evaluate((element, name) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no canvas');
    context.fillStyle = getComputedStyle(element)[name];
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    if (a !== 255) throw new Error(`${name} is translucent`);
    return { r, g, b };
  }, property);

async function measure(page: Page, mode: 'light' | 'dark') {
  const found: Record<string, number> = {};
  // Two equal sets of ratios would not show a sheet that paints the same mode twice.
  const canvas = luminance(await paint(page.locator('#bg'), 'backgroundColor'));
  expect(canvas < 0.05 ? 'dark' : canvas > 0.8 ? 'light' : canvas).toBe(mode);
  const add = (name: string, minimum: number, a: Rgb, b: Rgb) => {
    found[name] = Math.round(ratio(a, b) * 100) / 100;
    expect.soft(ratio(a, b), name).toBeGreaterThanOrEqual(minimum);
  };
  for (const surface of SURFACES) {
    const section = page.locator(`#${surface}`);
    const behind = await paint(section, 'backgroundColor');
    const link = section.locator('a');
    const button = section.locator('button').first();
    const off = section.locator('button').last();
    const fill = async (state: string) => {
      const face = await paint(button, 'backgroundColor');
      add(`button ${state} label on ${surface}`, 4.5, await paint(button, 'color'), face);
      add(`button ${state} fill on ${surface}`, 3, face, behind);
      return JSON.stringify(face);
    };

    await page.mouse.move(0, 0);
    for (const role of TEXT) add(`${role} on ${surface}`, 4.5, await paint(section.locator(`.${role}`), 'color'), behind);
    add(`link on ${surface}`, 4.5, await paint(link, 'color'), behind);
    add(`disabled label on ${surface}`, 4.5, await paint(off, 'color'), await paint(off, 'backgroundColor'));
    const rest = await fill('rest');
    for (const [name, target] of [
      ['link', link],
      ['button', button],
    ] as const) {
      await target.focus();
      await expect(target).toHaveCSS('outline-style', 'solid');
      await expect(target).toHaveCSS('outline-width', '2px');
      add(`${name} focus ring on ${surface}`, 3, await paint(target, 'outlineColor'), behind);
    }
    await link.hover();
    add(`link hover on ${surface}`, 4.5, await paint(link, 'color'), behind);
    await button.hover();
    const hovered = await fill('hover');
    await page.mouse.down();
    expect(await button.evaluate((element) => element.matches(':active'))).toBe(true);
    const pressed = await fill('pressed');
    await page.mouse.up();
    expect(new Set([rest, hovered, pressed]).size, `three button faces on ${surface}`).toBe(3);
  }
  return found;
}

for (const skin of ['aurora', 'docs-aqua', 'atlas', 'graphite'] as const) {
  for (const mode of ['light', 'dark'] as const) {
    test(`static skin ${skin} keeps its contrast in ${mode}`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: mode });
      await page.setContent(markup(skin));
      const followed = await measure(page, mode);
      // An explicit mode wins over the opposite preference of the system.
      await page.emulateMedia({ colorScheme: mode === 'light' ? 'dark' : 'light' });
      await page.setContent(markup(skin, mode));
      expect(await measure(page, mode)).toEqual(followed);
      await testInfo.attach('contrast', { body: JSON.stringify(followed), contentType: 'application/json' });
    });
  }
}
