import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openStory } from './catalog';

// The axe sample that runs on every browser engine (ticket rice-ui-v1/23): 12 of the original stories (Button, DataTable, Dialog) in
// the observatory theme, dark and light. Chromium runs the whole catalog gate; Firefox and WebKit (PW_ENGINES) run this sample and
// the keyboard specs, to show that the markup and the tokens hold in the other engines. Color contrast is measured by axe from the
// computed colors, so it is checked in each engine too.
const ORIGINAL = [
  'aria-actionbutton--default',
  'aria-actionbutton--primary',
  'aria-actionbutton--ghost',
  'aria-actionbutton--danger',
  'aria-actionbutton--disabled',
  'aria-actionbutton--long-label',
  'aria-datatable--default',
  'aria-datatable--sorted-by-duration',
  'aria-datatable--empty',
  'aria-datatable--long-text',
  'aria-dialog--open',
  'aria-dialog--confirm',
];

for (const mode of ['dark', 'light'] as const) {
  test(`axe finds no violations in ${ORIGINAL.length} original stories, observatory ${mode}`, async ({ page }) => {
    test.setTimeout(120_000);
    const failures: string[] = [];
    for (const id of ORIGINAL) {
      await openStory(page, id, 'observatory', mode);
      const result = await new AxeBuilder({ page }).disableRules(['region', 'landmark-one-main', 'page-has-heading-one']).analyze();
      for (const v of result.violations) failures.push(`${id}: ${v.id} (${v.nodes.length})`);
    }
    expect(failures).toEqual([]);
  });
}
