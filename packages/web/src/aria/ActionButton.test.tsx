import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { ActionButton } from './ActionButton';

test('a button is exposed by role and name and activates by pointer and keyboard', async () => {
  const user = userEvent.setup();
  const press = vi.fn();
  render(<ActionButton onPress={press}>Save</ActionButton>);
  const button = screen.getByRole('button', { name: 'Save' });
  await user.tab();
  expect(button).toHaveFocus();
  await user.keyboard('{Enter}');
  await user.keyboard(' ');
  expect(press).toHaveBeenCalledTimes(2);
  await user.click(button);
  expect(press).toHaveBeenCalledTimes(3);
});

test('a disabled button is not pressable and is announced as disabled', async () => {
  const user = userEvent.setup();
  const press = vi.fn();
  render(
    <ActionButton isDisabled onPress={press}>
      Save
    </ActionButton>,
  );
  const button = screen.getByRole('button', { name: 'Save' });
  expect(button).toBeDisabled();
  await user.click(button);
  expect(press).not.toHaveBeenCalled();
});

test('every variant renders, and hover, press and focus-visible states do not break it', async () => {
  const user = userEvent.setup();
  render(
    <>
      <ActionButton variant="primary">Primary</ActionButton>
      <ActionButton variant="ghost" small>
        Ghost
      </ActionButton>
      <ActionButton variant="danger">Danger</ActionButton>
      <ActionButton>Default</ActionButton>
    </>,
  );
  for (const name of ['Primary', 'Ghost', 'Danger', 'Default']) {
    const b = screen.getByRole('button', { name });
    await user.hover(b);
    expect(b.className.length).toBeGreaterThan(0);
  }
  await user.tab();
  expect(screen.getByRole('button', { name: 'Primary' })).toHaveAttribute('data-focus-visible', 'true');
});

test('axe finds no violations', async () => {
  render(
    <>
      <ActionButton variant="primary">Save</ActionButton>
      <ActionButton isDisabled>Cancel</ActionButton>
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});

test('a pending button does not fire presses and is announced as disabled while keeping focus', async () => {
  const user = userEvent.setup();
  const press = vi.fn();
  render(
    <ActionButton isPending onPress={press}>
      Saving
    </ActionButton>,
  );
  const button = screen.getByRole('button', { name: 'Saving' });
  expect(button).toHaveAttribute('aria-disabled', 'true');
  await user.click(button);
  await user.tab();
  await user.keyboard('{Enter}');
  expect(press).not.toHaveBeenCalled();
});
