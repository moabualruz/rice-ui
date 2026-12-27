import type { DateTimeFieldProps, MoneyFieldProps, TextFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { committedDateTime, type DateTimeDraft, resolveDateTime } from '@moabualruz/rice-ui-core/fields';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { a11yViolations } from '../test/axe';
import { DateTimeField } from './DateTimeField';
import { MoneyField } from './MoneyField';
import { TextArea, TextField } from './TextField';

test('the renderers take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof DateTimeField>>().toEqualTypeOf<DateTimeFieldProps>();
  expectTypeOf<ComponentProps<typeof MoneyField>>().toEqualTypeOf<MoneyFieldProps>();
  expectTypeOf<ComponentProps<typeof TextField>>().toEqualTypeOf<TextFieldProps>();
});

test('TextField commits the normalized value on Enter and on blur, not while typing', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<TextField label="Name" normalize={(raw) => ({ kind: 'ok', value: raw.trim() })} onCommit={onCommit} />);
  const input = screen.getByRole('textbox', { name: 'Name' });
  await user.type(input, '  Mo ');
  expect(onCommit).not.toHaveBeenCalled();
  expect(input).toHaveValue('  Mo ');
  await user.keyboard('{Enter}');
  expect(onCommit).toHaveBeenLastCalledWith('Mo');
  expect(input).toHaveValue('Mo');
  await user.type(input, ' x');
  await user.tab();
  expect(onCommit).toHaveBeenLastCalledWith('Mo x');
});

test('Enter inside an IME composition picks a candidate and does not commit', async () => {
  const onCommit = vi.fn();
  render(<TextField label="Name" defaultValue="かな" onCommit={onCommit} />);
  const input = screen.getByRole('textbox', { name: 'Name' });
  input.focus();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
  expect(onCommit).not.toHaveBeenCalled();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(onCommit).toHaveBeenCalledWith('かな');
});

test('a rejected commit keeps the text and shows its reason as the error', async () => {
  const user = userEvent.setup();
  render(<TextField label="Code" normalize={() => ({ kind: 'error', code: 'x', message: 'Use digits.' })} />);
  const input = screen.getByRole('textbox', { name: 'Code' });
  await user.type(input, 'ab{Enter}');
  expect(input).toHaveValue('ab');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription('Use digits.');
  await user.type(input, 'c');
  expect(input).not.toHaveAttribute('aria-invalid', 'true');
});

test('a read-only field gives its reason with the description; TextArea commits on blur only', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(
    <>
      <TextField label="Plate" defaultValue="RJ 612" isReadOnly description="As registered." readOnlyReason="Set by the carrier." />
      <TextArea label="Notes" onCommit={onCommit} />
    </>,
  );
  const plate = screen.getByRole('textbox', { name: 'Plate' });
  expect(plate).toHaveAttribute('readonly');
  expect(plate).toHaveAccessibleDescription('As registered. Set by the carrier.');
  const notes = screen.getByRole('textbox', { name: 'Notes' });
  await user.type(notes, 'a{Enter}b');
  expect(onCommit).not.toHaveBeenCalled();
  await user.tab();
  expect(onCommit).toHaveBeenCalledWith('a\nb');
});

const zones = [
  { id: 'America/Toronto', label: 'Toronto' },
  { id: 'UTC', label: 'UTC' },
];

function DateTimeHarness({ initial, onCommit }: { initial: DateTimeDraft; onCommit?: DateTimeFieldProps['onCommit'] }) {
  const [value, setValue] = useState(initial);
  return <DateTimeField label="Pickup" value={value} zones={zones} onChange={setValue} onCommit={onCommit} testID="pickup" focusId="pickup" />;
}

test('DateTimeField commits the instant when the wall clock is left complete, and again on a zone change', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<DateTimeHarness initial={{ localDate: '2026-02-01', localTime: '10:30', zone: 'America/Toronto' }} onCommit={onCommit} />);
  await user.click(screen.getByRole('spinbutton', { name: /hour/i }));
  await user.tab({ shift: true });
  await user.tab({ shift: true });
  await user.tab({ shift: true });
  await user.tab({ shift: true });
  expect(onCommit).toHaveBeenLastCalledWith({ instant: '2026-02-01T15:30:00.000Z', zone: 'America/Toronto' });
  await user.click(screen.getByRole('button', { name: /Pickup time zone/ }));
  await user.click(screen.getByRole('option', { name: 'UTC' }));
  expect(onCommit).toHaveBeenLastCalledWith({ instant: '2026-02-01T10:30:00.000Z', zone: 'UTC' });
});

test('DateTimeField asks which occurrence of a repeated time and commits only the choice', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<DateTimeHarness initial={{ localDate: '2026-11-01', localTime: '01:30', zone: 'America/Toronto' }} onCommit={onCommit} />);
  const ask = screen.getByRole('button', { name: /Pickup at the clock change/ });
  expect(ask).toHaveAccessibleDescription(/happens twice/);
  await user.click(ask);
  await user.click(screen.getByRole('option', { name: '2026-11-01 01:30 (UTC-05:00)' }));
  expect(onCommit).toHaveBeenCalledWith({ instant: '2026-11-01T06:30:00.000Z', zone: 'America/Toronto' });
});

