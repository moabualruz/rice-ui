import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { ActionButton } from '../aria/ActionButton';
import { a11yViolations } from '../test/axe';
import { Drawer } from './Drawer';

const view = (props: Partial<React.ComponentProps<typeof Drawer>> = {}) =>
  render(
    <Drawer trigger={<ActionButton>Details</ActionButton>} title="Run details" footer={(close) => <ActionButton onPress={close}>Done</ActionButton>} {...props}>
      <ActionButton>Inside</ActionButton>
    </Drawer>,
  );

test('the drawer is a named modal dialog; focus is trapped, Escape closes it and focus returns to the trigger', async () => {
  const user = userEvent.setup();
  view();
  await user.click(screen.getByRole('button', { name: 'Details' }));
  const dialog = await screen.findByRole('dialog', { name: 'Run details' });
  expect(dialog.contains(document.activeElement)).toBe(true);
  for (let i = 0; i < 6; i++) {
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Details' })).toHaveFocus());
});

test('the close button and the footer action dismiss it', async () => {
  const user = userEvent.setup();
  view();
  await user.click(screen.getByRole('button', { name: 'Details' }));
  await user.click(await screen.findByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await user.click(screen.getByRole('button', { name: 'Details' }));
  await user.click(await screen.findByRole('button', { name: 'Done' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('the start side and a translated close label render; controlled mode opens without a click; axe finds nothing', async () => {
  view({ trigger: undefined, isOpen: true, side: 'start', closeLabel: 'Schliessen' });
  await screen.findByRole('dialog', { name: 'Run details' });
  expect(screen.getByRole('button', { name: 'Schliessen' })).toBeInTheDocument();
  expect(await a11yViolations()).toEqual([]);
});
