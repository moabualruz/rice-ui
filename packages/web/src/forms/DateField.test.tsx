import type { DateFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { a11yViolations } from '../test/axe';
import { DateField } from './DateField';

function Controlled(props: Partial<DateFieldProps> & { onValue?: (v: string) => void }) {
  const [value, setValue] = useState(props.value ?? '');
  return (
    <DateField
      label="Departure"
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next);
        props.onValue?.(next);
      }}
    />
  );
}

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof DateField>>().toEqualTypeOf<DateFieldProps>();
});

test('the segments are spin buttons in a group named by the label, with the description tied to them', () => {
  render(<DateField label="Departure" description="The day you leave." value="2026-03-08" onChange={() => {}} />);
  const group = screen.getByRole('group', { name: 'Departure' });
  expect(group).toBeInTheDocument();
  const year = screen.getByRole('spinbutton', { name: /year/i });
  expect(year).toHaveAttribute('aria-valuenow', '2026');
  // React Aria ties the description to the first segment in locale order (month in en-US).
  expect(screen.getByRole('spinbutton', { name: /month/i })).toHaveAccessibleDescription(/The day you leave\./);
});

test('typing a full date emits the ISO local date; a partial entry emits nothing', async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Controlled onValue={onValue} />);
  await user.click(screen.getByRole('spinbutton', { name: /month/i }));
  await user.keyboard('03');
  expect(onValue).not.toHaveBeenCalled();
  await user.keyboard('08');
  expect(onValue).not.toHaveBeenCalled();
  await user.keyboard('2026');
  expect(onValue).toHaveBeenLastCalledWith('2026-03-08');
});

const month = () => screen.getByRole('spinbutton', { name: /month/i });
const missing = 'Enter a year, a month and a day.';

test('clearing one part of a date empties the value at once, and says what is missing after focus leaves', async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Controlled value="2027-01-05" onValue={onValue} />);
  await user.click(month());
  await user.keyboard('{Backspace}');
  expect(onValue.mock.calls).toEqual([['']]);
  expect(screen.getByRole('spinbutton', { name: /year/i })).toHaveAttribute('aria-valuenow', '2027');
  expect(month()).not.toHaveAttribute('aria-valuenow');
  expect(screen.queryByText(missing)).toBeNull();
  await user.click(document.body);
  expect(month()).toHaveAttribute('aria-invalid', 'true');
  expect(month()).toHaveAccessibleDescription(new RegExp(missing));
});

test('typing the cleared part back gives the same date again', async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Controlled value="2027-01-05" onValue={onValue} />);
  await user.click(month());
  await user.keyboard('{Backspace}01');
  await user.click(document.body);
  expect(onValue.mock.calls).toEqual([[''], ['2027-01-05']]);
  expect(screen.queryByText(missing)).toBeNull();
});

test('a half typed date says what is missing, and erasing it leaves an empty field without an error', async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Controlled onValue={onValue} />);
  await user.click(month());
  await user.keyboard('03');
  await user.click(document.body);
  expect(screen.getByText(missing)).toBeInTheDocument();
  await user.click(month());
  await user.keyboard('{Backspace}');
  await user.click(document.body);
  expect(screen.queryByText(missing)).toBeNull();
  expect(onValue).not.toHaveBeenCalled();
});

test('the words about a partial date wait until a click on a button below has arrived', async () => {
  const user = userEvent.setup();
  const seen = vi.fn();
  render(
    <>
      <Controlled value="2027-01-05" />
      <button type="button" onClick={() => seen(screen.queryByText(missing))}>
        Cancel
      </button>
    </>,
  );
  await user.click(month());
  await user.keyboard('{Backspace}');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(seen).toHaveBeenCalledWith(null);
  expect(await screen.findByText(missing)).toBeInTheDocument();
});

test('a date that does not exist empties the value until the field corrects it on blur', async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Controlled value="2027-02-28" onValue={onValue} />);
  await user.click(screen.getByRole('spinbutton', { name: /day/i }));
  await user.keyboard('30');
  expect(onValue).toHaveBeenLastCalledWith('');
  await user.click(document.body);
  expect(onValue).toHaveBeenLastCalledWith('2027-02-28');
  expect(screen.getByRole('spinbutton', { name: /day/i })).toHaveAttribute('aria-valuenow', '28');
});

test('a reset to the same date fills the cleared part again; a re-render does not', async () => {
  const user = userEvent.setup();
  function Resettable() {
    const [value, setValue] = useState('2027-01-05');
    const [count, setCount] = useState(0);
    return (
      <>
        <DateField label="Departure" value={value} onChange={setValue} />
        <button type="button" onClick={() => setCount(count + 1)}>
          Count
        </button>
        <button type="button" onClick={() => setValue('2027-01-05')}>
          Reset
        </button>
      </>
    );
  }
  render(<Resettable />);
  await user.click(month());
  await user.keyboard('{Backspace}');
  await user.click(screen.getByRole('button', { name: 'Count' }));
  expect(month()).not.toHaveAttribute('aria-valuenow');
  await user.click(screen.getByRole('button', { name: 'Reset' }));
  expect(month()).toHaveAttribute('aria-valuenow', '1');
  expect(screen.queryByText(missing)).toBeNull();
});

test('an error marks the field invalid and is announced through its description', () => {
  render(<DateField label="Departure" value="" error="Choose a day after today." onChange={() => {}} />);
  const month = screen.getByRole('spinbutton', { name: /month/i });
  expect(month).toHaveAttribute('aria-invalid', 'true');
  expect(month).toHaveAccessibleDescription(/Choose a day after today\./);
  expect(document.querySelector('[data-icon="i-alert"]')).toHaveAttribute('aria-hidden', 'true');
});

test('a read-only field stays focusable, cannot change and says why', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<DateField label="Departure" value="2026-03-08" isReadOnly readOnlyReason="Booked trips keep their date." onChange={onChange} />);
  const day = screen.getByRole('spinbutton', { name: /day/i });
  expect(day).toHaveAttribute('aria-readonly', 'true');
  expect(screen.getByRole('spinbutton', { name: /month/i })).toHaveAccessibleDescription(/Booked trips keep their date\./);
  await user.click(day);
  await user.keyboard('{ArrowUp}');
  expect(onChange).not.toHaveBeenCalled();
});

test('inside an Arabic provider the field is right to left and the required word comes from the catalog', async () => {
  const { container } = render(
    <I18nProvider locale="ar" messages={{ 'field.required': 'مطلوب' }}>
      <DateField label="تاريخ المغادرة" value="2026-03-08" isRequired onChange={() => {}} testID="departure" />
    </I18nProvider>,
  );
  expect(screen.getByText('(مطلوب)')).toBeInTheDocument();
  expect(screen.getByTestId('departure').closest('[dir]')).toHaveAttribute('dir', 'rtl');
  expect(await a11yViolations(container)).toEqual([]);
});

test('axe finds no violations in any state', async () => {
  render(
    <>
      <DateField label="A" value="" onChange={() => {}} description="d" />
      <DateField label="B" value="2026-01-01" error="bad" isRequired onChange={() => {}} />
      <DateField label="C" value="2026-01-01" isDisabled onChange={() => {}} />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