test('DateTimeField explains an incomplete draft, clears to null, and has no clear when locked', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  const { unmount } = render(<DateTimeHarness initial={{ localDate: '2026-02-01', localTime: '', zone: 'UTC' }} onCommit={onCommit} />);
  expect(screen.getByText('Enter a full date and time.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear Pickup' }));
  expect(onCommit).toHaveBeenCalledWith(null);
  expect(screen.queryByRole('button', { name: 'Clear Pickup' })).toBeNull();
  unmount();
  render(<DateTimeField label="Pickup" value={{ localDate: '2026-02-01', localTime: '10:00', zone: 'UTC' }} zones={zones} onChange={() => {}} isReadOnly />);
  expect(screen.queryByRole('button', { name: 'Clear Pickup' })).toBeNull();
});

function MoneyHarness(props: Partial<MoneyFieldProps>) {
  const [value, setValue] = useState(props.value ?? { text: '', currency: 'USD' });
  return <MoneyField label="Amount" currencies={['USD', 'JOD', 'JPY']} minorUnits={{ JOD: 3 }} {...props} value={value} onChange={setValue} testID="amount" />;
}

test('MoneyField previews the exact amount and commits it in canonical form', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<MoneyHarness onCommit={onCommit} />);
  const input = screen.getByRole('textbox', { name: 'Amount' });
  expect(input).toHaveAttribute('inputmode', 'decimal');
  await user.type(input, '1,234.5');
  expect(input).toHaveAccessibleDescription('Exact amount: 1,234.50 USD');
  await user.tab();
  expect(onCommit).toHaveBeenCalledWith({ amount: '1234.50', currency: 'USD' });
  expect(input).toHaveValue('1234.50');
});

test('MoneyField rejects too many decimals for the currency and keeps the text', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<MoneyHarness value={{ text: '', currency: 'JPY' }} onCommit={onCommit} />);
  const input = screen.getByRole('textbox', { name: 'Amount' });
  await user.type(input, '12.5{Enter}');
  expect(onCommit).not.toHaveBeenCalled();
  expect(input).toHaveValue('12.5');
  expect(input).toHaveAccessibleDescription('JPY allows at most 0 decimal places. Amount in JPY, up to 0 decimal places.');
});

test('MoneyField takes the currency from the shared Select unless it is locked', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<MoneyHarness value={{ text: '7.5', currency: 'USD' }} />);
  await user.click(screen.getByRole('button', { name: /Amount currency/ }));
  await user.click(screen.getByRole('option', { name: 'JOD' }));
  expect(screen.getByRole('textbox', { name: 'Amount' })).toHaveAccessibleDescription('Exact amount: 7.500 JOD');
  unmount();
  render(<MoneyHarness value={{ text: '1', currency: 'USD' }} isCurrencyLocked error="Over the limit." />);
  expect(screen.getByRole('button', { name: /Amount currency/ })).toBeDisabled();
  expect(screen.getByText('The currency cannot be changed here.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Amount' })).toHaveAttribute('aria-invalid', 'true');
});

test('inside an Arabic provider the fields speak the catalog, mirror, and pass axe', async () => {
  const { container } = render(
    <I18nProvider locale="ar" messages={{ 'moneyField.currency': 'عملة {label}', 'dateTimeField.zone': 'المنطقة الزمنية ل{label}' }}>
      <MoneyField label="المبلغ" value={{ text: '١٢', currency: 'JOD' }} currencies={['JOD']} minorUnits={{ JOD: 3 }} onChange={() => {}} testID="amount" />
      <DateTimeField label="الاستلام" value={{ localDate: '2026-02-01', localTime: '10:00', zone: 'UTC' }} zones={zones} onChange={() => {}} testID="pickup" />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: /عملة المبلغ/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /المنطقة الزمنية لالاستلام/ })).toBeInTheDocument();
  expect(screen.getByTestId('amount').closest('[dir]')).toHaveAttribute('dir', 'rtl');
  expect(screen.getByRole('textbox', { name: 'المبلغ' })).toHaveAccessibleDescription(/12\.000/);
  expect(await a11yViolations(container)).toEqual([]);
});

test('DateTimeField builds the draft from typed segments and drops an earlier transition choice', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<DateTimeHarness initial={{ localDate: '', localTime: '', zone: 'America/Toronto', disambiguation: 'later' }} onCommit={onCommit} />);
  await user.click(screen.getByRole('spinbutton', { name: /month/i }));
  await user.keyboard('02012026');
  await user.keyboard('1030');
  await user.tab();
  expect(onCommit).toHaveBeenLastCalledWith({ instant: '2026-02-01T15:30:00.000Z', zone: 'America/Toronto' });
});

