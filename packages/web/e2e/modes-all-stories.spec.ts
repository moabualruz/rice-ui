import { expect, type Page } from '@playwright/test';
import { CHUNKS, inChunk, openStory, stories, test, withStoryPage } from './catalog';
import { fewestStops } from './selection';
import { catalogBudgets } from './timeouts';

// The ticket 08 emulations over every story: reduced motion (nothing animates or transitions) and forced colors
// (every keyboard focus shows a solid outline in the Highlight system color). The per-component checks are in
// forced-colors.spec.ts; these loops make a new story covered with no spec edit.
const MAX_TABS = 12;

async function movingElements(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ms = (list: string) => list.split(',').map((v) => (v.trim().endsWith('ms') ? Number.parseFloat(v) : Number.parseFloat(v) * 1000));
    const found: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
      const c = getComputedStyle(el);
      const transition = c.transitionProperty !== 'none' && ms(c.transitionDuration).some((v) => v > 0);
      const animation = c.animationName !== 'none' && ms(c.animationDuration).some((v) => v > 0);
      if (transition || animation) found.push(`${el.tagName.toLowerCase()} transition ${c.transitionDuration} animation ${c.animationName} ${c.animationDuration}`);
    }
    for (const a of document.getAnimations())
      if (a.playState === 'running' && a.effect?.getTiming().duration !== 0) found.push(`running animation ${(a as CSSAnimation).animationName ?? a.id}`);
    return found;
  });
}

for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`reduced motion: no story has a transition, animation or running animation with a duration [chunk ${chunk + 1}/${CHUNKS}]`, async ({ context, request }) => {
    test.setTimeout(catalogBudgets.test);
    const failures: string[] = [];
    for (const s of inChunk(await stories(request), chunk)) {
      await withStoryPage(context, async (page) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openStory(page, s.id);
        for (const m of new Set(await movingElements(page))) failures.push(`${s.id}: ${m}`);
      });
    }
    expect(failures).toEqual([]);
  });

  test(`forced colors: every focus stop of every story shows a solid outline of at least 2 px in Highlight [chunk ${chunk + 1}/${CHUNKS}]`, async ({ context, request }) => {
    test.setTimeout(catalogBudgets.test);
    const failures: string[] = [];
    let stops = 0;
    for (const s of inChunk(await stories(request), chunk)) {
      await withStoryPage(context, async (page) => {
        await page.emulateMedia({ forcedColors: 'active' });
        await openStory(page, s.id);
        expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
        const want = await page.evaluate(() => {
          const probe = document.createElement('span');
          probe.style.color = 'Highlight';
          document.body.append(probe);
          const value = getComputedStyle(probe).color;
          probe.remove();
          return value;
        });
        const seen = new Set<string>();
        for (let i = 0; i < MAX_TABS; i++) {
          await page.keyboard.press('Tab');
          const stop = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement;
            if (!el || el === document.body) return null;
            const c = getComputedStyle(el);
            const path = `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''}:${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}`;
            return { path, style: c.outlineStyle, width: Number.parseFloat(c.outlineWidth), color: c.outlineColor };
          });
          if (!stop || seen.has(stop.path)) break;
          seen.add(stop.path);
          stops++;
          if (stop.style !== 'solid' || stop.width < 2 || stop.color !== want)
            failures.push(`${s.id}: ${stop.path} outline ${stop.style} ${stop.width}px ${stop.color} (want solid >=2px ${want})`);
        }
      });
    }
    expect(stops).toBeGreaterThanOrEqual(fewestStops());
    expect(failures).toEqual([]);
  });
}

test('negative control: without the reduced-motion preference the loading story animates, so the check can fail', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openStory(page, 'kit-skeleton--default');
  expect((await movingElements(page)).length).toBeGreaterThan(0);
});
