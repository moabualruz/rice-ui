import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { ComboBox, type Option, Select } from './Select';

const items: Option[] = [
  { id: 'json', label: 'JSON' },
  { id: 'html', label: 'HTML' },
  { id: 'text', label: 'Plain text' },
  { id: 'pdf', label: 'PDF', isDisabled: true },
];

test('Select: the trigger is a button named by the label and the value; Enter opens a listbox of options', async () => {
  const user = userEvent.setup();
  render(<Select label="Report format" items={items} />);
  const trigger = screen.getByRole('button', { name: /Report format/ });
  expect(trigger).toHaveTextContent('Select an option');
  await user.click(trigger);
  const list = await screen.findByRole('listbox');
  expect(
    within(list)
      .getAllByRole('option')
      .map((o) => o.textContent?.replace(/^✓?/, '')),
  ).toEqual(['JSON', 'HTML', 'Plain text', 'PDF']);
  expect(within(list).getByRole('option', { name: 'PDF' })).toHaveAttribute('aria-disabled', 'true');
});

test('Select: choosing an option closes the list, shows the value and reports the key', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Select label="Report format" items={items} onSelectionChange={change} />);
  await user.click(screen.getByRole('button', { name: /Report format/ }));
  await user.click(await screen.findByRole('option', { name: 'HTML' }));
  expect(change).toHaveBeenCalledWith('html');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  expect(screen.getByRole('button', { name: /Report format/ })).toHaveTextContent('HTML');
});

test('Select: type-ahead on the focused trigger selects the option that starts with the typed letters', async () => {
  const user = userEvent.setup();
  render(<Select label="Report format" items={items} />);
  await user.tab();
  await user.keyboard('pl');
  expect(screen.getByRole('button', { name: /Report format/ })).toHaveTextContent('Plain text');
});

test('Select: arrows move through the open list, Enter chooses, Escape closes and focus returns to the trigger', async () => {
  const user = userEvent.setup();
  render(<Select label="Report format" items={items} />);
  const trigger = screen.getByRole('button', { name: /Report format/ });
  await user.tab();
  await user.keyboard('{Enter}');
  await screen.findByRole('listbox');
  await user.keyboard('{ArrowDown}{Enter}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  await waitFor(() => expect(trigger).toHaveTextContent('HTML'));
  await waitFor(() => expect(trigger).toHaveFocus());
  await user.keyboard('{Enter}');
  await screen.findByRole('listbox');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  await waitFor(() => expect(trigger).toHaveFocus());
});

test('Select: disabled, required, description and error', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Select label="Format" items={items} isDisabled />);
  expect(screen.getByRole('button', { name: /Format/ })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: /Format/ }));
  expect(screen.queryByRole('listbox')).toBeNull();
  rerender(<Select label="Format" items={items} isRequired isInvalid description="Pick one." errorMessage="Choose a format." />);
  expect(screen.getByText('(required)')).toBeInTheDocument();
  expect(screen.getByText('Pick one.')).toBeInTheDocument();
  expect(screen.getByText('Choose a format.')).toBeInTheDocument();
});

test('ComboBox: typing filters the list, arrows move without leaving the input, Enter chooses', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const cities: Option[] = ['Amman', 'Berlin', 'Cairo', 'Dublin'].map((label) => ({ id: label.toLowerCase(), label }));
  render(<ComboBox label="City" items={cities} onSelectionChange={change} />);
  const input = screen.getByRole('combobox', { name: 'City' });
  await user.click(input);
  await user.keyboard('be');
  const list = await screen.findByRole('listbox');
  expect(within(list).getAllByRole('option')).toHaveLength(1);
  await user.keyboard('{ArrowDown}{Enter}');
  expect(change).toHaveBeenCalledWith('berlin');
  expect(input).toHaveValue('Berlin');
  expect(input).toHaveFocus();
});

test('ComboBox: Escape closes the list; with no match the list says so; the toggle button has a name', async () => {
  const user = userEvent.setup();
  render(<ComboBox label="City" items={[{ id: 'a', label: 'Amman' }]} />);
  const input = screen.getByRole('combobox', { name: 'City' });
  await user.click(input);
  await user.keyboard('zzz');
  expect(await screen.findByText('No results')).toBeInTheDocument();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  expect(screen.getByRole('button', { name: /Show suggestions/ })).toBeInTheDocument();
});

test('ComboBox: a product names the empty list', async () => {
  const user = userEvent.setup();
  render(<ComboBox label="Ville" items={[]} labels={{ noResults: 'Aucun resultat' }} />);
  await user.click(screen.getByRole('button', { name: /Show suggestions/ }));
  expect(await screen.findByText('Aucun resultat')).toBeInTheDocument();
});

test('axe finds no violations on the closed and the open controls', async () => {
  const user = userEvent.setup();
  render(
    <>
      <Select label="Format" items={items} />
      <ComboBox label="City" items={items} />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
  await user.click(screen.getByRole('button', { name: /Format/ }));
  await screen.findByRole('listbox');
  expect(await a11yViolations()).toEqual([]);
});

test('Select: multiple selection toggles options, keeps the list open, lists the chosen labels and reports the ids', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Select label="Report formats" items={items} selectionMode="multiple" onChange={change} />);
  await user.click(screen.getByRole('button', { name: /Report formats/ }));
  const list = await screen.findByRole('listbox');
  expect(list).toHaveAttribute('aria-multiselectable', 'true');
  await user.click(within(list).getByRole('option', { name: 'JSON' }));
  await user.click(within(list).getByRole('option', { name: /HTML/ }));
  expect(change).toHaveBeenLastCalledWith(['json', 'html']);
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  expect(within(screen.getByRole('listbox')).getByRole('option', { name: /JSON/ })).toHaveAttribute('aria-selected', 'true');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  expect(screen.getByRole('button', { name: /Report formats/ })).toHaveTextContent(/JSON.*HTML/);
});

test('Select: with no items, disables the trigger, shows the localized empty label and stays accessible', async () => {
  render(<Select label="Category" items={[]} labels={{ noResults: 'Nothing available' }} />);
  const trigger = screen.getByRole('button', { name: /Category/ });
  expect(trigger).toBeDisabled();
  expect(trigger).toHaveTextContent('Nothing available');
  expect(await a11yViolations()).toEqual([]);
});
