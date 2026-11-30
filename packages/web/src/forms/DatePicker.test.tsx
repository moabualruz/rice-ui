import { CalendarDate, CalendarDateTime } from '@internationalized/date';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { DatePicker } from './DatePicker';

test('a named group of spin button segments steps with the arrow keys', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<DatePicker label="Expires on" defaultValue={new CalendarDate(2026, 12, 30)} onChange={change} />);
  const group = screen.getByRole('group', { name: 'Expires on' });
  const day = within(group).getByRole('spinbutton', { name: /day/i });
  expect(day).toHaveAttribute('aria-valuenow', '30');
  await user.click(day);
  await user.keyboard('{ArrowUp}');
  expect(change).toHaveBeenLastCalledWith(new CalendarDate(2026, 12, 31));
  expect(screen.getByRole('button', { name: /Open calendar/ })).toBeInTheDocument();
});

test('the calendar dialog opens, moves by day with the arrows, chooses with Enter and closes', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<DatePicker label="Expires on" defaultValue={new CalendarDate(2026, 12, 10)} onChange={change} labels={{ openCalendar: 'Pick', nextMonth: 'Later' }} />);
  await user.click(screen.getByRole('button', { name: /Pick/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Calendar' });
  expect(within(dialog).getByRole('grid')).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Later' })).toBeInTheDocument();
  await user.keyboard('{ArrowRight}');
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenLastCalledWith(new CalendarDate(2026, 12, 11));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('minute granularity adds hour and minute segments', () => {
  render(<DatePicker label="Starts at" granularity="minute" defaultValue={new CalendarDateTime(2026, 12, 1, 9, 30)} />);
  const group = screen.getByRole('group', { name: 'Starts at' });
  expect(within(group).getByRole('spinbutton', { name: /hour/i })).toBeInTheDocument();
  expect(within(group).getByRole('spinbutton', { name: /minute/i })).toBeInTheDocument();
});

test('an out of range value is invalid with the message; required and disabled are exposed', () => {
  render(
    <>
      <DatePicker label="Bounded" defaultValue={new CalendarDate(2027, 3, 1)} maxValue={new CalendarDate(2027, 1, 31)} errorMessage="Too late." />
      <DatePicker label="Required" isRequired isInvalid errorMessage="Choose a date." />
      <DatePicker label="Off" isDisabled />
    </>,
  );
  expect(screen.getByText('Too late.')).toBeInTheDocument();
  expect(screen.getByText('Choose a date.')).toBeInTheDocument();
  expect(screen.getByText('(required)')).toBeInTheDocument();
  const off = screen.getByRole('group', { name: 'Off' });
  expect(within(off).getByRole('button')).toBeDisabled();
});

test('axe finds no violations, closed and open', async () => {
  const user = userEvent.setup();
  render(<DatePicker label="Expires on" defaultValue={new CalendarDate(2026, 12, 10)} description="Optional." />);
  expect(await a11yViolations()).toEqual([]);
  await user.click(screen.getByRole('button', { name: /Open calendar/ }));
  await screen.findByRole('dialog');
  expect(await a11yViolations()).toEqual([]);
});
