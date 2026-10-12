import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Switch } from './Switch';

test('a switch has the switch role and its label, and toggles by click and Space', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Switch onChange={change}>Require TLS</Switch>);
  const sw = screen.getByRole('switch', { name: 'Require TLS' });
  expect(sw).not.toBeChecked();
  await user.click(sw);
  expect(sw).toBeChecked();
  sw.focus();
  await user.keyboard(' ');
  expect(change).toHaveBeenLastCalledWith(false);
  expect(sw).not.toBeChecked();
});

test('on, off and disabled are exposed', () => {
  render(
    <>
      <Switch defaultSelected>On</Switch>
      <Switch isDisabled>Off</Switch>
    </>,
  );
  expect(screen.getByRole('switch', { name: 'On' })).toBeChecked();
  expect(screen.getByRole('switch', { name: 'Off' })).toBeDisabled();
});

test('axe finds no violations', async () => {
  render(
    <>
      <Switch>A</Switch>
      <Switch isSelected>B</Switch>
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
