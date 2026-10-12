import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Checkbox, CheckboxGroup } from './Checkbox';

test('a checkbox has its label as its name and toggles by click and Space', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Checkbox onChange={change}>Send me a summary</Checkbox>);
  const box = screen.getByRole('checkbox', { name: 'Send me a summary' });
  expect(box).not.toBeChecked();
  await user.click(box);
  expect(box).toBeChecked();
  box.focus();
  await user.keyboard(' ');
  expect(change).toHaveBeenLastCalledWith(false);
  expect(box).not.toBeChecked();
});

test('indeterminate, disabled and invalid states are exposed', () => {
  render(
    <>
      <Checkbox isIndeterminate>Some</Checkbox>
      <Checkbox isDisabled>Off</Checkbox>
      <Checkbox isInvalid>Bad</Checkbox>
    </>,
  );
  expect(screen.getByRole('checkbox', { name: 'Some' })).toBePartiallyChecked();
  expect(screen.getByRole('checkbox', { name: 'Off' })).toBeDisabled();
  expect(screen.getByRole('checkbox', { name: 'Bad' })).toBeInvalid();
});

test('a group is named by its label, holds its values and shows a shared description and error', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <CheckboxGroup label="Notifications" description="Pick what you want." isRequired isInvalid errorMessage="Pick at least one." onChange={change}>
      <Checkbox value="claims">Claims</Checkbox>
      <Checkbox value="reviews">Reviews</Checkbox>
    </CheckboxGroup>,
  );
  const group = screen.getByRole('group', { name: /Notifications/ });
  expect(group).toHaveAccessibleDescription(/Pick what you want\./);
  expect(group).toHaveAccessibleDescription(/Pick at least one\./);
  await user.click(screen.getByRole('checkbox', { name: 'Reviews' }));
  expect(change).toHaveBeenCalledWith(['reviews']);
});

test('axe finds no violations', async () => {
  render(
    <>
      <Checkbox>One</Checkbox>
      <Checkbox isSelected>Two</Checkbox>
      <CheckboxGroup label="G" isInvalid errorMessage="bad">
        <Checkbox value="a">A</Checkbox>
      </CheckboxGroup>
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
