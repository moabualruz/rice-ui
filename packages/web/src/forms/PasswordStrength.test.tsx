import { act, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { PasswordStrength } from './PasswordStrength';

test('a named meter carries the score and the strength word; the word is also shown as text', () => {
  render(<PasswordStrength password="frogPond7ake" />);
  const meter = screen.getByRole('meter', { name: 'Password strength' });
  expect(meter).toHaveAttribute('aria-valuenow', '3');
  expect(meter).toHaveAttribute('aria-valuetext', 'Good');
  expect(screen.getByText('Good')).toBeInTheDocument();
  expect(screen.getByText('Requirement met')).toBeInTheDocument();
  expect(screen.getByText('8 to 128 characters').closest('li')).toHaveTextContent('met');
  expect(screen.getByText('A symbol').closest('li')).toHaveTextContent('not met');
});

test('too short, too long and guessable passwords say why', () => {
  const { rerender } = render(<PasswordStrength password="Ab1" />);
  expect(screen.getByText('5 more characters needed')).toBeInTheDocument();
  expect(screen.getByText('Requirement not met')).toBeInTheDocument();
  rerender(<PasswordStrength password="Ab1!xyz" />);
  expect(screen.getByText('1 more character needed')).toBeInTheDocument();
  rerender(<PasswordStrength password={'a'.repeat(130)} />);
  expect(screen.getByText('2 characters over the limit')).toBeInTheDocument();
  rerender(<PasswordStrength password={'b'.repeat(129)} />);
  expect(screen.getByText('1 character over the limit')).toBeInTheDocument();
  rerender(<PasswordStrength password="Password123!" />);
  expect(screen.getByText('Easy to guess')).toBeInTheDocument();
  expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', 'Weak');
});

test('the live region speaks once typing settles and is silent while empty', async () => {
  const { rerender } = render(<PasswordStrength password="" announceDelay={20} />);
  expect(screen.getByRole('status')).toHaveTextContent('');
  rerender(<PasswordStrength password="frog pond lake hill forest" announceDelay={20} />);
  expect(screen.getByRole('status')).toHaveTextContent('');
  await act(() => new Promise((resolve) => setTimeout(resolve, 40)));
  expect(screen.getByRole('status')).toHaveTextContent('Password strength: Strong');
  rerender(<PasswordStrength password="" announceDelay={20} />);
  expect(screen.getByRole('status')).toHaveTextContent('');
});

test('labels, the policy and quietWhenEmpty are honored', () => {
  const { container, rerender } = render(<PasswordStrength password="" quietWhenEmpty />);
  expect(container).toBeEmptyDOMElement();
  rerender(
    <PasswordStrength
      password="frogpondla"
      policy={{ minLength: 6, maxLength: 20, recommendedLength: 10 }}
      labels={{ meter: 'Stärke', scores: { 0: 'Leer', 1: 'Schwach', 2: 'Mittel', 3: 'Gut', 4: 'Stark' }, length: (a, b) => `${a}-${b}` }}
    />,
  );
  expect(screen.getByRole('meter', { name: 'Stärke' })).toBeInTheDocument();
  expect(screen.getByText('6-20')).toBeInTheDocument();
  expect(screen.getByText('10 or more characters').closest('li')).toHaveTextContent('met');
});

test('axe finds no violations', async () => {
  render(<PasswordStrength password="Gr8 frog pond!" />);
  expect(await a11yViolations()).toEqual([]);
});
