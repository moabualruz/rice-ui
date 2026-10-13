import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateReport } from './desktop-embedded-axe.mjs';

const passed = () => ({
  probe: 'rice-ui-embedded-a11y',
  ok: true,
  expected: 180,
  checked: 180,
  violations: [],
  userAgent: 'AppleWebKit/605.1.15',
  scope: 'Scoped Aria stories; no keyboard or screen-reader qualification',
});

test('embedded axe accepts only complete scoped real-engine reports', () => {
  validateReport(passed());
  for (const patch of [
    { ok: false },
    { checked: 179 },
    { expected: 0 },
    { violations: [{ id: 'color-contrast', impact: 'moderate' }] },
    { userAgent: 'Chromium' },
    { scope: 'All components are compliant' },
  ]) {
    assert.throws(() => validateReport({ ...passed(), ...patch }));
  }
});
