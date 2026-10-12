import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { SearchField } from './SearchField';

test('it is a searchbox named by its label, with a named clear button', async () => {
  const user = userEvent.setup();
  const clear = vi.fn();
  render(<SearchField label="Search work" onClear={clear} />);
  const box = screen.getByRole('searchbox', { name: 'Search work' });
  await user.type(box, 'frontier');
  expect(box).toHaveValue('frontier');
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(box).toHaveValue('');
  expect(clear).toHaveBeenCalledTimes(1);
});

test('Escape clears the text from the keyboard', async () => {
  const user = userEvent.setup();
  render(<SearchField label="Search work" defaultValue="abc" />);
  const box = screen.getByRole('searchbox', { name: 'Search work' });
  await user.click(box);
  await user.keyboard('{Escape}');
  expect(box).toHaveValue('');
});

test('Enter submits the query', async () => {
  const user = userEvent.setup();
  const submit = vi.fn();
  render(<SearchField label="Search work" onSubmit={submit} />);
  await user.type(screen.getByRole('searchbox', { name: 'Search work' }), 'abc{Enter}');
  expect(submit).toHaveBeenCalledWith('abc');
});

test('the clear button is not a tab stop and a product names it', async () => {
  const user = userEvent.setup();
  render(<SearchField label="Chercher" defaultValue="x" labels={{ clear: 'Effacer' }} />);
  await user.tab();
  expect(screen.getByRole('searchbox', { name: 'Chercher' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Effacer' })).not.toHaveFocus();
});

test('disabled, description and error', async () => {
  render(<SearchField label="Q" isDisabled description="Type a term." isInvalid errorMessage="Bad." />);
  const box = screen.getByRole('searchbox', { name: 'Q' });
  expect(box).toBeDisabled();
  expect(box).toHaveAccessibleDescription(/Type a term\./);
  expect(box).toHaveAccessibleDescription(/Bad\./);
});

test('axe finds no violations', async () => {
  render(
    <>
      <SearchField label="A" />
      <SearchField label="B" defaultValue="x" isInvalid errorMessage="bad" />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
