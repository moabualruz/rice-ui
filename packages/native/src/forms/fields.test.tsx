import type { DateFieldProps, DateTimeFieldProps, MoneyFieldProps, TextFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { committedDateTime, type DateTimeDraft, resolveDateTime } from '@moabualruz/rice-ui-core/fields';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { type ComponentProps, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import { I18nProvider } from '../I18nProvider';
import { DateField } from './DateField';
import { DateTimeField } from './DateTimeField';
import { MoneyField } from './MoneyField';
import { TextField } from './TextField';

// The platform picker is a native view; the double records its props and lets a test pick a value.
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: (props: { testID: string; value: Date; onValueChange: (e: unknown, d: Date) => void; onDismiss: () => void; mode: string }) => (
      <Pressable
        testID={props.testID}
        accessibilityLabel={`picker ${props.mode} ${props.value.toISOString()}`}
        onPress={() => props.onValueChange({}, (globalThis as { nextPick?: Date }).nextPick ?? props.value)}
      />
    ),
  };
});
const pick = (date: Date) => {
  (globalThis as { nextPick?: Date }).nextPick = date;
};

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
afterEach(() => {
  announce.mockClear();
  Platform.OS = 'ios';
  jest.useRealTimers();
});
const directionOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).direction;

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [
  Equal<ComponentProps<typeof DateField>, DateFieldProps>,
  Equal<ComponentProps<typeof DateTimeField>, DateTimeFieldProps>,
  Equal<ComponentProps<typeof MoneyField>, MoneyFieldProps>,
  Equal<ComponentProps<typeof TextField>, TextFieldProps>,
] = [true, true, true, true];

test('the renderers take exactly the shared contract props', () => {
  expect(sameProps).toEqual([true, true, true, true]);
});

describe('TextField commit', () => {
  test('normalizes once on blur, keeps the raw text while typing, and reports focus after the commit', async () => {
    const onCommit = jest.fn();
    const onFocusChange = jest.fn();
    await render(<TextField label="Name" defaultValue="" normalize={(raw) => ({ kind: 'ok', value: raw.trim() })} onCommit={onCommit} onFocusChange={onFocusChange} />);
    const input = screen.getByLabelText('Name');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '  Mo  ');
    expect(input.props.value).toBe('  Mo  ');
    expect(onCommit).not.toHaveBeenCalled();
    await fireEvent(input, 'blur');
    expect(onCommit).toHaveBeenCalledWith('Mo');
    expect(screen.getByLabelText('Name').props.value).toBe('Mo');
    expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
  });

  test('a rejected commit keeps the text and shows its reason as the error', async () => {
    await render(<TextField label="Code" defaultValue="" normalize={() => ({ kind: 'error', code: 'x', message: 'Use digits.' })} />);
    const input = screen.getByLabelText('Code');
    await fireEvent.changeText(input, 'ab');
    await fireEvent(input, 'blur');
    expect(screen.getByTestId('field-error-text')).toHaveTextContent('Use digits.');
    expect(screen.getByLabelText('Code').props.accessibilityHint).toBe('Error: Use digits.');
    expect(announce).toHaveBeenCalledWith('Error: Use digits.');
    await fireEvent.changeText(input, 'abc');
    expect(screen.getByTestId('field-error-text')).toHaveTextContent('');
  });

  test('a read-only field says so in its name, gives its reason, never raises a keyboard and never changes', async () => {
    const onChangeText = jest.fn();
    await render(<TextField label="Plate" value="RJ 612" isReadOnly readOnlyReason="Set by the carrier." onChange={onChangeText} />);
    const input = screen.getByLabelText('Plate, read only');
    expect(input.props.editable).toBe(false);
    expect(input.props.showSoftInputOnFocus).toBe(false);
    expect(input.props.accessibilityHint).toBe('Set by the carrier.');
    await fireEvent.changeText(input, 'x');
    expect(onChangeText).not.toHaveBeenCalled();
  });

  test('an iPhone number pad gets a Done bar; iPad and Android do not', async () => {
    await render(<TextField label="Count" inputMode="numeric" />);
    expect(screen.getByLabelText('Count').props.inputAccessoryViewID).toMatch(/^rice-done-/);
    expect(screen.getByTestId('done-accessory', { includeHiddenElements: true })).toBeTruthy();
    Platform.OS = 'android';
    await render(<TextField label="Other" inputMode="numeric" />);
    expect(screen.getByLabelText('Other').props.inputAccessoryViewID).toBeUndefined();
  });
});