function DraftHarness({ initial, onCommit }: { initial: DateTimeDraft; onCommit?: DateTimeFieldProps['onCommit'] }) {
  const [value, setValue] = useState(initial);
  const saved = committedDateTime(resolveDateTime(value));
  return (
    <>
      <DateTimeField label="Expires" value={value} zones={zones} onChange={setValue} onCommit={onCommit} />
      <output>{saved === undefined ? 'cannot be saved' : saved === null ? 'never' : saved.instant}</output>
    </>
  );
}
const incomplete = 'Enter a full date and time.';

test('DateTimeField with a date but no time is incomplete, not empty, and Clear empties it', async () => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<DraftHarness initial={{ localDate: '', localTime: '', zone: 'UTC' }} onCommit={onCommit} />);
  const saved = screen.getByRole('status');
  expect(saved).toHaveTextContent('never');
  await user.click(screen.getByRole('spinbutton', { name: /month/i }));
  await user.keyboard('01');
  expect(saved).toHaveTextContent('cannot be saved');
  expect(screen.queryByText(incomplete)).toBeNull();
  await user.keyboard('052027');
  await user.click(document.body);
  expect(saved).toHaveTextContent('cannot be saved');
  expect(screen.getByText(incomplete)).toBeInTheDocument();
  expect(screen.getByRole('spinbutton', { name: /year/i })).toHaveAttribute('aria-valuenow', '2027');
  expect(onCommit).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Clear Expires' }));
  expect(saved).toHaveTextContent('never');
  expect(screen.getByRole('spinbutton', { name: /year/i })).not.toHaveAttribute('aria-valuenow');
  expect(screen.queryByText(incomplete)).toBeNull();
});

test('DateTimeField drops the instant while a part is cleared, also over a zone change, and takes it back when typed again', async () => {
  const user = userEvent.setup();
  render(<DraftHarness initial={{ localDate: '2027-01-05', localTime: '10:30', zone: 'UTC' }} />);
  const saved = screen.getByRole('status');
  expect(saved).toHaveTextContent('2027-01-05T10:30:00.000Z');
  await user.click(screen.getByRole('spinbutton', { name: /month/i }));
  await user.keyboard('{Backspace}');
  expect(saved).toHaveTextContent('cannot be saved');
  await user.click(screen.getByRole('button', { name: /Expires time zone/ }));
  await user.click(screen.getByRole('option', { name: 'Toronto' }));
  expect(saved).toHaveTextContent('cannot be saved');
  expect(screen.getByText(incomplete)).toBeInTheDocument();
  await user.click(screen.getByRole('spinbutton', { name: /month/i }));
  await user.keyboard('01');
  expect(saved).toHaveTextContent('2027-01-05T15:30:00.000Z');
  expect(screen.queryByText(incomplete)).toBeNull();
});

test('a read-only reason that appears after mount is read with the field', async () => {
  const { DateField } = await import('./DateField');
  const view = (readOnly: boolean) => (
    <>
      <TextField label="Plate" defaultValue="RJ 612" isReadOnly={readOnly} readOnlyReason="Set by the carrier." />
      <DateField label="Due" value="2026-01-01" onChange={() => {}} isReadOnly={readOnly} readOnlyReason="Locked by the invoice." />
    </>
  );
  const { rerender } = render(view(false));
  expect(screen.getByRole('textbox', { name: 'Plate' })).not.toHaveAccessibleDescription(/Set by the carrier/);
  rerender(view(true));
  expect(screen.getByRole('textbox', { name: 'Plate' })).toHaveAccessibleDescription('Set by the carrier.');
  expect(screen.getByRole('spinbutton', { name: /month/i })).toHaveAccessibleDescription(/Locked by the invoice\./);
});

test('a FocusRegistryProvider focuses a field by its focusId, even one that mounts later', async () => {
  const { createFocusRegistry, FocusRegistryProvider } = await import('@moabualruz/rice-ui-core/fields');
  const { DateField } = await import('./DateField');
  const registry = createFocusRegistry();
  const view = (withMoney: boolean) => (
    <FocusRegistryProvider registry={registry}>
      <TextField label="Name" focusId="name" />
      <TextArea label="Notes" focusId="notes" />
      <DateField label="Due" value="" onChange={() => {}} focusId="due" />
      <DateTimeHarness initial={{ localDate: '', localTime: '', zone: 'UTC' }} />
      {withMoney ? <MoneyField label="Amount" value={{ text: '', currency: 'USD' }} currencies={['USD']} onChange={() => {}} focusId="amount" /> : null}
    </FocusRegistryProvider>
  );
  const { rerender } = render(view(false));
  registry.request('name');
  expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  registry.request('notes');
  expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveFocus();
  registry.request('due');
  expect(document.activeElement?.getAttribute('role')).toBe('spinbutton');
  expect(registry.request('amount')).toBe(false);
  rerender(view(true));
  expect(screen.getByRole('textbox', { name: 'Amount' })).toHaveFocus();
});
