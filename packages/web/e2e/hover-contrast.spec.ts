import { expect, type Locator, type Page } from '@playwright/test';
import { CHUNKS, inChunk, MODES, openStory, runAxe, stories, switchMode, THEMES, test, withAxeRetry, withStoryPage } from './catalog';
import { chunkTestTimeout } from './timeouts';

// Contrast with the pointer over the control. A button keeps its text color on a hover face; a webview whose pointer
// rests on the first control (the Windows WebView2 run did) measures that face, so the gate must too. Every story that
// has a button, a link or a switch is measured with the mouse on its first focusable element, in 3 themes and 2 modes.
// hover puts the pointer on the middle of the element (a plain mouse move: the actionability wait of locator.hover would
// stall on a story whose first control sits under a transparent layer).
async function hover(page: Page, target: Locator) {
  const box = await target.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

// HOVER_STORIES (a regular expression on the story id) narrows the run, to show the check failing on one story.
const only = process.env.HOVER_STORIES ? new RegExp(process.env.HOVER_STORIES) : undefined;
for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`color contrast holds on the hover face of the first control of every story [chunk ${chunk + 1}/${CHUNKS}]`, async ({ context, request }) => {
    const chunkStories = inChunk(await stories(request), chunk);
    test.setTimeout(chunkTestTimeout(chunkStories.length));
    const failures: string[] = [];
    for (const s of chunkStories) {
      if (only && !only.test(s.id)) continue;
      await withStoryPage(context, async (page) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openStory(page, s.id, THEMES.at(-1), MODES.at(-1));
        const target = page.locator('#storybook-root').locator('button:not([disabled]), a[href], [role="switch"], [role="checkbox"], [role="radio"]').first();
        if ((await target.count()) === 0) return;
        await hover(page, target);
        for (const theme of THEMES) {
          for (const mode of MODES) {
            await switchMode(page, theme, mode);
            await hover(page, target);
            const result = await withAxeRetry(`hover ${s.id} ${theme} ${mode}`, () => runAxe(page, { withRules: ['color-contrast'] }));
            for (const v of result.violations) failures.push(`${s.id} [${theme} ${mode}] hovered: ${v.id} (${v.nodes.length})`);
            if (s.id === 'kit-button--primary') {
              await page.mouse.down();
              try {
                await expect(target).toHaveJSProperty('disabled', false);
                expect(await target.evaluate((button) => button.matches(':active'))).toBe(true);
                const pressed = await withAxeRetry(`pressed ${s.id} ${theme} ${mode}`, () => runAxe(page, { withRules: ['color-contrast'] }));
                for (const v of pressed.violations) failures.push(`${s.id} [${theme} ${mode}] pressed: ${v.id} (${v.nodes.length})`);
              } finally {
                await page.mouse.up();
              }
            }
          }
        }
      });
    }
    expect(failures).toEqual([]);
  });
}
