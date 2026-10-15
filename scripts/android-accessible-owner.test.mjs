import assert from 'node:assert/strict';
import { test } from 'node:test';

import { selectFocusableOwner } from '../apps/native-playground/a11y/android-accessible-owner.mjs';

const viewport = { width: 1080, height: 2400 };
const node = (attributes) => ({ focusable: 'true', bounds: '[87,2116][995,2232]', class: 'android.widget.EditText', ...attributes });

test('a field label selects the named native control instead of its smaller decorative text', () => {
  const owner = selectFocusableOwner(
    [node({ focusable: 'false', text: 'Display name', bounds: '[87,2063][995,2106]', class: 'android.widget.TextView' }), node({ 'content-desc': 'Display name' })],
    'Display name',
    viewport,
  );
  assert.deepEqual(owner, { name: 'Display name', class: 'android.widget.EditText', bounds: '[87,2116][995,2232]', x: 541, y: 2174 });
});

test('a chart summary selects its image and retains the complete native name for the speech oracle', () => {
  const summary = 'Build time distribution: 11 values in 6 bins. 1 outside the range. 1 unknown.';
  const fullName = `Build time distribution. ${summary}`;
  const owner = selectFocusableOwner(
    [node({ focusable: 'false', text: summary, class: 'android.widget.TextView' }), node({ 'content-desc': fullName, class: 'android.widget.ImageView' })],
    '1 outside the range.',
    viewport,
  );
  assert.equal(owner.name, fullName);
  assert.equal(owner.class, 'android.widget.ImageView');
  assert.equal(owner.name.includes(summary), true);
});

test('both visible slider labels bind the same complete native seek-control name', () => {
  const nodes = [
    node({ focusable: 'false', text: '90 days', class: 'android.widget.TextView' }),
    node({ focusable: 'false', text: 'Retention (days)', class: 'android.widget.TextView' }),
    node({ 'content-desc': 'Retention (days), 90 days', class: 'android.widget.SeekBar' }),
  ];
  assert.deepEqual(selectFocusableOwner(nodes, '90 days', viewport), selectFocusableOwner(nodes, 'Retention (days)', viewport));
  assert.equal(selectFocusableOwner(nodes, '90 days', viewport).name, 'Retention (days), 90 days');
});

test('duplicate matching owners and decorative-only matches refuse instead of guessing', () => {
  const control = node({ 'content-desc': 'Token reference' });
  assert.throws(() => selectFocusableOwner([control, control], 'Token reference', viewport), /missing or ambiguous/);
  assert.throws(() => selectFocusableOwner([node({ focusable: 'false', text: 'Token reference' })], 'Token reference', viewport), /missing or ambiguous/);
});

test('an offscreen, empty or malformed native owner refuses before a touch coordinate is returned', () => {
  for (const bounds of ['[87,2116][995,2500]', '[87,2116][87,2232]', 'not-bounds']) {
    assert.throws(() => selectFocusableOwner([node({ 'content-desc': 'Display name', bounds })], 'Display name', viewport));
  }
  assert.throws(() => selectFocusableOwner([], '', viewport), /invalid native owner query/);
});
