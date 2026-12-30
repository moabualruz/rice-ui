import { afterEach, describe, expect, test } from 'vitest';

import { isLocalDate, localDateOfPicker, parseDateParts, pickerDateOf, splitLocalDate, todayOf } from './fieldDate';
import { committedDateTime, INCOMPLETE_DATE, isTimeZone, isWallTime, resolveDateTime } from './fieldDateTime';
import { formatMoney, ISO_4217_MINOR_UNITS, minorUnitsOf, minorUnitsToMoney, moneyToMinorUnits, parseMoneyInput } from './fieldMoney';
import { asciiDigits, graphemeLength, multiLine, singleLine } from './fieldText';

const TABLE = { JOD: 3, BHD: 3 };
const amount = (raw: string, currency: string) => {
  const r = parseMoneyInput(raw, currency, { minorUnits: TABLE });
  return r.kind === 'ok' ? r.money.amount : r.kind === 'error' ? r.code : r.kind;
};

describe('money', () => {
  test('a separator alone is not zero', () => {
    expect(['.', ',', 'USD .', '.5', '0'].map((text) => amount(text, 'USD'))).toEqual(['separators', 'separators', 'separators', '0.50', '0.00']);
  });

  test('minor units come from the caller table, then the owned ISO 4217 table, then 2', () => {
    expect(minorUnitsOf('JOD', { JOD: 2 })).toBe(2);
    expect(minorUnitsOf('JOD')).toBe(3);
    expect(minorUnitsOf('IQD')).toBe(3);
    expect(minorUnitsOf('JPY')).toBe(0);
    expect(minorUnitsOf('CLF')).toBe(4);
    expect(minorUnitsOf('USD')).toBe(2);
    expect(minorUnitsOf('not a code')).toBe(2);
    expect(Object.isFrozen(ISO_4217_MINOR_UNITS)).toBe(true);
  });

  test('currency codes resolve only to own entries in the caller and ISO tables', () => {
    expect(minorUnitsOf('constructor')).toBe(2);
    expect(minorUnitsOf('constructor', {})).toBe(2);
    expect(minorUnitsOf('constructor', { ['constructor']: 3 })).toBe(3);
  });

  test('an amount is padded to the currency minor units, never rounded', () => {
    for (const [currency, scale] of [
      ['USD', 2],
      ['JPY', 0],
      ['JOD', 3],
    ] as const) {
      expect(amount('12', currency)).toBe(scale === 0 ? '12' : `12.${'0'.repeat(scale)}`);
      expect(amount(`1.${'1'.repeat(scale + 1)}`, currency)).toBe('minorUnits');
    }
  });

  test('grouping, a decimal comma, Arabic-Indic digits, spaces and the currency code are read', () => {
    expect(amount('1,234.50', 'USD')).toBe('1234.50');
    expect(amount('1.234,50', 'EUR')).toBe('1234.50');
    expect(amount(' 1 234,5 ', 'EUR')).toBe('1234.50');
    expect(amount('1,234', 'USD')).toBe('1234.00');
    expect(amount('1,234,567', 'USD')).toBe('1234567.00');
    expect(amount('12,5', 'USD')).toBe('12.50');
    expect(amount('١٢٣٫٤٥٦', 'JOD')).toBe('123.456');
    expect(amount('۱۲۰۰', 'AED')).toBe('1200.00');
    expect(amount('JOD 7.5', 'JOD')).toBe('7.500');
    expect(amount('0007.10', 'USD')).toBe('7.10');
    expect(amount('.5', 'USD')).toBe('0.50');
    expect(amount('90071992547409.91', 'USD')).toBe('90071992547409.91');
    expect(asciiDigits('٠٩')).toBe('09');
  });

  test('an amount that cannot be represented is a coded rejection', () => {
    expect(amount('12.345', 'USD')).toBe('minorUnits');
    expect(amount('1,250', 'JOD')).toBe('ambiguous');
    expect(amount('1234,567', 'EUR')).toBe('minorUnits');
    expect(amount('0,123', 'EUR')).toBe('minorUnits');
    expect(amount(',123', 'EUR')).toBe('minorUnits');
    expect(amount('1234,567', 'JOD')).toBe('1234.567');
    expect(amount('1234,567,890', 'USD')).toBe('separators');
    expect(amount('1200.5', 'JPY')).toBe('minorUnits');
    expect(amount('-4', 'USD')).toBe('negative');
    expect(amount('12a', 'USD')).toBe('characters');
    expect(amount('1.2.3,4,5', 'USD')).toBe('separators');
    expect(amount('1,23.4', 'USD')).toBe('separators');
    expect(amount('1.2.34', 'USD')).toBe('separators');
    expect(amount('1234,567.5', 'USD')).toBe('separators');
    expect(amount('1234567890123456789', 'USD')).toBe('range');
    expect(amount('', 'USD')).toBe('empty');
    expect(amount('USD', 'USD')).toBe('empty');
  });

  test('the range cap is a parameter and defaults to the safe integer bound', () => {
    const largest = minorUnitsToMoney(BigInt(Number.MAX_SAFE_INTEGER), 'USD');
    expect(parseMoneyInput(largest.amount, 'USD').kind).toBe('ok');
    const outside = minorUnitsToMoney(BigInt(Number.MAX_SAFE_INTEGER) + 1n, 'USD');
    expect(parseMoneyInput(outside.amount, 'USD')).toEqual({ kind: 'error', code: 'range' });
    expect(parseMoneyInput('10.01', 'USD', { maxMinorUnits: 1000n })).toEqual({ kind: 'error', code: 'range' });
    expect(parseMoneyInput('10.00', 'USD', { maxMinorUnits: 1000n }).kind).toBe('ok');
  });

  test('minor units round-trip through bigint', () => {
    expect(moneyToMinorUnits({ amount: '7.250', currency: 'JOD' }, TABLE)).toBe(7250n);
    expect(minorUnitsToMoney(5n, 'USD')).toEqual({ amount: '0.05', currency: 'USD' });
    expect(minorUnitsToMoney(1200n, 'JPY')).toEqual({ amount: '1200', currency: 'JPY' });
    expect(() => moneyToMinorUnits({ amount: '7.2', currency: 'USD' })).toThrow(RangeError);
    expect(() => minorUnitsToMoney(-1n, 'USD')).toThrow(RangeError);
  });

  test('display uses the locale separators and never turns the amount into a number', () => {
    expect(formatMoney({ amount: '90071992547409.91', currency: 'USD' }, 'en-US')).toBe('90,071,992,547,409.91 USD');
    expect(formatMoney({ amount: '1200', currency: 'JPY' }, 'en-US')).toBe('1,200 JPY');
    expect(formatMoney({ amount: '1234.50', currency: 'EUR' }, 'de-DE')).toBe('1.234,50 EUR');
    expect(formatMoney({ amount: '1234.50', currency: 'EUR' }, 'not-a-locale-tag-at-all-xx')).toBe('1,234.50 EUR');
  });
});

