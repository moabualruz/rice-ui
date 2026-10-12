import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { SecretField } from './SecretField';

function Controlled({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <SecretField label="Token reference" value={value} onChange={setValue} />;
}

test('empty and a valid reference are shown; anything else is masked, and the browser is told not to remember it', async () => {
  const user = userEvent.setup();
  render(<Controlled />);
  const field = screen.getByRole('textbox', { name: 'Token reference' });
  expect(field).toHaveAttribute('type', 'text');
  expect(field).toHaveAttribute('autocomplete', 'off');
  expect(field).toHaveAttribute('spellcheck', 'false');
  await user.type(field, 'hunter2');
  expect(field).toHaveAttribute('type', 'password');
  await user.clear(field);
  await user.type(field, 'env:RICE_TOKEN');
  expect(field).toHaveAttribute('type', 'text');
  await user.type(field, ' oops');
  expect(field).toHaveAttribute('type', 'password');
});

test('a reference given at the start is shown', () => {
  render(<Controlled initial="openbao://kv/example/forge#token" />);
  expect(screen.getByRole('textbox', { name: 'Token reference' })).toHaveAttribute('type', 'text');
});

test('axe finds no violations', async () => {
  render(<Controlled initial="env:X" />);
  expect(await a11yViolations()).toEqual([]);
});
