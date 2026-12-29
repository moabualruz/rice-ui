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

type Line = { owner: Element; floating: boolean; left: number; right: number; top: number; bottom: number };

// The lines of text that lie on each other, as "one" x "other". Text that a scroll region cuts off, that a closed section
// hides or that floats over the page on purpose does not count.
async function covered(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const lines: Line[] = [];
    for (const owner of Array.from(document.body.querySelectorAll('*'))) {
      const texts = Array.from(owner.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      if (texts.length === 0 || owner.closest('[inert], svg, select')) continue;
      if (!owner.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) continue;
      const clip = { left: -1e9, right: 1e9, top: -1e9, bottom: 1e9 };
      let floating = false;
      for (let el: Element | null = owner; el && el !== document.body; el = el.parentElement) {
        const style = getComputedStyle(el);
        if (['fixed', 'sticky', 'absolute'].includes(style.position)) floating = true;
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
        const box = el.getBoundingClientRect();
        clip.left = Math.max(clip.left, box.left);
        clip.right = Math.min(clip.right, box.right);
        clip.top = Math.max(clip.top, box.top);
        clip.bottom = Math.min(clip.bottom, box.bottom);
      }
      const range = document.createRange();
      for (const text of texts) {
        range.selectNodeContents(text);
        for (const box of Array.from(range.getClientRects())) {
          const line = { left: Math.max(box.left, clip.left), right: Math.min(box.right, clip.right), top: Math.max(box.top, clip.top), bottom: Math.min(box.bottom, clip.bottom) };
          if (line.right - line.left > 3 && line.bottom - line.top > 3) lines.push({ owner, floating, ...line });
        }
      }
    }
    const found = new Set<string>();
    const name = (el: Element) => `"${el.textContent?.trim().slice(0, 30)}"`;
    lines.forEach((a, i) => {
      for (const b of lines.slice(i + 1)) {
        if (a.owner === b.owner || a.floating !== b.floating) continue;
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (width > 4 && height > 6) found.add(`${name(a.owner)} x ${name(b.owner)}`);
      }
    });
    return Array.from(found).slice(0, 5);
  });
}

// What a reader may set without losing anything (WCAG 1.4.12).
const SPACING = '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important } p { margin-bottom: 2em !important }';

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
            for (const text of await covered(page)) failures.push(`${s.id}: text lies on text: ${text}`);
            // The same page mirrored, as docs/i18n.md promises: only the direction changes, so this costs no second load.
            await page.evaluate(() => {
              document.documentElement.dir = document.documentElement.dir === 'rtl' ? 'ltr' : 'rtl';
            });
            if ((await measure(page)).page) failures.push(`${s.id}: the page scrolls horizontally when it is mirrored`);
            await page.addStyleTag({ content: SPACING });
            if ((await measure(page)).page) failures.push(`${s.id}: the page scrolls horizontally with wide text spacing`);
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

test('the check can fail: text that lies on other text is reported', async ({ page }) => {
  await page.goto('about:blank');
  await page.setContent('<p style="margin:0">first line</p><p style="margin:-14px 0 0">second line</p>');
  expect(await covered(page)).toEqual(['"first line" x "second line"']);
  await page.setContent('<p>first line</p><p>second line</p><details><summary>more</summary><p>hidden</p></details><p>after</p>');
  expect(await covered(page)).toEqual([]);
});
