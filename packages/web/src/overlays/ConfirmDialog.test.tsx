import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { ActionButton } from '../aria/ActionButton';
import { a11yViolations } from '../test/axe';
import { ConfirmDialog } from './ConfirmDialog';

const view = (props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      trigger={<ActionButton>Delete</ActionButton>}
      title="Delete the generation"
      preview={
        <ul>
          <li>3 indexes</li>
          <li>12 bindings</li>
        </ul>
      }
      destructive
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    >
      This removes the generation.
    </ConfirmDialog>,
  );
  return { onConfirm, onCancel };
};

test('it is an alertdialog named by its title with the impact preview as a labelled region; Cancel has the initial focus', async () => {
  const user = userEvent.setup();
  view();
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete the generation' });
  expect(dialog).toHaveTextContent('This removes the generation.');
  expect(screen.getByRole('region', { name: 'Impact' })).toHaveTextContent('12 bindings');
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
});

test('Confirm runs onConfirm and closes; Cancel and Escape run no confirm', async () => {
  const user = userEvent.setup();
  const { onConfirm, onCancel } = view();
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await screen.findByRole('alertdialog');
  await user.click(screen.getByRole('button', { name: 'Confirm' }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await user.click(await screen.findByRole('button', { name: 'Cancel' }));
  expect(onCancel).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await screen.findByRole('alertdialog');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test('an outside press does not dismiss an alertdialog', async () => {
  const user = userEvent.setup();
  view();
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await screen.findByRole('alertdialog');
  await user.click(document.body);
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
});

test('confirmText keeps Confirm disabled until the exact text is typed, and the wording is replaceable', async () => {
  const user = userEvent.setup();
  const { onConfirm } = view({ confirmText: 'gen-42', labels: { confirm: 'Delete forever', typeToConfirm: (text) => `Tippe ${text}` } });
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await screen.findByRole('alertdialog');
  const confirm = screen.getByRole('button', { name: 'Delete forever' });
  expect(confirm).toBeDisabled();
  const field = screen.getByRole('textbox', { name: 'Tippe gen-42' });
  await user.type(field, 'gen-4');
  expect(confirm).toBeDisabled();
  await user.type(field, '2');
  expect(confirm).toBeEnabled();
  await user.click(confirm);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test.each(['Cancel', 'Escape'])('%s clears a typed confirmation and forwards open state changes', async (action) => {
  const user = userEvent.setup();
  const change = vi.fn();
  view({ confirmText: 'gen-42', onOpenChange: change });
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await user.type(await screen.findByRole('textbox', { name: 'Type gen-42 to confirm' }), 'gen-42');
  if (action === 'Escape') await user.keyboard('{Escape}');
  else await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(change).toHaveBeenLastCalledWith(false);
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  expect(await screen.findByRole('textbox', { name: 'Type gen-42 to confirm' })).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  expect(change.mock.calls.map(([open]) => open)).toEqual([true, false, true]);
});

test('a non destructive confirm renders and axe finds no violations with the preview and the typed field', async () => {
  view({ isOpen: true, trigger: undefined, destructive: false, confirmText: 'ok' });
  await screen.findByRole('alertdialog');
  expect(await a11yViolations()).toEqual([]);
});
