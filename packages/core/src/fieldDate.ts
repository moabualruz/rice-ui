// Local-date (YYYY-MM-DD) entry. The value crossing a DateField is an ISO 8601 calendar date string; no Date object,
// time zone or device clock crosses the field, so a date never moves by a day when the device zone differs from UTC.
// Parsers return stable codes; the renderers turn a code into words through the DateField labels. Headless.

export type DateErrorCode = 'incomplete' | 'invalid';

export type DateParse = { readonly kind: 'empty' } | { readonly kind: 'ok'; readonly value: string } | { readonly kind: 'error'; readonly code: DateErrorCode };

export type DateParts = { readonly year: string; readonly month: string; readonly day: string };

const ISO_DATE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;

/** isLocalDate is true for an ISO calendar date YYYY-MM-DD that exists (year 0001 to 9999, leap days checked). */
export function isLocalDate(text: string): boolean {
  const match = ISO_DATE.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** parseDateParts reads separate year, month and day entry (a keyboard or segmented field). */
export function parseDateParts(parts: DateParts): DateParse {
  const [year, month, day] = [parts.year.trim(), parts.month.trim(), parts.day.trim()];
  if (!year && !month && !day) return { kind: 'empty' };
  if (!/^[0-9]{4}$/.test(year) || !/^[0-9]{1,2}$/.test(month) || !/^[0-9]{1,2}$/.test(day)) return { kind: 'error', code: 'incomplete' };
  const value = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return isLocalDate(value) ? { kind: 'ok', value } : { kind: 'error', code: 'invalid' };
}

/** splitLocalDate returns the parts of a local date, or empty parts for anything else. */
export function splitLocalDate(value: string): { year: string; month: string; day: string } {
  const match = ISO_DATE.exec(value);
  return match ? { year: match[1] ?? '', month: match[2] ?? '', day: match[3] ?? '' } : { year: '', month: '', day: '' };
}

const pad = (value: number, width = 2) => String(value).padStart(width, '0');

/**
 * pickerDateOf seeds a native date picker. The Date is only transport for calendar parts: it is fixed to UTC noon, so a
 * device zone change or a midnight daylight saving gap cannot move the shown day. `fallback` is used when `value` is
 * not a local date.
 */
export function pickerDateOf(value: string, fallback: string): Date {
  const { year, month, day } = splitLocalDate(isLocalDate(value) ? value : fallback);
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  date.setUTCHours(12, 0, 0, 0);
  return date;
}

/** localDateOfPicker reads the calendar day back from a picker Date set up by pickerDateOf (UTC parts). */
export function localDateOfPicker(date: Date): string {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** todayOf returns the device's current calendar day as a local date, the default seed of an empty picker. */
export function todayOf(now: Date = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
