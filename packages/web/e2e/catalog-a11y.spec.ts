import { expect } from '@playwright/test';
import { CHUNKS, inChunk, loadIndex, MODES, openStory, runAxe, stories, switchMode, THEMES, test, WIDTHS, withAxeRetry, withStoryPage } from './catalog';
import { chunkTestTimeout } from './timeouts';

// Every story of the built Storybook catalog, in a real Chromium, in 3 themes x 2 modes at 320, 768 and 1280 px,
// checked by axe-core including color contrast (which jsdom cannot measure). The story list is the catalog's
// index.json. Page-level rules (main landmark, h1, regions) do not apply to an isolated component.
const PAGE_RULES = ['landmark-one-main', 'page-has-heading-one', 'region'];

test('the catalog is enumerated from index.json: components, docs and a tagged negative control', async ({ request }) => {
  const all = await loadIndex(request);
  const titles = new Set(all.map((e) => e.title));
  for (const title of ['Aria/ActionButton', 'Aria/DataTable', 'Aria/Dialog', 'Docs/Platform availability', 'Kit/Badge', 'Charts/LineChart'])
    expect(titles.has(title), title).toBe(true);
  const negatives = all.filter((e) => e.tags?.includes('negative'));
  expect(negatives.map((e) => e.id)).toEqual(['docs-negative-control--unnamed-button']);
  expect(all.filter((e) => e.type === 'story' && !e.tags?.includes('negative') && !e.tags?.includes('bench')).length).toBeGreaterThanOrEqual(80);
});

// Themes and modes are attributes on <html> and no component reads them, so one load per story and width is checked in all
// six looks. The width changes what a component mounts, so every width gets its own load.
for (const width of WIDTHS) {
  for (let chunk = 0; chunk < CHUNKS; chunk++) {
    test(`axe finds no violations in any story: every theme, both modes, ${width}px [chunk ${chunk + 1}/${CHUNKS}]`, async ({ context, request }) => {
      const chunkStories = inChunk(await stories(request), chunk);
      test.setTimeout(chunkTestTimeout(chunkStories.length, THEMES.length * MODES.length));
      const failures: string[] = [];
      for (const s of chunkStories) {
        await withStoryPage(context, async (page) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width, height: 800 });
          // Not the defaults of the preview: a story that ignores the requested look never gets ready.
          await openStory(page, s.id, THEMES.at(-1), MODES.at(-1));
          for (const theme of THEMES) {
            for (const mode of MODES) {
              await test.step(`${s.id} ${theme} ${mode} ${width}px`, async () => {
                await switchMode(page, theme, mode);
                // The whole page, not #storybook-root: a modal story renders in a portal outside it.
                const result = await withAxeRetry(`${s.id} ${theme} ${mode} ${width}`, () => runAxe(page, { disableRules: PAGE_RULES }));
                for (const v of result.violations) {
                  if (v.impact === 'serious' || v.impact === 'critical') failures.push(`${s.id} [${theme} ${mode} ${width}px]: ${v.id} ${v.help} (${v.nodes.length})`);
                  else failures.push(`${s.id} [${theme} ${mode} ${width}px]: ${v.id} (${v.impact}) ${v.help} (${v.nodes.length})`);
                }
              });
            }
          }
        });
      }
      expect(failures).toEqual([]);
    });
  }
}

// The negative control, proven from inside the passing run: axe MUST report the unnamed control. The separate
// job (negative-control.spec.ts) proves the same thing the other way, by failing.
test('axe reports the negative control story (the gate can fail)', async ({ page }) => {
  await openStory(page, 'docs-negative-control--unnamed-button');
  const result = await withAxeRetry('negative', () => runAxe(page, { disableRules: PAGE_RULES }));
  const rule = result.violations.find((v) => v.id === 'button-name');
  expect(rule?.impact).toBe('critical');
});

test('runAxe catches violations across repeated runs on the same page and inside child iframes', async ({ page }) => {
  await page.setContent('<!doctype html><html lang="en"><head><title>Fixture</title></head><body><main><button id="ctrl">Save</button></main></body></html>');
  expect((await runAxe(page, { disableRules: PAGE_RULES })).violations).toEqual([]);
  await page.evaluate(() => {
    const button = document.getElementById('ctrl');
    if (button) button.textContent = '';
  });
  const second = await runAxe(page, { disableRules: PAGE_RULES });
  expect(second.violations.some((v) => v.id === 'button-name')).toBe(true);

  await page.setContent(
    '<!doctype html><html lang="en"><head><title>Framed</title></head><body><main><iframe title="nested" srcdoc="<!doctype html><html lang=en><head><title>Inner</title></head><body><button></button></body></html>"></iframe></main></body></html>',
  );
  await page.waitForFunction(() => Boolean(document.querySelector('iframe')?.contentDocument?.querySelector('button')));
  const framed = await runAxe(page, { disableRules: PAGE_RULES });
  expect(framed.violations.some((v) => v.id === 'button-name')).toBe(true);
});

// Screenshots for docs/prototype-evidence, taken only when EVIDENCE_DIR is set.
test('evidence screenshots', async ({ page }) => {
  test.skip(!process.env.EVIDENCE_DIR, 'set EVIDENCE_DIR to write screenshots');
  const shots: [string, string][] = [
    ['aria-datatable--sorted-by-duration', 'web-datatable'],
    ['aria-dialog--confirm', 'web-dialog'],
    ['aria-actionbutton--primary', 'web-button'],
  ];
  await page.setViewportSize({ width: 720, height: 420 });
  for (const [id, name] of shots) {
    await openStory(page, id);
    await page.screenshot({ path: `${process.env.EVIDENCE_DIR}/${name}.png` });
  }
});
