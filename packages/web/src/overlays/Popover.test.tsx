import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { ActionButton } from '../aria/ActionButton';
import { a11yViolations } from '../test/axe';
import { Popover } from './Popover';

const view = (props: Partial<React.ComponentProps<typeof Popover>> = {}) =>
  render(
    <div>
      <Popover trigger={<ActionButton>Filters</ActionButton>} aria-label="Filters panel" {...props}>
        <p>Only failing runs</p>
        <ActionButton>Apply</ActionButton>
      </Popover>
      <button type="button">Outside</button>
    </div>,
  );

test('the trigger opens a named non-modal panel, Escape closes it and the focus returns to the trigger', async () => {
  const user = userEvent.setup();
  view();
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  const panel = await screen.findByRole('dialog', { name: 'Filters panel' });
  expect(panel).toHaveTextContent('Only failing runs');
  expect(panel.contains(document.activeElement)).toBe(true);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus());
});

test('an outside press closes the panel and reports the open changes', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  view({ onOpenChange: change });
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  await screen.findByRole('dialog');
  await user.click(document.body);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(change).toHaveBeenCalledWith(true);
  expect(change).toHaveBeenLastCalledWith(false);
});

test('axe finds no violations with the panel open', async () => {
  view({ defaultOpen: true });
  await screen.findByRole('dialog', { name: 'Filters panel' });
  expect(await a11yViolations()).toEqual([]);
});
