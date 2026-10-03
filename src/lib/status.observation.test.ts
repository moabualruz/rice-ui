import { expect, test } from 'vitest';
import { sourceFreshUntil, sourceIsStale } from './status';

const now = Date.parse('2026-10-03T06:00:00Z');
const hour = 60 * 60 * 1000;
const source = { mode: 'watch' as const, outcome: 'bounded', failing: false, stale: false,
  lastSuccess: '2026-10-03T03:00:00Z', lastObservation: '2026-10-03T05:59:00Z' };

test('qualified bounded observation ages the existing source projection without inventing full success', () => {
  const until = Date.parse(source.lastObservation) + hour;
  expect(sourceFreshUntil(source)).toBe(until);
  expect(sourceIsStale(source, now)).toBe(false);
  expect(sourceIsStale(source, until)).toBe(false);
  expect(sourceIsStale(source, until + 1)).toBe(true);
});

test.each([{ ...source, lastObservation: undefined }, { ...source, lastObservation: 'invalid' },
  { ...source, stale: true }, { ...source, failing: true }])('watch cannot fall back to history or override a refused backend qualification', (value) => {
  expect(sourceFreshUntil({ ...value, lastSuccess: new Date(now).toISOString() })).toBeUndefined();
});

test('ordinary sources retain their complete snapshot clock', () => {
  const value = { ...source, mode: undefined, lastSuccess: new Date(now).toISOString() };
  expect(sourceFreshUntil(value)).toBe(now + hour);
});
