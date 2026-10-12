import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { ActionButton } from '../aria/ActionButton';
import { a11yViolations } from '../test/axe';
import { Tooltip } from './Tooltip';

const view = (props: Partial<React.ComponentProps<typeof Tooltip>> = {}) =>
  render(
    <Tooltip content="Re-run the failed jobs" {...props}>
      <ActionButton>Retry</ActionButton>
    </Tooltip>,
  );

test('keyboard focus shows the hint at once, it describes the trigger, and Escape hides it', async () => {
  const user = userEvent.setup();
  view();
  expect(screen.queryByRole('tooltip')).toBeNull();
  await user.tab();
  const tip = await screen.findByRole('tooltip');
  expect(tip).toHaveTextContent('Re-run the failed jobs');
  expect(screen.getByRole('button', { name: 'Retry' })).toHaveAccessibleDescription('Re-run the failed jobs');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  expect(screen.getByRole('button', { name: 'Retry' })).toHaveFocus();
});

test('a disabled tooltip never shows', async () => {
  const user = userEvent.setup();
  view({ isDisabled: true });
  await user.tab();
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('axe finds no violations with the hint open', async () => {
  view({ defaultOpen: true });
  await screen.findByRole('tooltip');
  expect(await a11yViolations()).toEqual([]);
});
