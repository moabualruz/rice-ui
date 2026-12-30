import { expect, test } from 'vitest';

import { clockTime, dayKey, describeEntry, groupTimeline, type TimelineEvent } from './timeline';

const ev = (id: string, at: TimelineEvent['at'], extra: Partial<TimelineEvent> = {}): TimelineEvent => ({ id, at, title: `event ${id}`, ...extra });

test('events are grouped by UTC day, newest first by default, equal times keep their input order', () => {
  const days = groupTimeline([ev('a', '2026-10-12T10:00:00Z'), ev('b', '2026-10-13T08:00:00Z'), ev('c', '2026-10-12T10:00:00Z'), ev('d', '2026-10-12T23:59:59Z')]);
  expect(days.map((d) => [d.key, d.entries.map((e) => e.event.id)])).toEqual([
    ['2026-10-13', ['b']],
    ['2026-10-12', ['d', 'a', 'c']],
  ]);
});

test('oldest first reverses the days and the events but not the order of equal times', () => {
  const days = groupTimeline([ev('a', 1000), ev('b', 1000), ev('c', 2000)], { order: 'oldest' });
  expect(days[0]?.entries.map((e) => e.event.id)).toEqual(['a', 'b', 'c']);
});

test('a time zone moves the day boundary; an unknown zone falls back to UTC', () => {
  const late = '2026-10-12T23:30:00Z';
  expect(dayKey(Date.parse(late))).toBe('2026-10-12');
  expect(dayKey(Date.parse(late), 'Asia/Tokyo')).toBe('2026-10-13');
  expect(clockTime(Date.parse(late), 'Asia/Tokyo')).toBe('08:30:00');
  expect(dayKey(Date.parse(late), 'Not/AZone')).toBe('2026-10-12');
  expect(groupTimeline([ev('a', late)], { timeZone: 'Asia/Tokyo' })[0]?.key).toBe('2026-10-13');
});

test('an event without a usable time is never given one: it goes to a last group', () => {
  const days = groupTimeline([ev('a', null), ev('b', '2026-10-12T10:00:00Z'), ev('c', 'yesterday'), ev('d', undefined)]);
  expect(days.map((d) => d.key)).toEqual(['2026-10-12', 'unknown']);
  expect(days[1]?.entries.map((e) => [e.event.id, e.ms])).toEqual([
    ['a', undefined],
    ['c', undefined],
    ['d', undefined],
  ]);
  expect(groupTimeline([])).toEqual([]);
});

test('a display zone cannot supply a missing event offset', () => {
  const days = groupTimeline([ev('a', '2026-10-12T00:01:00'), ev('b', '2026-10-12T00:01:00+02:00')], { timeZone: 'UTC' });
  expect(days.map((day) => day.key)).toEqual(['2026-10-11', 'unknown']);
});

test('Date objects and epoch milliseconds are times too', () => {
  const days = groupTimeline([ev('a', new Date('2026-10-12T10:00:00Z')), ev('b', Date.parse('2026-10-12T11:00:00Z'))]);
  expect(days).toHaveLength(1);
  expect(days[0]?.entries.map((e) => e.event.id)).toEqual(['b', 'a']);
});

test('describeEntry reads time, title, who and where from', () => {
  const [day] = groupTimeline([ev('a', '2026-10-12T10:05:09Z', { title: 'Claimed', actor: { name: 'agent-7', kind: 'agent' }, source: 'claims log' })]);
  expect(describeEntry(day?.entries[0] as never)).toBe('10:05:09, Claimed, by agent-7 (agent), from claims log');
  const [unknown] = groupTimeline([ev('b', null, { title: 'Moved' })]);
  expect(describeEntry(unknown?.entries[0] as never)).toBe('time not recorded, Moved');
});

test('a time outside of the date range is an unknown time', () => {
  const groups = groupTimeline([ev('a', '2026-10-12T10:05:09Z'), { ...ev('b', null), at: 10_000_000_000_000_000 }]);
  expect(groups.flatMap((g) => g.entries.map((e) => e.ms))).toEqual([Date.parse('2026-10-12T10:05:09Z'), undefined]);
});
