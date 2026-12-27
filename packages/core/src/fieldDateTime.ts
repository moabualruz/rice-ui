import { parseDateTime, toZoned, type ZonedDateTime } from '@internationalized/date';

import { isLocalDate } from './fieldDate.js';

// Zoned date-time entry. A wall-clock date and time stay a draft until an explicit IANA zone resolves them to an instant.
// A wall time that a daylight saving change skips (gap) or repeats (overlap) is never resolved silently: the person
// picks the earlier or the later instant. @internationalized/date (Apache-2.0, the date library under React Aria)
// computes the transitions; its default disambiguation is never used. Headless.

/**
 * The localDate of a draft whose date is typed in part only. It is not a date, so resolveDateTime answers 'incomplete',
 * where '' would mean that the person left the field empty.
 */
export const INCOMPLETE_DATE = 'incomplete';

export type DateTimeDraft = {
  /** ISO local date YYYY-MM-DD, '' while empty, or INCOMPLETE_DATE while it is typed in part only. */
  readonly localDate: string;
  /** 24-hour HH:MM, or '' while empty. */
  readonly localTime: string;
  /** IANA zone name, for example "Europe/Berlin". */
  readonly zone: string;
  /** The explicit choice at a daylight saving transition; reset it when the wall time changes. */
  readonly disambiguation?: 'earlier' | 'later';
};

/** A resolved value: the UTC instant (ISO 8601 with Z) and the zone it was entered in. */
export type ZonedInstant = { readonly instant: string; readonly zone: string };

export type DateTimeErrorCode = 'incomplete' | 'zone' | 'unavailable';

export type DateTimeOption = {
  readonly choice: 'earlier' | 'later';
  readonly value: ZonedInstant;
  readonly localDate: string;
  readonly localTime: string;
  /** The UTC offset of this instant, for example "+01:00". */
  readonly offset: string;
};

export type DateTimeResolution =
  | { readonly kind: 'empty' }
  | { readonly kind: 'error'; readonly code: DateTimeErrorCode }
  | { readonly kind: 'ok'; readonly value: ZonedInstant }
  | {
      readonly kind: 'choice';
      readonly reason: 'gap' | 'overlap';
      readonly options: readonly [DateTimeOption, DateTimeOption];
      readonly selected: DateTimeOption | null;
    };

const WALL_TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const pad = (value: number) => String(value).padStart(2, '0');

/** isWallTime is true for a 24-hour HH:MM time. */
export const isWallTime = (text: string): boolean => WALL_TIME.test(text);

function offsetOf(milliseconds: number): string {
  const seconds = Math.abs(milliseconds) / 1000;
  const rest = seconds % 60 ? `:${pad(seconds % 60)}` : '';
  return `${milliseconds < 0 ? '-' : '+'}${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}${rest}`;
}

function option(choice: 'earlier' | 'later', date: ZonedDateTime, zone: string): DateTimeOption {
  return {
    choice,
    value: { instant: date.toAbsoluteString(), zone },
    localDate: `${String(date.year).padStart(4, '0')}-${pad(date.month)}-${pad(date.day)}`,
    localTime: `${pad(date.hour)}:${pad(date.minute)}`,
    offset: offsetOf(date.offset),
  };
}

/** isTimeZone is true for a zone name the current Intl runtime knows. The server still revalidates its own database. */
export function isTimeZone(zone: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone }).format(0);
    return true;
  } catch {
    return false;
  }
}

/** resolveDateTime resolves a draft: empty, an error code, one instant, or a choice at a transition. */
export function resolveDateTime(draft: DateTimeDraft): DateTimeResolution {
  if (!draft.localDate && !draft.localTime) return { kind: 'empty' };
  if (!isLocalDate(draft.localDate) || !isWallTime(draft.localTime)) return { kind: 'error', code: 'incomplete' };
  if (!isTimeZone(draft.zone)) return { kind: 'error', code: 'zone' };
  try {
    const wall = parseDateTime(`${draft.localDate}T${draft.localTime}:00`);
    const first = option('earlier', toZoned(wall, draft.zone, 'earlier'), draft.zone);
    const second = option('later', toZoned(wall, draft.zone, 'later'), draft.zone);
    if (first.value.instant === second.value.instant) return { kind: 'ok', value: first.value };
    const sameWall = (o: DateTimeOption) => o.localDate === draft.localDate && o.localTime === draft.localTime;
    const reason = sameWall(first) && sameWall(second) ? 'overlap' : 'gap';
    const selected = draft.disambiguation === 'earlier' ? first : draft.disambiguation === 'later' ? second : null;
    return { kind: 'choice', reason, options: [first, second], selected };
  } catch {
    return { kind: 'error', code: 'unavailable' };
  }
}

/** committedDateTime is the value to commit: an instant, null when cleared, undefined while invalid or undecided. */
export function committedDateTime(resolution: DateTimeResolution): ZonedInstant | null | undefined {
  if (resolution.kind === 'empty') return null;
  if (resolution.kind === 'ok') return resolution.value;
  if (resolution.kind === 'choice' && resolution.selected) return resolution.selected.value;
  return undefined;
}
