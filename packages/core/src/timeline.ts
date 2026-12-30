// The timeline model (ticket rice-ui-v1/21), headless: events from any history (claim history, document revisions, plan
// lineage, resolution history, session lineage) as an ordered list grouped by day, each with who did it, where the record
// came from and links into a diff or a lineage view. An event whose time is missing or unreadable is never given a time:
// it goes to a last group that says so.

import { type StatusTone, type TimeLike, toMs } from './status.js';
import type { Actor } from './status-views.js';

export type TimelineLink = {
  label: string;
  /** Where the link goes on the web. */
  href?: string;
  /** An opaque target the product resolves on native, or in a single page app (a diff id, a lineage node id). */
  target?: string;
};

export type TimelineEvent = {
  id: string;
  /** When it happened, as a Date, epoch milliseconds or an ISO 8601 string with Z or a numeric offset. */
  at: TimeLike;
  title: string;
  detail?: string;
  /** Who did it. */
  actor?: Actor;
  /** The record the event came from ("claims log", "document revisions", "session 41"); shown, never guessed. */
  source?: string;
  /** A short status word ("approved", "superseded") and its tone; the word is always shown, the tone only adds a glyph and color. */
  status?: string;
  tone?: StatusTone;
  links?: TimelineLink[];
};

export type TimelineEntry = { event: TimelineEvent; ms?: number };

export type TimelineDay = {
  /** "2026-10-12", or "unknown" for events without a usable time. */
  key: string;
  /** Midnight of the day in the chosen zone, as epoch ms; absent for the unknown group. */
  ms?: number;
  entries: TimelineEntry[];
};

export type TimelineOptions = {
  /** An IANA zone ("Europe/Berlin"); default UTC. A zone the runtime does not know falls back to UTC. */
  timeZone?: string;
  /** newest first (default) or oldest first. The order of events with equal times is their order in the input. */
  order?: 'newest' | 'oldest';
};

/** rowsPerPage reads a "rows before Show more" setting: a whole number of at least 1, anything else gives the default. */
export const rowsPerPage = (value: number | undefined, fallback: number): number => (value !== undefined && value >= 1 ? Math.floor(value) : fallback);

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

function zoneParts(ms: number, timeZone: string | undefined): { y: number; m: number; d: number; hh: number; mm: number; ss: number } {
  if (timeZone && timeZone !== 'UTC') {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).formatToParts(new Date(ms));
      const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
      const values = { y: get('year'), m: get('month'), d: get('day'), hh: get('hour'), mm: get('minute'), ss: get('second') };
      if (Object.values(values).every(Number.isFinite)) return values;
    } catch {}
  }
  const d = new Date(ms);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds() };
}

/** dayKey is the calendar day of a time in a zone: "2026-10-12". */
export function dayKey(ms: number, timeZone?: string): string {
  const p = zoneParts(ms, timeZone);
  return `${pad(p.y, 4)}-${pad(p.m)}-${pad(p.d)}`;
}

/** clockTime is "14:03:00" in a zone. */
export function clockTime(ms: number, timeZone?: string): string {
  const p = zoneParts(ms, timeZone);
  return `${pad(p.hh)}:${pad(p.mm)}:${pad(p.ss)}`;
}

/** groupTimeline sorts events by time and groups them by calendar day, with the events that have no usable time last. */
export function groupTimeline(events: readonly TimelineEvent[], options: TimelineOptions = {}): TimelineDay[] {
  const sign = options.order === 'oldest' ? 1 : -1;
  const known: TimelineEntry[] = [];
  const unknown: TimelineEntry[] = [];
  for (const event of events) {
    const ms = toMs(event.at);
    if (ms === undefined) unknown.push({ event });
    else known.push({ event, ms });
  }
  // Array.prototype.sort is stable, so equal times keep their input order whichever direction is chosen.
  known.sort((a, b) => sign * ((a.ms as number) - (b.ms as number)));
  const days: TimelineDay[] = [];
  for (const entry of known) {
    const key = dayKey(entry.ms as number, options.timeZone);
    const last = days[days.length - 1];
    if (last?.key === key) last.entries.push(entry);
    else days.push({ key, ms: entry.ms, entries: [entry] });
  }
  if (unknown.length > 0) days.push({ key: 'unknown', entries: unknown });
  return days;
}

export type TimelineLabels = {
  /** "by Mo" */
  by: (name: string) => string;
  /** "from claims log" */
  from: (source: string) => string;
  unknownDay: string;
  unknownTime: string;
  empty: string;
  /** "Show 20 more" */
  more: (count: number) => string;
  /** "Events on 2026-10-12" */
  dayLabel: (key: string, count: number) => string;
};

export const defaultTimelineLabels: TimelineLabels = {
  by: (name) => `by ${name}`,
  from: (source) => `from ${source}`,
  unknownDay: 'Time not recorded',
  unknownTime: 'time not recorded',
  empty: 'No events',
  more: (count) => `Show ${count} more`,
  dayLabel: (key, count) => `${key}, ${count} ${count === 1 ? 'event' : 'events'}`,
};

/** describeEntry is the one sentence a screen reader gets for an event: time, title, who, where from. */
export function describeEntry(entry: TimelineEntry, labels: TimelineLabels = defaultTimelineLabels, timeZone?: string): string {
  const e = entry.event;
  const parts = [entry.ms === undefined ? labels.unknownTime : `${clockTime(entry.ms, timeZone)}`, e.title];
  if (e.actor) parts.push(labels.by(e.actor.kind ? `${e.actor.name} (${e.actor.kind})` : e.actor.name));
  if (e.source) parts.push(labels.from(e.source));
  return parts.join(', ');
}
