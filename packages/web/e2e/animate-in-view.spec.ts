import { expect, test } from '@playwright/test';

import { openStory } from './catalog';

// AnimateInView promises immediate display without motion: under reduced motion its content must be visible on the
// very first frame, before any effect runs. An init script records the computed opacity of every AnimateInView element
// the moment React inserts it, so a hidden first frame is caught even if an effect fixes it a moment later.
test('reduced motion: every AnimateInView item is visible on its first frame (Dense story, staggered)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __firstFrame: string[] }).__firstFrame = seen;
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          for (const el of [node, ...node.querySelectorAll<HTMLElement>('[data-state]')])
            if (el.hasAttribute('data-motion')) seen.push(`${el.textContent?.trim()}:${getComputedStyle(el).opacity}:${el.dataset.state}`);
        }
    }).observe(document, { childList: true, subtree: true });
  });
  await openStory(page, 'layout-animateinview--dense');
  const first = await page.evaluate(() => (window as unknown as { __firstFrame: string[] }).__firstFrame);
  expect(first.length).toBeGreaterThanOrEqual(20);
  expect(first.filter((entry) => !entry.endsWith(':1:shown'))).toEqual([]);
});
