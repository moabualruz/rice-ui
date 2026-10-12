import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Form } from './Form';
import { TextField } from './TextField';

test('server validation errors are tied to the field they name and clear when the field commits', async () => {
  const user = userEvent.setup();
  render(
    <Form validationErrors={{ listen: 'The address is already in use.' }}>
      <TextField name="listen" label="Listen address" defaultValue="127.0.0.1:1" />
    </Form>,
  );
  const input = screen.getByRole('textbox', { name: 'Listen address' });
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription('The address is already in use.');
  // A server error stays while the person types and clears when the field commits (blur), as React Aria does.
  await user.type(input, '0');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  await user.tab();
  expect(input).not.toHaveAttribute('aria-invalid', 'true');
});

test('submitting a valid form calls onSubmit with the event', async () => {
  const user = userEvent.setup();
  const submit = vi.fn((e: React.FormEvent) => e.preventDefault());
  render(
    <Form onSubmit={submit}>
      <TextField name="name" label="Name" defaultValue="Mo" />
      <button type="submit">Save</button>
    </Form>,
  );
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(submit).toHaveBeenCalledTimes(1);
});

test('the form is a form element and its fields are laid out inside it', () => {
  const { container } = render(
    <Form aria-label="Settings">
      <TextField label="A" />
    </Form>,
  );
  expect(container.querySelector('form')).toBeInTheDocument();
  expect(screen.getByRole('form', { name: 'Settings' })).toBeInTheDocument();
});

test('axe finds no violations with and without a server error', async () => {
  render(
    <Form validationErrors={{ a: 'Bad.' }} aria-label="Settings">
      <TextField name="a" label="A" />
      <TextField name="b" label="B" />
    </Form>,
  );
  expect(await a11yViolations()).toEqual([]);
});
