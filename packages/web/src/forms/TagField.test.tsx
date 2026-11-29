import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { TagField } from './TagField';

const input = () => screen.getByRole('textbox', { name: 'Models, add a tag' });
const tagNames = () =>
  within(screen.getByRole('grid', { name: 'Models' }))
    .queryAllByRole('row')
    .map((row) => row.textContent?.replace('×', ''));

test('Enter and comma add a trimmed tag, Backspace on an empty input removes the last one', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<TagField label="Models" defaultValue={['a']} onChange={change} />);
  await user.type(input(), ' b {Enter}');
  await user.type(input(), 'c,');
  expect(tagNames()).toEqual(['a', 'b', 'c']);
  expect(change).toHaveBeenLastCalledWith(['a', 'b', 'c']);
  await user.keyboard('{Enter}');
  expect(tagNames()).toHaveLength(3);
  await user.keyboard('{Backspace}');
  expect(tagNames()).toEqual(['a', 'b']);
});

test('a tag is removed by its named button and by Delete on the focused tag', async () => {
  const user = userEvent.setup();
  render(<TagField label="Models" defaultValue={['a', 'b', 'c']} />);
  await user.click(screen.getByRole('button', { name: 'Remove b' }));
  expect(tagNames()).toEqual(['a', 'c']);
  await user.click(screen.getByRole('row', { name: 'a' }));
  await user.keyboard('{Delete}');
  expect(tagNames()).toEqual(['c']);
});

test('pasting a list adds many; duplicates, over-long values and values past the limit are refused and said', async () => {
  render(<TagField label="Models" defaultValue={['a']} max={3} maxLength={4} />);
  fireEvent.paste(input(), { clipboardData: { getData: () => 'A, b\nlonger, c, d' } });
  expect(tagNames()).toEqual(['a', 'b', 'c']);
  expect(screen.getByRole('status')).toHaveTextContent('A is already added longer is too long d was not added: the limit is reached');
  fireEvent.paste(input(), { clipboardData: { getData: () => 'plain' } });
  expect(tagNames()).toHaveLength(3);
});

test('blur commits the typed text; a controlled value follows the prop', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const { rerender } = render(<TagField label="Models" value={['x']} onChange={change} />);
  await user.type(input(), 'y');
  await user.tab();
  expect(change).toHaveBeenLastCalledWith(['x', 'y']);
  expect(tagNames()).toEqual(['x']);
  rerender(<TagField label="Models" value={['x', 'y']} onChange={change} />);
  expect(tagNames()).toEqual(['x', 'y']);
});

test('description, error, required and disabled are exposed', () => {
  render(<TagField label="Models" defaultValue={['a']} description="Model ids" errorMessage="Too few" isRequired isDisabled placeholder="Add" />);
  const box = input();
  expect(box).toHaveAccessibleDescription('Model ids Too few');
  expect(box).toHaveAttribute('aria-invalid', 'true');
  expect(box).toHaveAttribute('aria-required', 'true');
  expect(box).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Remove a' })).toBeNull();
  expect(screen.getByText('(required)', { exact: false })).toBeInTheDocument();
});

test('axe finds no violations, with and without tags', async () => {
  render(
    <>
      <TagField label="Models" defaultValue={['a', 'b']} description="Model ids" />
      <TagField label="Empty" placeholder="Add a model" />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});

test('commit keys do nothing while an input method is composing', () => {
  render(<TagField label="Models" />);
  fireEvent.change(input(), { target: { value: 'にほん' } });
  fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
  fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 });
  fireEvent.keyDown(input(), { key: ',', isComposing: true });
  expect(screen.queryAllByRole('row')).toHaveLength(0);
  expect(input()).toHaveValue('にほん');
  fireEvent.keyDown(input(), { key: 'Enter' });
  expect(tagNames()).toEqual(['にほん']);
});

test('a pasted list replaces the selected draft text instead of being appended to it', async () => {
  const user = userEvent.setup();
  render(<TagField label="Models" />);
  await user.type(input(), 'abc');
  (input() as HTMLInputElement).setSelectionRange(0, 3);
  await user.paste('x,y');
  expect(tagNames()).toEqual(['x', 'y']);
  await user.type(input(), 'keep-');
  (input() as HTMLInputElement).setSelectionRange(5, 5);
  await user.paste('me,too');
  expect(tagNames()).toEqual(['x', 'y', 'keep-me', 'too']);
});