describe('local date', () => {
  test('validates the calendar, including leap days', () => {
    expect(isLocalDate('2028-02-29')).toBe(true);
    expect(isLocalDate('2026-02-29')).toBe(false);
    expect(isLocalDate('2000-02-29')).toBe(true);
    expect(isLocalDate('1900-02-29')).toBe(false);
    expect(isLocalDate('2026-04-31')).toBe(false);
    expect(isLocalDate('2026-13-01')).toBe(false);
    expect(isLocalDate('0000-01-01')).toBe(false);
    expect(isLocalDate('2026-1-1')).toBe(false);
  });

  test('reads year, month and day parts', () => {
    expect(parseDateParts({ year: '2028', month: '2', day: '29' })).toEqual({ kind: 'ok', value: '2028-02-29' });
    expect(parseDateParts({ year: '2026', month: '02', day: '29' })).toEqual({ kind: 'error', code: 'invalid' });
    expect(parseDateParts({ year: '26', month: '1', day: '1' })).toEqual({ kind: 'error', code: 'incomplete' });
    expect(parseDateParts({ year: ' ', month: '', day: '' })).toEqual({ kind: 'empty' });
    expect(splitLocalDate('2026-03-08')).toEqual({ year: '2026', month: '03', day: '08' });
    expect(splitLocalDate('nonsense')).toEqual({ year: '', month: '', day: '' });
  });

  describe('picker transport keeps the calendar day in every device zone', () => {
    const previous = process.env.TZ;
    afterEach(() => {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    });
    for (const zone of ['America/Toronto', 'Asia/Amman', 'Pacific/Apia']) {
      test(zone, () => {
        process.env.TZ = zone;
        expect(localDateOfPicker(pickerDateOf('2011-12-30', '2026-01-01'))).toBe('2011-12-30');
        expect(localDateOfPicker(pickerDateOf('0099-01-02', '2026-01-01'))).toBe('0099-01-02');
        expect(localDateOfPicker(pickerDateOf('', '2026-01-01'))).toBe('2026-01-01');
      });
    }
  });

  test('today is the device calendar day', () => {
    expect(todayOf(new Date(2026, 10, 1, 0, 30))).toBe('2026-11-01');
  });
});

