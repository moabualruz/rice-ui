import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import axe from 'axe-core';
import { CHUNKS, inChunk, loadIndex, MODES, openStory, PAGE_RULES, runAxe, stories, switchMode, THEMES, test, WIDTHS, withAxeRetry, withStoryPage } from './catalog';
import { chunkTestTimeout } from './timeouts';

// Every story of the built Storybook catalog, in a real Chromium, in 3 themes x 2 modes at 320, 768 and 1280 px,
// checked by axe-core including color contrast (which jsdom cannot measure). The story list is the catalog's
// index.json.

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

test('runAxe matches AxeBuilder violation ids and targets across stories, repeated runs and child iframes', async ({ page }) => {
  const summarize = (violations: { id: string; nodes: { target: unknown }[] }[]) =>
    violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => JSON.stringify(n.target)).sort() })).sort((a, b) => a.id.localeCompare(b.id));

  // 1. Real negative-control story from the built catalog.
  await openStory(page, 'docs-negative-control--unnamed-button');
  const negFast = summarize((await runAxe(page, { disableRules: PAGE_RULES })).violations);
  const negRef = summarize((await withAxeRetry('parity-neg', () => new AxeBuilder({ page, axeSource: axe.source }).disableRules([...PAGE_RULES]).analyze())).violations);
  expect(negFast).toEqual(negRef);
  expect(negFast.some((v) => v.id === 'button-name')).toBe(true);

  // 2. Real catalog story with injected multi-rule violations (contrast, label, button-name, ARIA) and second look after switchMode.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page, 'aria-actionbutton--primary', THEMES[0], MODES[0]);
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'parity-violations';
    box.innerHTML =
      '<button id="bad-btn"></button><input id="bad-input" type="text"><p id="bad-contrast" style="background:#ffffff;color:#eeeeee">Low contrast</p><div id="bad-role" role="not-a-real-role">x</div>';
    document.querySelector('#storybook-root')?.append(box);
  });
  // Simulate Storybook's addon-a11y pre-populating and configuring window.axe with rules disabled: runAxe must
  // isolate its own instance under window.__riceAxe and still report every violation (Storybook itself may also
  // lazily overwrite window.axe in the background, so exact window.axe preservation is asserted below on a static page).
  await page.evaluate(axe.source);
  await page.evaluate(() => {
    const foreign = (window as unknown as { axe: typeof axe }).axe;
    foreign.configure({
      rules: [
        { id: 'color-contrast', enabled: false },
        { id: 'button-name', enabled: false },
      ],
    });
    (window as unknown as { __foreignAxe?: unknown }).__foreignAxe = foreign;
  });
  const fullFast = summarize((await runAxe(page, { disableRules: PAGE_RULES })).violations);
  const isolatedOnStory = await page.evaluate(() => {
    const w = window as unknown as { axe?: unknown; __foreignAxe?: unknown; __riceAxe?: unknown };
    return Boolean(w.__riceAxe) && w.__riceAxe !== w.__foreignAxe && w.__riceAxe !== w.axe;
  });
  expect(isolatedOnStory).toBe(true);
  const fullRef = summarize((await withAxeRetry('parity-full', () => new AxeBuilder({ page, axeSource: axe.source }).disableRules([...PAGE_RULES]).analyze())).violations);
  expect(fullFast).toEqual(fullRef);
  for (const id of ['aria-roles', 'button-name', 'color-contrast', 'label'])
    expect(
      fullFast.some((v) => v.id === id),
      id,
    ).toBe(true);

  // Repeat on the same page after switchMode (window.__riceAxe already injected) for both full rules and withRules(['color-contrast']).
  await switchMode(page, THEMES[1], MODES[1]);
  const repeatFast = summarize((await runAxe(page, { disableRules: PAGE_RULES })).violations);
  const repeatRef = summarize((await withAxeRetry('parity-repeat', () => new AxeBuilder({ page, axeSource: axe.source }).disableRules([...PAGE_RULES]).analyze())).violations);
  expect(repeatFast).toEqual(repeatRef);

  const contrastFast = summarize((await runAxe(page, { withRules: ['color-contrast'] })).violations);
  const contrastRef = summarize((await withAxeRetry('parity-contrast', () => new AxeBuilder({ page, axeSource: axe.source }).withRules(['color-contrast']).analyze())).violations);
  expect(contrastFast).toEqual(contrastRef);
  expect(contrastFast.map((v) => v.id)).toEqual(['color-contrast']);

  // 3. Fresh static single-frame window: prove PRIVATE_AXE_LOADER runs on a clean window (no __riceAxe yet)
  // and preserves a pre-existing window.axe verbatim across injection and execution.
  await page.goto('about:blank');
  await page.setContent('<!doctype html><html lang="en"><head><title>Isolated</title></head><body><main><button></button></main></body></html>');
  const freshBeforeLoad = await page.evaluate(() => (window as unknown as { __riceAxe?: unknown }).__riceAxe === undefined);
  expect(freshBeforeLoad).toBe(true);
  await page.evaluate(axe.source);
  await page.evaluate(() => {
    const foreign = (window as unknown as { axe: typeof axe }).axe;
    foreign.configure({ rules: [{ id: 'button-name', enabled: false }] });
    (window as unknown as { __foreignAxe?: unknown }).__foreignAxe = foreign;
  });
  const staticFast = summarize((await runAxe(page, { disableRules: PAGE_RULES })).violations);
  const foreignPreserved = await page.evaluate(() => {
    const w = window as unknown as { axe?: unknown; __foreignAxe?: unknown; __riceAxe?: unknown };
    return Boolean(w.__riceAxe) && w.axe === w.__foreignAxe && w.__riceAxe !== w.__foreignAxe;
  });
  expect(foreignPreserved).toBe(true);
  expect(staticFast.some((v) => v.id === 'button-name')).toBe(true);

  // 4. Child iframe fallback (page.frames().length > 1).
  await page.setContent(
    '<!doctype html><html lang="en"><head><title>Framed</title></head><body><main><iframe title="nested" srcdoc="<!doctype html><html lang=en><head><title>Inner</title></head><body><button></button></body></html>"></iframe></main></body></html>',
  );
  await page.waitForFunction(() => Boolean(document.querySelector('iframe')?.contentDocument?.querySelector('button')));
  const framedFast = summarize((await runAxe(page, { disableRules: PAGE_RULES })).violations);
  const framedRef = summarize((await withAxeRetry('parity-framed', () => new AxeBuilder({ page, axeSource: axe.source }).disableRules([...PAGE_RULES]).analyze())).violations);
  expect(framedFast).toEqual(framedRef);
  expect(framedFast.some((v) => v.id === 'button-name')).toBe(true);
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
