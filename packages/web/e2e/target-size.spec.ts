import { expect, test } from '@playwright/test';
import { CHUNKS, inChunk, openStory, stories } from './catalog';

// WCAG 2.2 success criterion 2.5.8 (Target Size, Minimum, AA): a pointer target is at least 24 by 24 CSS px,
// unless it is an inline link or sits in a sentence. Measured on every focus stop of every story, at a phone
// width where layouts are tightest.
const MIN = 24;
const MAX_TABS = 16;

for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`every focus stop of every story is at least 24 by 24 CSS px [chunk ${chunk + 1}/${CHUNKS}]`, async ({ page, request }) => {
    test.setTimeout(120_000);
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
          };
        });
        if (!stop || seen.has(stop.path)) break;
        seen.add(stop.path);
        stops++;
        if (stop.width < MIN || stop.height < MIN) failures.push(`${s.id}: ${stop.path} is ${Math.round(stop.width)} by ${Math.round(stop.height)}`);
      }
    }
    expect(stops).toBeGreaterThan(10);
    expect(failures).toEqual([]);
  });
}

test('the check can fail: a 10 px control is reported', async ({ page }) => {
  await page.setContent('<button style="width:10px;height:10px;padding:0">x</button>');
  await page.keyboard.press('Tab');
  const box = await page.evaluate(() => (document.activeElement as HTMLElement).getBoundingClientRect().width);
  expect(box).toBeLessThan(MIN);
});
