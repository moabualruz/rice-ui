import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { ActionButton } from './ActionButton';
import { Dialog } from './Dialog';

const open = (props: Partial<React.ComponentProps<typeof Dialog>> = {}) =>
  render(
    <Dialog trigger={<ActionButton>Open</ActionButton>} title="Delete item" {...props}>
      This cannot be undone.
    </Dialog>,
  );

test('opening shows a named dialog, focus moves in, Escape closes it and focus returns to the trigger', async () => {
  const user = userEvent.setup();
  open();
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Open' }));
  const dialog = await screen.findByRole('dialog', { name: 'Delete item' });
  expect(dialog).toHaveTextContent('This cannot be undone.');
  expect(dialog.contains(document.activeElement)).toBe(true);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus());
});

test('the default Close action dismisses; the content behind the modal is hidden from assistive technology', async () => {
  const user = userEvent.setup();
  open();
  await user.click(screen.getByRole('button', { name: 'Open' }));
  await screen.findByRole('dialog');
  expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('an alertdialog with custom actions confirms through a callback and reports open changes', async () => {
  const user = userEvent.setup();
  const confirm = vi.fn();
  const change = vi.fn();
  open({
    role: 'alertdialog',
    onOpenChange: change,
    actions: (close) => (
      <>
        <ActionButton onPress={close}>Cancel</ActionButton>
        <ActionButton
          variant="danger"
          onPress={() => {
            confirm();
            close();
          }}
        >
          Delete
        </ActionButton>
      </>
    ),
  });
  await user.click(screen.getByRole('button', { name: 'Open' }));
  expect(await screen.findByRole('alertdialog', { name: 'Delete item' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  expect(confirm).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(change).toHaveBeenCalledWith(true);
  expect(change).toHaveBeenLastCalledWith(false);
});

test('controlled open state renders the dialog without a click and axe finds no violations', async () => {
  open({ isOpen: true });
  await screen.findByRole('dialog', { name: 'Delete item' });
  expect(await a11yViolations()).toEqual([]);
});

test.each([null, undefined, false])('actions that render %s leave no empty row below the content', async (nothing) => {
  open({ isOpen: true, actions: () => nothing });
  const dialog = await screen.findByRole('dialog', { name: 'Delete item' });
  expect(dialog.lastElementChild).toHaveTextContent('This cannot be undone.');
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
});
