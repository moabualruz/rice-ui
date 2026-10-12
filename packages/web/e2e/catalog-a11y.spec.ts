import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Every story of the built Storybook catalog, in a real Chromium, in every theme and both modes, checked by
// axe-core including color contrast (which jsdom cannot measure).
type Entry = { id: string; type: string; title: string; name: string };
const THEMES = ['observatory', 'atelier', 'terminal'];
const MODES = ['dark', 'light'];

test('the catalog lists the three accessible components and the platform availability page', async ({ request }) => {
  const index = (await (await request.get('/index.json')).json()) as { entries: Record<string, Entry> };
  const titles = new Set(Object.values(index.entries).map((e) => e.title));
  expect([...titles].sort()).toEqual(['Aria/ActionButton', 'Aria/DataTable', 'Aria/Dialog', 'Docs/Platform availability']);
});

for (const theme of THEMES) {
  for (const mode of MODES) {
    test(`axe finds no violations in any story: ${theme} ${mode}`, async ({ page, request }) => {
      const index = (await (await request.get('/index.json')).json()) as { entries: Record<string, Entry> };
      const stories = Object.values(index.entries).filter((e) => e.type === 'story');
      expect(stories.length).toBeGreaterThanOrEqual(12);
      const failures: string[] = [];
      for (const s of stories) {
        await page.goto(`/iframe.html?id=${s.id}&viewMode=story&globals=theme:${theme};mode:${mode}`);
        await page.waitForSelector('body.sb-show-main');
        await page.waitForLoadState('networkidle');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('html')).toHaveAttribute('data-mode', mode);
        // Page-level rules (main landmark, h1, regions) do not apply to an isolated component. The whole page: a modal story renders in a portal outside #storybook-root.
        const result = await new AxeBuilder({ page }).disableRules(['landmark-one-main', 'page-has-heading-one', 'region']).analyze();
        for (const v of result.violations) failures.push(`${s.id}: ${v.id} ${v.help} (${v.nodes.length})`);
      }
      expect(failures).toEqual([]);
    });
  }
}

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
    await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=theme:observatory;mode:dark`);
    await page.waitForSelector('body.sb-show-main');
    await page.screenshot({ path: `${process.env.EVIDENCE_DIR}/${name}.png` });
  }
});
