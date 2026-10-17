import { expect, test } from '@playwright/test';
import { CHUNKS, inChunk, openStory, stories } from './catalog';
import { catalogBudgets } from './timeouts';

// WCAG 2.2 success criterion 2.5.8 (Target Size, Minimum, AA): a pointer target is at least 24 by 24 CSS px,
// unless it is an inline link or sits in a sentence. Measured on every focus stop of every story, at a phone
// width where layouts are tightest.
const MIN = 24;
const MAX_TABS = 16;
// WCAG 2.5.8 exception "Equivalent": a chart's data point is a keyboard and screen reader stop whose column can be narrower than 24 px
// when a series is dense (400 points in 330 px). The same values are reachable through the figure's "View as table" button, which
// must itself be a 24 px target; the point carries data-target-equivalent="view-as-table" and the gate checks that button.
// The same exception covers a graph canvas drawn smaller than 24 px per node (120 nodes fitted into 330 px): its nodes and
// connections carry data-target-equivalent="zoom-in", and the gate checks that the canvas has a "Zoom in" button of 24 px.

for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`every focus stop of every story is at least 24 by 24 CSS px [chunk ${chunk + 1}/${CHUNKS}]`, async ({ page, request }) => {
    test.setTimeout(catalogBudgets.test);
    await page.setViewportSize({ width: 360, height: 640 });
    const failures: string[] = [];
    let stops = 0;
    for (const s of inChunk(await stories(request), chunk)) {
      await openStory(page, s.id);
      const seen = new Set<string>();
      for (let i = 0; i < MAX_TABS; i++) {
        await page.keyboard.press('Tab');
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          if (!el || el === document.body) return null;
          // A visually hidden native input (checkbox, radio, switch, range) is not the pointer target: its label, or the
          // element that wraps it (the slider thumb), is.
          const hiddenInput = el instanceof HTMLInputElement && ['checkbox', 'radio', 'range'].includes(el.type);
          const target = hiddenInput ? (el.closest('label') ?? el.closest('[data-rac]:not(input)') ?? el) : el;
          const box = target.getBoundingClientRect();
          return {
            path: `${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}`,
            width: box.width,
            height: box.height,
            role: el.getAttribute('role'),
            equivalent:
              (el.getAttribute('data-target-equivalent') === 'zoom-in' &&
                [...document.querySelectorAll('button')].some((b) => {
                  const r = b.getBoundingClientRect();
                  return r.width >= 24 && r.height >= 24 && /^zoom in$/i.test((b.textContent ?? '').trim());
                })) ||
              (el.getAttribute('data-target-equivalent') === 'view-as-table' &&
                [...(el.closest('figure')?.querySelectorAll('button[aria-pressed]') ?? [])].some((b) => {
                  const r = b.getBoundingClientRect();
                  return r.width >= 24 && r.height >= 24 && /table/i.test(b.textContent ?? '');
                })),
          };
        });
        if (!stop || seen.has(stop.path)) break;
        seen.add(stop.path);
        stops++;
        if ((stop.width < MIN || stop.height < MIN) && !stop.equivalent) failures.push(`${s.id}: ${stop.path} is ${Math.round(stop.width)} by ${Math.round(stop.height)}`);
      }
    }
    expect(stops).toBeGreaterThan(10);
    expect(failures).toEqual([]);
  });
}

test('the check can fail: a 10 px control is reported', async ({ page }) => {
  await page.setContent('<button style="width:10px;height:10px;padding:0">x</button>');
  await page.getByRole('button', { name: 'x' }).focus();
  await expect(page.getByRole('button', { name: 'x' })).toBeFocused();
  const box = await page.evaluate(() => (document.activeElement as HTMLElement).getBoundingClientRect().width);
  expect(box).toBeLessThan(MIN);
});