function DateHarness(props: Partial<DateFieldProps> & { onValue?: (v: string) => void }) {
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

describe('DateField', () => {
  test('labelled year, month and day boxes commit a complete date when focus leaves the group', async () => {
    jest.useFakeTimers();
    const onValue = jest.fn();
    const onFocusChange = jest.fn();
    await render(<DateHarness onValue={onValue} onFocusChange={onFocusChange} />);
    const year = screen.getByLabelText('Departure, Year');
    await fireEvent(year, 'focus');
    await fireEvent.changeText(year, '2026');
    const month = screen.getByLabelText('Departure, Month');
    await fireEvent.changeText(month, '٠٣');
    expect(month.props.value).toBe('03');
    const day = screen.getByLabelText('Departure, Day');
    await fireEvent.changeText(day, '8');
    expect(onValue).not.toHaveBeenCalled();
    await fireEvent(day, 'blur');
    await act(() => jest.runAllTimers());
    expect(onValue).toHaveBeenCalledWith('2026-03-08');
    expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
    expect(screen.getByRole('button', { name: /Choose Departure on a calendar, 2026-03-08/ })).toBeTruthy();
  });

  test('an impossible or partial date is a coded error that keeps the entry', async () => {
    jest.useFakeTimers();
    const onValue = jest.fn();
    await render(<DateHarness onValue={onValue} />);
    await fireEvent.changeText(screen.getByLabelText('Departure, Year'), '2026');
    await fireEvent.changeText(screen.getByLabelText('Departure, Month'), '2');
    await fireEvent.changeText(screen.getByLabelText('Departure, Day'), '30');
    await fireEvent(screen.getByLabelText('Departure, Day'), 'blur');
    await act(() => jest.runAllTimers());
    expect(screen.getByTestId('field-error-text')).toHaveTextContent('This date does not exist.');
    await fireEvent.changeText(screen.getByLabelText('Departure, Day'), '');
    await fireEvent(screen.getByLabelText('Departure, Day'), 'blur');
    await act(() => jest.runAllTimers());
    expect(screen.getByTestId('field-error-text')).toHaveTextContent('Enter a year, a month and a day.');
    expect(onValue).not.toHaveBeenCalled();
  });

  test('clearing one part of a date empties the value at once and keeps the other parts', async () => {
    jest.useFakeTimers();
    const onValue = jest.fn();
    await render(<DateHarness value="2027-01-05" onValue={onValue} />);
    await fireEvent.changeText(screen.getByLabelText('Departure, Month'), '');
    expect(onValue.mock.calls).toEqual([['']]);
    expect(screen.getByLabelText('Departure, Year').props.value).toBe('2027');
    await fireEvent(screen.getByLabelText('Departure, Month'), 'blur');
    await act(() => jest.runAllTimers());
    expect(screen.getByTestId('field-error-text')).toHaveTextContent('Enter a year, a month and a day.');
    await fireEvent.changeText(screen.getByLabelText('Departure, Month'), '1');
    await fireEvent(screen.getByLabelText('Departure, Month'), 'blur');
    await act(() => jest.runAllTimers());
    expect(onValue.mock.calls).toEqual([[''], ['2027-01-05']]);
  });

  test('the calendar sheet sets the day on Done and leaves it when the sheet closes (iOS)', async () => {
    const onValue = jest.fn();
    await render(<DateHarness value="2026-03-08" onValue={onValue} />);
    await fireEvent.press(screen.getByRole('button', { name: /Choose Departure on a calendar/ }));
    expect(screen.getByLabelText(/picker date 2026-03-08T12:00:00.000Z/)).toBeTruthy();
    pick(new Date(Date.UTC(2026, 3, 1, 12)));
    await fireEvent.press(screen.getByTestId('picker-date'));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(onValue).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /Choose Departure on a calendar/ }));
    await fireEvent.press(screen.getByTestId('picker-date'));
    await fireEvent.press(screen.getByTestId('picker-done'));
    expect(onValue).toHaveBeenCalledWith('2026-04-01');
  });

  test('on Android the system dialog sets the day directly', async () => {
    Platform.OS = 'android';
    const onValue = jest.fn();
    await render(<DateHarness onValue={onValue} />);
    expect(screen.queryByTestId('picker-date')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /Choose Departure on a calendar, Choose a date/ }));
    pick(new Date(Date.UTC(2011, 11, 30, 12)));
    await fireEvent.press(screen.getByTestId('picker-date'));
    expect(onValue).toHaveBeenCalledWith('2011-12-30');
    expect(screen.queryByTestId('picker-date')).toBeNull();
  });

  test('read-only and disabled fields cannot change; an outside value is adopted', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<DateField label="Due" value="2026-01-02" isReadOnly readOnlyReason="Locked." onChange={onChange} />);
    expect(screen.getByLabelText('Due, Year, read only').props.editable).toBe(false);
    expect(screen.getByLabelText('Due, Year, read only').props.accessibilityHint).toBe('Locked.');
    await fireEvent.press(screen.getByRole('button', { name: /read only/ }));
    expect(screen.queryByTestId('picker-date')).toBeNull();
    await rerender(<DateField label="Due" value="2027-05-06" isDisabled onChange={onChange} error="Server says no." />);
    expect(screen.getByLabelText('Due, Year').props.value).toBe('2027');
    expect(screen.getByTestId('field-error-text')).toHaveTextContent('Server says no.');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('inside an Arabic provider the words come from the catalog and the field lays out right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'dateField.year': 'السنة', 'field.required': 'مطلوب' }}>
        <DateField label="المغادرة" value="" isRequired onChange={() => {}} testID="departure" />
      </I18nProvider>,
    );
    expect(screen.getByLabelText('المغادرة, السنة, مطلوب')).toBeTruthy();
    expect(directionOf('departure')).toBe('rtl');
  });
});

