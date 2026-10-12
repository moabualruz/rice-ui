import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openStory } from './catalog';

// The failing half of the negative control. Run with AXE_NEGATIVE=1 by the `catalog-negative` CI job, which
// requires this spec to FAIL and the failure to name axe's button-name rule: the job passes only when axe
// reports the violation. Without AXE_NEGATIVE the spec is skipped, so the normal run is never red from it.
test('the unnamed control must be reported by axe (expected to fail)', async ({ page }) => {
  test.skip(!process.env.AXE_NEGATIVE, 'runs only in the negative-control job');
  await openStory(page, 'docs-negative-control--unnamed-button');
  const result = await new AxeBuilder({ page }).disableRules(['landmark-one-main', 'page-has-heading-one', 'region']).analyze();
  expect(
    result.violations.map((v) => `${v.id} (${v.impact})`),
    'axe reported violations on the negative control',
  ).toEqual([]);
});
