import { expect, type Page } from '@playwright/test';
import { CHUNKS, inChunk, openStory, stories, test, withStoryPage } from './catalog';
import { catalogBudgets } from './timeouts';

// Reflow and zoom (WCAG 1.4.10 and 1.4.4) over every story: at 320 CSS px, and at 640 CSS px with a device scale
// factor of 2 (what a browser reports at 200 percent zoom on a 1280 px window), the page has no horizontal
// scroll. Content wider than the viewport must sit inside a scroll region that has an accessible name and a
// keyboard stop, so a keyboard user can scroll it and a screen reader user hears what it is.
type Overflow = { page: boolean; unlabelled: string[] };

async function measure(page: Page): Promise<Overflow> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const unlabelled: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
      const style = getComputedStyle(el);
      if (!['auto', 'scroll'].includes(style.overflowX) || el.scrollWidth <= el.clientWidth + 1) continue;
      const named = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby');
      const stop = el.tabIndex >= 0 || el.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])') !== null;
      if (!named || !stop) unlabelled.push(`${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''} (named ${named}, keyboard stop ${stop})`);
    }
    return { page: doc.scrollWidth > doc.clientWidth + 1, unlabelled };
  });
}

const SETUPS = [
  { name: '320 px', viewport: { width: 320, height: 640 }, deviceScaleFactor: 1 },
  { name: '200 percent zoom (640 px at 2x)', viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
];

for (const setup of SETUPS) {
  test.describe(`reflow at ${setup.name}`, () => {
    test.use({ viewport: setup.viewport, deviceScaleFactor: setup.deviceScaleFactor });

    for (let chunk = 0; chunk < CHUNKS; chunk++) {
      test(`no story scrolls the page horizontally and every scroll region is named and reachable [chunk ${chunk + 1}/${CHUNKS}]`, async ({ context, request }) => {
        test.setTimeout(catalogBudgets.test);
        const failures: string[] = [];
        for (const s of inChunk(await stories(request), chunk)) {
          await withStoryPage(context, async (page) => {
            await openStory(page, s.id);
            const result = await measure(page);
            if (result.page) failures.push(`${s.id}: the page scrolls horizontally`);
            for (const u of result.unlabelled) failures.push(`${s.id}: scroll region without a name or keyboard stop: ${u}`);
            // The same page mirrored, as docs/i18n.md promises: only the direction changes, so this costs no second load.
            await page.evaluate(() => {
              document.documentElement.dir = document.documentElement.dir === 'rtl' ? 'ltr' : 'rtl';
            });
            if ((await measure(page)).page) failures.push(`${s.id}: the page scrolls horizontally when it is mirrored`);
          });
        }
        expect(failures).toEqual([]);
      });
    }
  });
}

test('the check can fail: an unnamed, unreachable scroll region is reported', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('about:blank');
  await page.setContent('<div style="overflow-x:auto;width:100px"><div style="width:500px">wide</div></div>');
  expect((await measure(page)).unlabelled).toHaveLength(1);
  await page.setContent('<section aria-label="Wide" tabindex="0" style="overflow-x:auto;width:100px"><div style="width:500px">wide</div></section>');
  expect((await measure(page)).unlabelled).toEqual([]);
});