function DateTimeHarness({ initial, onCommit }: { initial: DateTimeDraft; onCommit: DateTimeFieldProps['onCommit'] }) {
  const [value, setValue] = useState(initial);
  const zones = [
    { id: 'America/Toronto', label: 'Toronto' },
    { id: 'UTC', label: 'UTC' },
  ];
  return <DateTimeField label="Pickup" value={value} zones={zones} onChange={setValue} onCommit={onCommit} testID="pickup" />;
}

describe('DateTimeField', () => {
  test('a time from the picker commits the instant in the chosen zone', async () => {
    const onCommit = jest.fn();
    await render(<DateTimeHarness initial={{ localDate: '2026-02-01', localTime: '', zone: 'America/Toronto' }} onCommit={onCommit} />);
    expect(screen.getAllByTestId('field-error-text').at(-1)).toHaveTextContent('Enter a full date and time.');
    await fireEvent.press(screen.getByRole('button', { name: /Pickup time, Choose a time/ }));
    const seed = new Date(Date.UTC(2026, 1, 1, 10, 30));
    pick(seed);
    await fireEvent.press(screen.getByTestId('picker-time'));
    await fireEvent.press(screen.getByTestId('picker-done'));
    expect(onCommit).toHaveBeenLastCalledWith({ instant: '2026-02-01T15:30:00.000Z', zone: 'America/Toronto' });
    await fireEvent.press(screen.getByRole('button', { name: /Pickup time zone, Toronto/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'UTC' }));
    expect(onCommit).toHaveBeenLastCalledWith({ instant: '2026-02-01T10:30:00.000Z', zone: 'UTC' });
  });

  test('a repeated time asks which occurrence; only the choice commits', async () => {
    const onCommit = jest.fn();
    await render(<DateTimeHarness initial={{ localDate: '2026-11-01', localTime: '01:30', zone: 'America/Toronto' }} onCommit={onCommit} />);
    const ask = screen.getByRole('button', { name: /Pickup at the clock change, Choose the time you mean/ });
    expect(ask.props.accessibilityHint).toMatch(/happens twice/);
    await fireEvent.press(ask);
    await fireEvent.press(screen.getByRole('radio', { name: '2026-11-01 01:30 (UTC-05:00)' }));
    expect(onCommit).toHaveBeenCalledWith({ instant: '2026-11-01T06:30:00.000Z', zone: 'America/Toronto' });
  });

  test('a day typed in part is incomplete, not empty, and Clear empties the boxes', async () => {
    jest.useFakeTimers();
    let draft: DateTimeDraft = { localDate: '', localTime: '', zone: 'UTC' };
    const saved = () => committedDateTime(resolveDateTime(draft));
    function Harness() {
      const [value, setValue] = useState(draft);
      draft = value;
      return <DateTimeField label="Expires" value={value} zones={[{ id: 'UTC', label: 'UTC' }]} onChange={setValue} />;
    }
    await render(<Harness />);
    expect(saved()).toBeNull();
    const month = () => screen.getByLabelText('Expires date, Month');
    await fireEvent(month(), 'focus');
    await fireEvent.changeText(month(), '1');
    expect(saved()).toBeUndefined();
    expect(screen.queryByText('Enter a full date and time.')).toBeNull();
    await fireEvent(month(), 'blur');
    await act(() => jest.runAllTimers());
    expect(saved()).toBeUndefined();
    expect(month().props.value).toBe('1');
    expect(screen.getByText('Enter a full date and time.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Choose Expires date on a calendar, Choose a date/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear Expires' }));
    expect(saved()).toBeNull();
    expect(month().props.value).toBe('');
    expect(screen.queryByText('Enter a year, a month and a day.')).toBeNull();
    expect(screen.queryByText('Enter a full date and time.')).toBeNull();
  });

  test('clear empties the draft and commits null; an incomplete draft explains itself', async () => {
    const onCommit = jest.fn();
    await render(<DateTimeHarness initial={{ localDate: '2026-02-01', localTime: '', zone: 'UTC' }} onCommit={onCommit} />);
    expect(screen.getAllByTestId('field-error-text').at(-1)).toHaveTextContent('Enter a full date and time.');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear Pickup' }));
    expect(onCommit).toHaveBeenCalledWith(null);
    expect(screen.queryByRole('button', { name: 'Clear Pickup' })).toBeNull();
  });

  test('a locked field offers no clear and no picker, and mirrors in an Arabic provider', async () => {
    await render(
      <I18nProvider locale="ar">
        <DateTimeField
          label="Pickup"
          value={{ localDate: '2026-02-01', localTime: '10:00', zone: 'UTC' }}
          zones={[{ id: 'UTC', label: 'UTC' }]}
          onChange={() => {}}
          isReadOnly
          testID="pickup"
        />
      </I18nProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Clear Pickup' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /Pickup time, 10:00, read only/ }));
    expect(screen.queryByTestId('picker-time')).toBeNull();
    expect(directionOf('pickup')).toBe('rtl');
  });
});

