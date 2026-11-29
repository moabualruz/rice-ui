import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Disclosure, DisclosureGroup } from './Disclosure';

test('the trigger is a named button in a heading that toggles its panel by click, Enter and Space', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <Disclosure title="Advanced" onExpandedChange={change} level={2}>
      Panel text
    </Disclosure>,
  );
  expect(screen.getByRole('heading', { level: 2, name: 'Advanced' })).toBeInTheDocument();
  const button = screen.getByRole('button', { name: 'Advanced' });
  expect(button).toHaveAttribute('aria-expanded', 'false');
  await user.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Panel text')).toBeVisible();
  expect(change).toHaveBeenLastCalledWith(true);
  await user.keyboard('{Enter}');
  expect(button).toHaveAttribute('aria-expanded', 'false');
  await user.keyboard(' ');
  expect(button).toHaveAttribute('aria-expanded', 'true');
});

test('a disabled disclosure does not open; a controlled one follows its prop', async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <Disclosure title="Off" isDisabled>
      Hidden
    </Disclosure>,
  );
  await user.click(screen.getByRole('button', { name: 'Off' }));
  expect(screen.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-expanded', 'false');
  rerender(
    <Disclosure title="On" isExpanded>
      Shown
    </Disclosure>,
  );
  expect(screen.getByRole('button', { name: 'On' })).toHaveAttribute('aria-expanded', 'true');
});

test('a group closes the others by default and keeps several open with allowsMultipleExpanded', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const group = (multiple: boolean) => (
    <DisclosureGroup allowsMultipleExpanded={multiple} defaultExpandedKeys={['a']} onExpandedChange={change}>
      <Disclosure id="a" title="A">
        Panel A
      </Disclosure>
      <Disclosure id="b" title="B">
        Panel B
      </Disclosure>
    </DisclosureGroup>
  );
  const { unmount } = render(group(false));
  await user.click(screen.getByRole('button', { name: 'B' }));
  expect(screen.getByRole('button', { name: 'A' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('button', { name: 'B' })).toHaveAttribute('aria-expanded', 'true');
  expect(change).toHaveBeenLastCalledWith(['b']);
  unmount();
  render(group(true));
  await user.click(screen.getByRole('button', { name: 'B' }));
  expect(screen.getByRole('button', { name: 'A' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: 'B' })).toHaveAttribute('aria-expanded', 'true');
});

test('axe finds no violations', async () => {
  render(
    <DisclosureGroup defaultExpandedKeys={['a']}>
      <Disclosure id="a" title="A">
        Panel A
      </Disclosure>
      <Disclosure id="b" title="B">
        Panel B
      </Disclosure>
    </DisclosureGroup>,
  );
  expect(await a11yViolations()).toEqual([]);
});
