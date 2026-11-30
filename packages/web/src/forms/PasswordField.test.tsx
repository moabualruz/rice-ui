import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { PasswordField } from './PasswordField';

test('the password is masked; the named toggle reveals and hides it and reports its pressed state', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<PasswordField label="Password" onChange={change} />);
  const input = screen.getByLabelText('Password', { selector: 'input' });
  expect(input).toHaveAttribute('type', 'password');
  expect(input).toHaveAttribute('autocomplete', 'current-password');
  expect(input).toHaveAttribute('spellcheck', 'false');
  await user.type(input, 'hunter22');
  expect(change).toHaveBeenLastCalledWith('hunter22');
  const toggle = screen.getByRole('button', { name: 'Show password' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await user.tab();
  expect(toggle).toHaveFocus();
  await user.keyboard(' ');
  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(input).toHaveAttribute('type', 'text');
  await user.click(toggle);
  expect(input).toHaveAttribute('type', 'password');
});

test('a new password, a product label, required, description and error', () => {
  render(
    <PasswordField
      label="New password"
      purpose="new-password"
      isRequired
      description="At least 8 characters."
      isInvalid
      errorMessage="Too short."
      labels={{ reveal: 'Afficher', required: 'requis' }}
      defaultRevealed
    />,
  );
  const input = screen.getByLabelText(/New password/, { selector: 'input' });
  expect(input).toHaveAttribute('autocomplete', 'new-password');
  expect(input).toHaveAttribute('type', 'text');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription(/At least 8 characters/);
  expect(screen.getByText('(requis)')).toBeInTheDocument();
  expect(screen.getByText('Too short.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Afficher' })).toHaveAttribute('aria-pressed', 'true');
});

test('a disabled field stays masked and its toggle is disabled', () => {
  render(<PasswordField label="Password" isDisabled defaultRevealed defaultValue="x" />);
  expect(screen.getByLabelText('Password', { selector: 'input' })).toHaveAttribute('type', 'password');
  expect(screen.getByRole('button', { name: 'Show password' })).toBeDisabled();
});

test('axe finds no violations', async () => {
  render(<PasswordField label="Password" description="Your account password." />);
  expect(await a11yViolations()).toEqual([]);
});
