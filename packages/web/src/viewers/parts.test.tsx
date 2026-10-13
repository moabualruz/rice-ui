import { render } from '@testing-library/react';
import { expect, test } from 'vitest';

import { focusItem, navItems, Tokens } from './parts';

test('Tokens returns the plain text without tokens, and a kind colors only its own token', () => {
  const plain = render(<Tokens text="const a" />);
  expect(plain.container.textContent).toBe('const a');
  const colored = render(<Tokens text="const a" tokens={[{ text: 'const', kind: 'keyword' }, { text: ' a' }]} />);
  const spans = colored.container.querySelectorAll('span');
  expect(spans).toHaveLength(2);
  expect(spans[0]?.className).not.toBe('');
  expect(spans[1]?.className).toBe('');
  expect(colored.container.textContent).toBe('const a');
});

test('navItems lists the marked elements and focusItem moves the one tab stop', () => {
  const { container } = render(
    <div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the test fixture stands for a roving tab stop */}
      <div data-nav="" tabIndex={0}>
        a
      </div>
      <div data-nav="" tabIndex={-1}>
        b
      </div>
      <div>c</div>
    </div>,
  );
  const root = container.firstElementChild as HTMLElement;
  const items = navItems(root);
  expect(items).toHaveLength(2);
  focusItem(root, items[1]);
  expect(items[1]).toHaveFocus();
  expect(items.map((i) => i.tabIndex)).toEqual([-1, 0]);
  focusItem(root, undefined);
  expect(items[1]).toHaveFocus();
});
