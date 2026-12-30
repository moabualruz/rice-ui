import { asciiDigits } from './fieldText.js';

// Exact money entry. An amount stays a decimal string with exactly the currency's minor units and is converted only
// through bigint: no binary floating point, no rounding, no truncation. An amount with too many decimals is an explained
// rejection that keeps the typed text. The minor units of a currency come from the caller's table first, then from the
// owned ISO 4217 table below (the same on every JavaScript engine, Hermes included), then 2. Parsers return stable codes; MoneyField turns them into words. Headless.

/** An exact amount: a non-negative decimal string with exactly the currency's minor units, and an ISO 4217 code. */
export type ExactMoney = { readonly amount: string; readonly currency: string };

export type MoneyErrorCode = 'negative' | 'characters' | 'separators' | 'ambiguous' | 'minorUnits' | 'range';

export type MoneyParse = { readonly kind: 'empty' } | { readonly kind: 'ok'; readonly money: ExactMoney } | { readonly kind: 'error'; readonly code: MoneyErrorCode };

/** Per-currency minor units that override the owned ISO 4217 data, for example { JOD: 3 }. */
export type MinorUnitTable = Readonly<Record<string, number>>;

export type MoneyOptions = {
  minorUnits?: MinorUnitTable;
  /** The largest accepted amount in minor units; default Number.MAX_SAFE_INTEGER, so the value fits a JSON number. */
  maxMinorUnits?: bigint;
};

const DEFAULT_MAX = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * The ISO 4217 currencies whose minor unit is not 2 (ISO 4217 List One). Every other code has 2. Codes with
 * no minor unit (precious metals, testing and special drawing codes such as XAU, XTS and XDR) are left out: they are not
 * money a person types, and the caller can set them in `minorUnits`.
 */
export const ISO_4217_MINOR_UNITS: MinorUnitTable = Object.freeze({
  BHD: 3,
  BIF: 0,
  CLF: 4,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  IQD: 3,
  ISK: 0,
  JOD: 3,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  PYG: 0,
  RWF: 0,
  TND: 3,
  UGX: 0,
  UYI: 0,
  UYW: 4,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
});

/** minorUnitsOf returns the decimal places of a currency: the caller's table, else the ISO 4217 table, else 2. */
export function minorUnitsOf(currency: string, table?: MinorUnitTable): number {
  const override = table && Object.hasOwn(table, currency) ? table[currency] : undefined;
  const iso = Object.hasOwn(ISO_4217_MINOR_UNITS, currency) ? ISO_4217_MINOR_UNITS[currency] : undefined;
  return override ?? iso ?? 2;
}

const amountPattern = (scale: number) => new RegExp(`^(?:0|[1-9][0-9]*)${scale === 0 ? '' : `\\.[0-9]{${scale}}`}$`);

/** moneyToMinorUnits converts an exact amount to its integer minor units. It throws on an amount of the wrong scale. */
export function moneyToMinorUnits(money: ExactMoney, table?: MinorUnitTable): bigint {
  if (!amountPattern(minorUnitsOf(money.currency, table)).test(money.amount)) throw new RangeError('The amount does not have the minor units of its currency');
  return BigInt(money.amount.replace('.', ''));
}

/** minorUnitsToMoney converts non-negative integer minor units back to an exact amount. */
export function minorUnitsToMoney(minorUnits: bigint, currency: string, table?: MinorUnitTable): ExactMoney {
  if (minorUnits < 0n) throw new RangeError('Minor units must not be negative');
  const scale = minorUnitsOf(currency, table);
  const digits = minorUnits.toString().padStart(scale + 1, '0');
  return { amount: scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`, currency };
}

const SPACES = /[\s\u00a0\u202f\u2009]/g;
const DIGITS = /^[0-9]*$/;

function split(text: string, scale: number): { integer: string; fraction: string } | MoneyErrorCode {
  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // Both appear: the last one is the decimal separator and the other groups thousands.
    const decimal = lastDot > lastComma ? '.' : ',';
    const at = text.lastIndexOf(decimal);
    const head = text.slice(0, at);
    const groups = head.split(decimal === '.' ? ',' : '.');
    const first = groups[0] ?? '';
    if (head.includes(decimal) || first === '' || first.length > 3 || groups.slice(1).some((part) => part.length !== 3)) return 'separators';
    return { integer: groups.join(''), fraction: text.slice(at + 1) };
  }
  if (lastDot < 0 && lastComma < 0) return { integer: text, fraction: '' };
  const parts = text.split(lastDot >= 0 ? '.' : ',');
  const tail = parts[parts.length - 1] ?? '';
  const grouped = /^[1-9][0-9]{0,2}$/.test(parts[0] ?? '');
  if (parts.length > 2) {
    if (!grouped || parts.slice(1).some((part) => part.length !== 3)) return 'separators';
    return { integer: parts.join(''), fraction: '' };
  }
  if (lastComma >= 0 && tail.length === 3 && grouped) {
    // "1,234" groups thousands, except for a three-decimal currency, where it could be either.
    if (scale === 3) return 'ambiguous';
    return { integer: parts.join(''), fraction: '' };
  }
  // A single "." is the decimal separator, and so is a single "," that cannot group thousands ("12,5", "1234,567").
  return { integer: parts[0] ?? '', fraction: tail };
}

/**
 * parseMoneyInput reads a typed or pasted amount. Arabic-Indic digits are read as digits, spaces and grouping are
 * removed, and the currency code may lead or trail. The result has exactly the currency's minor units.
 */
export function parseMoneyInput(raw: string, currency: string, options: MoneyOptions = {}): MoneyParse {
  const scale = minorUnitsOf(currency, options.minorUnits);
  const code = currency.replace(/[^A-Za-z]/g, '');
  let text = asciiDigits(raw).replace(SPACES, '');
  if (code) text = text.replace(new RegExp(`^${code}|${code}$`, 'i'), '');
  if (text === '') return { kind: 'empty' };
  if (text.startsWith('-')) return { kind: 'error', code: 'negative' };
  if (!/^[0-9.,]+$/.test(text)) return { kind: 'error', code: 'characters' };
  const parts = split(text, scale);
  if (typeof parts === 'string') return { kind: 'error', code: parts };
  const fraction = parts.fraction;
  if ((!parts.integer && !fraction) || !DIGITS.test(parts.integer) || !DIGITS.test(fraction)) return { kind: 'error', code: 'separators' };
  const integer = (parts.integer || '0').replace(/^0+(?=[0-9])/, '');
  if (fraction.length > scale) return { kind: 'error', code: 'minorUnits' };
  const amount = scale === 0 ? integer : `${integer}.${fraction.padEnd(scale, '0')}`;
  const money = { amount, currency };
  if (moneyToMinorUnits(money, options.minorUnits) > (options.maxMinorUnits ?? DEFAULT_MAX)) return { kind: 'error', code: 'range' };
  return { kind: 'ok', money };
}

function separator(locale: string | undefined, type: 'group' | 'decimal', fallback: string): string {
  try {
    return new Intl.NumberFormat(locale).formatToParts(1234567.5).find((part) => part.type === type)?.value ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * formatMoney shows an exact amount with the locale's group and decimal separators and the currency code. Intl only
 * supplies the separator characters; the amount is never converted to a number.
 */
export function formatMoney(money: ExactMoney, locale?: string): string {
  const [integer = '', fraction] = money.amount.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, separator(locale, 'group', ','));
  return `${fraction ? grouped + separator(locale, 'decimal', '.') + fraction : grouped} ${money.currency}`;
}