function MoneyHarness(props: Partial<MoneyFieldProps>) {
  const [value, setValue] = useState(props.value ?? { text: '', currency: 'USD' });
  return <MoneyField label="Amount" currencies={['USD', 'JOD', 'JPY']} minorUnits={{ JOD: 3 }} {...props} value={value} onChange={setValue} />;
}

describe('MoneyField', () => {
  test('commits the exact amount in canonical form and previews it while typing', async () => {
    const onCommit = jest.fn();
    await render(<MoneyHarness onCommit={onCommit} />);
    const input = screen.getByLabelText('Amount');
    expect(input.props.keyboardType).toBe('decimal-pad');
    await fireEvent.changeText(input, '1,234.5');
    expect(screen.getByLabelText('Amount').props.accessibilityHint).toBe('Exact amount: 1,234.50 USD');
    await fireEvent(input, 'blur');
    expect(onCommit).toHaveBeenCalledWith({ amount: '1234.50', currency: 'USD' });
    expect(screen.getByLabelText('Amount').props.value).toBe('1234.50');
  });

  test('too many decimals for the currency is a rejection that keeps the text', async () => {
    const onCommit = jest.fn();
    await render(<MoneyHarness value={{ text: '', currency: 'JPY' }} onCommit={onCommit} />);
    const input = screen.getByLabelText('Amount');
    await fireEvent.changeText(input, '12.5');
    await fireEvent(input, 'blur');
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getAllByTestId('field-error-text')[0]).toHaveTextContent('JPY allows at most 0 decimal places.');
    expect(screen.getByLabelText('Amount').props.value).toBe('12.5');
    await fireEvent.changeText(input, '');
    await fireEvent(input, 'blur');
    expect(onCommit).toHaveBeenCalledWith(null);
  });

  test('the currency comes from the shared Select unless it is locked', async () => {
    await render(<MoneyHarness value={{ text: '7.5', currency: 'USD' }} />);
    await fireEvent.press(screen.getByRole('button', { name: /Amount currency, USD/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'JOD' }));
    expect(screen.getByLabelText('Amount').props.accessibilityHint).toBe('Exact amount: 7.500 JOD');
    await render(<MoneyHarness value={{ text: '1', currency: 'USD' }} isCurrencyLocked />);
    expect(screen.getAllByRole('button', { name: /Amount currency, USD/ }).at(-1)?.props.accessibilityHint).toBe('The currency cannot be changed here.');
  });

  test('inside an Arabic provider the words come from the catalog and the field lays out right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'moneyField.currency': 'عملة {label}' }}>
        <View>
          <MoneyField label="المبلغ" value={{ text: '', currency: 'JOD' }} currencies={['JOD']} onChange={() => {}} testID="amount" />
        </View>
      </I18nProvider>,
    );
    expect(screen.getByRole('button', { name: /عملة المبلغ/ })).toBeTruthy();
    expect(directionOf('amount')).toBe('rtl');
  });
});

