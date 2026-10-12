import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Radio, RadioGroup } from './RadioGroup';

const group = (props: Partial<React.ComponentProps<typeof RadioGroup>> = {}) =>
  render(
    <RadioGroup label="Profile" {...props}>
      <Radio value="local">Local</Radio>
      <Radio value="team">Team</Radio>
      <Radio value="ci">CI</Radio>
    </RadioGroup>,
  );

test('the group is named, has one tab stop and arrow keys move the selection and wrap', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  group({ onChange: change, defaultValue: 'local' });
  expect(screen.getByRole('radiogroup', { name: 'Profile' })).toBeInTheDocument();
  await user.tab();
  expect(screen.getByRole('radio', { name: 'Local' })).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('radio', { name: 'Team' })).toBeChecked();
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(screen.getByRole('radio', { name: 'Local' })).toBeChecked();
  expect(change).toHaveBeenLastCalledWith('local');
  await user.tab();
  expect(screen.getByRole('radio', { name: 'Local' })).not.toHaveFocus();
});

test('Space selects the focused radio when none is selected', async () => {
  const user = userEvent.setup();
  group();
  await user.tab();
  await user.keyboard(' ');
  expect(screen.getByRole('radio', { name: 'Local' })).toBeChecked();
});

test('disabled, description and error', () => {
  group({ isDisabled: true, description: 'Pick one.', isInvalid: true, errorMessage: 'Choose a profile.' });
  expect(screen.getAllByRole('radio').every((r) => (r as HTMLInputElement).disabled)).toBe(true);
  expect(screen.getByRole('radiogroup')).toHaveAccessibleDescription(/Pick one\./);
  expect(screen.getByRole('radiogroup')).toHaveAccessibleDescription(/Choose a profile\./);
});

test('axe finds no violations', async () => {
  group({ defaultValue: 'team', isRequired: true });
  expect(await a11yViolations()).toEqual([]);
});