describe('zoned date-time', () => {
  test('a unique wall time commits with its explicit zone', () => {
    expect(committedDateTime(resolveDateTime({ localDate: '2026-02-01', localTime: '10:30', zone: 'America/Toronto' }))).toEqual({
      instant: '2026-02-01T15:30:00.000Z',
      zone: 'America/Toronto',
    });
  });

  test('a repeated wall time asks for the occurrence', () => {
    const draft = { localDate: '2026-11-01', localTime: '01:30', zone: 'America/Toronto' };
    const result = resolveDateTime(draft);
    if (result.kind !== 'choice') throw new Error('expected a choice');
    expect(result.reason).toBe('overlap');
    expect(committedDateTime(result)).toBeUndefined();
    expect(result.options.map((o) => [o.localTime, o.offset])).toEqual([
      ['01:30', '-04:00'],
      ['01:30', '-05:00'],
    ]);
    expect(committedDateTime(resolveDateTime({ ...draft, disambiguation: 'later' }))?.instant).toBe('2026-11-01T06:30:00.000Z');
  });

  test('a skipped wall time offers the valid neighbours without moving the draft', () => {
    const draft = { localDate: '2026-03-08', localTime: '02:30', zone: 'America/Toronto' };
    const result = resolveDateTime(draft);
    if (result.kind !== 'choice') throw new Error('expected a choice');
    expect(result.reason).toBe('gap');
    expect(result.selected).toBeNull();
    expect(result.options.map((o) => [o.localTime, o.offset])).toEqual([
      ['01:30', '-05:00'],
      ['03:30', '-04:00'],
    ]);
    expect(committedDateTime(resolveDateTime({ ...draft, disambiguation: 'earlier' }))?.instant).toBe('2026-03-08T06:30:00.000Z');
  });

  test('half-hour changes and a skipped calendar day', () => {
    const halfHour = resolveDateTime({ localDate: '2026-04-05', localTime: '01:45', zone: 'Australia/Lord_Howe' });
    expect(halfHour.kind === 'choice' && halfHour.options.map((o) => o.offset)).toEqual(['+11:00', '+10:30']);
    const skippedDay = resolveDateTime({ localDate: '2011-12-30', localTime: '12:00', zone: 'Pacific/Apia' });
    expect(skippedDay.kind === 'choice' && skippedDay.options.map((o) => o.localDate)).toEqual(['2011-12-29', '2011-12-31']);
  });

  test('empty, partial, impossible and unknown inputs never become instants', () => {
    expect(committedDateTime(resolveDateTime({ localDate: '', localTime: '', zone: 'UTC' }))).toBeNull();
    for (const [draft, code] of [
      [{ localDate: '2026-02-29', localTime: '10:00', zone: 'UTC' }, 'incomplete'],
      [{ localDate: '2026-02-01', localTime: '24:00', zone: 'UTC' }, 'incomplete'],
      [{ localDate: '2026-02-01', localTime: '', zone: 'UTC' }, 'incomplete'],
      [{ localDate: INCOMPLETE_DATE, localTime: '', zone: 'UTC' }, 'incomplete'],
      [{ localDate: INCOMPLETE_DATE, localTime: '10:00', zone: 'UTC' }, 'incomplete'],
      [{ localDate: '2026-02-01', localTime: '10:00', zone: 'America/Not_a_zone' }, 'zone'],
      [{ localDate: '2026-02-01', localTime: '10:00', zone: '+03:00' }, 'zone'],
    ] as const) {
      expect(resolveDateTime(draft)).toEqual({ kind: 'error', code });
      expect(committedDateTime(resolveDateTime(draft))).toBeUndefined();
    }
    expect(isWallTime('23:59')).toBe(true);
    expect(isTimeZone('Europe/Berlin')).toBe(true);
  });
});

describe('text', () => {
  test('commit normalizers keep the content and count graphemes', () => {
    expect(singleLine('  RJ 612\n 4471  ')).toEqual({ kind: 'ok', value: 'RJ 612 4471' });
    expect(multiLine('line one\r\nline two  \n')).toEqual({ kind: 'ok', value: 'line one\nline two' });
    expect(graphemeLength('مرحبا')).toBe(5);
    expect(graphemeLength('é')).toBe(1);
  });
});
