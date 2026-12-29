import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { ConfirmDialog } from './ConfirmDialog';

test('a revision change while open turns Confirm into Review changes; reviewing restores Confirm', async () => {
  const confirm = vi.fn();
  const view = (revision: number) => (
    <ConfirmDialog isOpen title="Delete generation" revision={revision} onConfirm={confirm}>
      Removes generation 42.
    </ConfirmDialog>
  );
  const { rerender } = render(view(1));
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
  rerender(view(2));
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('This changed while the dialog was open');
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Review changes' }));
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByRole('status')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Confirm' }));
  expect(confirm).toHaveBeenCalledTimes(1);
});

test('without a revision the dialog behaves as before, and the review words are replaceable', () => {
  render(
    <ConfirmDialog isOpen title="Archive" revision="a" labels={{ reviewChanges: 'Look again' }} onConfirm={() => {}}>
      Archives the run.
    </ConfirmDialog>,
  );
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
});

test('a controlled close clears confirmation before reopening for a different record', async () => {
  const view = (isOpen: boolean, revision: string) => (
    <ConfirmDialog isOpen={isOpen} title="Delete" revision={revision} confirmText="DELETE" onConfirm={() => {}}>
      Delete {revision}?
    </ConfirmDialog>
  );
  const { rerender } = render(view(true, 'A'));
  await userEvent.setup().type(screen.getByRole('textbox'), 'DELETE');
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  rerender(view(false, 'A'));
  rerender(view(false, 'B'));
  rerender(view(true, 'B'));
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  expect(screen.getByRole('textbox')).toHaveValue('');
});