test('TextField takes its read-only and Done words from the labels prop', async () => {
  await render(<TextField label="Plate" value="RJ" isReadOnly labels={{ readOnly: 'locked' }} />);
  expect(screen.getByLabelText('Plate, locked')).toBeTruthy();
  await render(<TextField label="Count" inputMode="numeric" labels={{ done: 'Finish' }} />);
  expect(screen.getByRole('button', { name: 'Finish', includeHiddenElements: true })).toBeTruthy();
});

test('TextField maps the shared contract: validate after a change, masking, input mode, autofill off', async () => {
  await render(<TextField label="Port" validate={(v) => (/^\d+$/.test(v) ? null : 'Digits only.')} inputMode="numeric" isMasked autoComplete="off" />);
  const input = screen.getByLabelText('Port');
  expect(screen.getByTestId('field-error-text')).toHaveTextContent('');
  expect(input.props).toMatchObject({ keyboardType: 'number-pad', secureTextEntry: true, textContentType: 'none', importantForAutofill: 'no' });
  await fireEvent.changeText(input, 'ab');
  expect(screen.getByTestId('field-error-text')).toHaveTextContent('Digits only.');
  await fireEvent.changeText(input, '80');
  expect(screen.getByTestId('field-error-text')).toHaveTextContent('');
});
