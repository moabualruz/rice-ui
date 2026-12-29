import { describe, expect, test } from 'vitest';
import {
  aggregateStatus,
  classifyFreshness,
  describeFreshness,
  type Freshness,
  formatDuration,
  formatRatio,
  formatUtc,
  type SourceState,
  StatusError,
  type StatusInput,
  toMs,
} from './index.js';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;

describe('toMs', () => {
  test.each([
    [new Date(NOW), NOW],
    [NOW, NOW],
    ['2026-10-12T14:00:00Z', NOW],
    ['2026-10-12T16:00:00+02:00', NOW],
    ['2026-10-12T10:00:00-0400', NOW],
    ['2026-10-12', undefined],
    [null, undefined],
    [undefined, undefined],
    ['not a date', undefined],
    [Number.NaN, undefined],
    [Number.POSITIVE_INFINITY, undefined],
    [new Date('nope'), undefined],
  ])('%s', (value, want) => {
    expect(toMs(value as never)).toBe(want);
  });
});

test('an observation without a zone has unknown freshness and no inferred instant', () => {
  expect(describeFreshness({ observedAt: '2026-10-12T00:01:00', now: NOW, budgetMs: 2 * MIN })).toMatchObject({ freshness: 'unknown', absolute: null, iso: null });
});

describe('classifyFreshness', () => {
  const cases: [string, { observedAt: unknown; budgetMs?: number; state?: SourceState; skewMs?: number }, Freshness][] = [
    ['observed now is fresh', { observedAt: NOW }, 'fresh'],
    ['exactly at the budget is fresh', { observedAt: NOW - 5 * MIN }, 'fresh'],
    ['one millisecond past the budget is stale', { observedAt: NOW - 5 * MIN - 1 }, 'stale'],
    ['a missing observation is unknown', { observedAt: undefined }, 'unknown'],
    ['a null observation is unknown', { observedAt: null }, 'unknown'],
    ['an unparseable observation is unknown', { observedAt: 'yesterday-ish' }, 'unknown'],
    ['an observation from the future beyond the skew is unknown', { observedAt: NOW + 6000 }, 'unknown'],
    ['an observation within the skew counts as age zero', { observedAt: NOW + 4000 }, 'fresh'],
    ['a custom skew widens the tolerance', { observedAt: NOW + 60_000, skewMs: 120_000 }, 'fresh'],
    ['an unavailable source is unknown even when its last reading is recent', { observedAt: NOW, state: 'unavailable' }, 'unknown'],
    ['a denied source is unknown', { observedAt: NOW, state: 'denied' }, 'unknown'],
    ['a partial source within budget is partial', { observedAt: NOW - MIN, state: 'partial' }, 'partial'],
    ['a partial source past the budget is stale, the worse of the two', { observedAt: NOW - 10 * MIN, state: 'partial' }, 'stale'],
    ['a zero budget makes any age stale', { observedAt: NOW - 1, budgetMs: 0 }, 'stale'],
    ['a zero budget at age zero is fresh', { observedAt: NOW, budgetMs: 0 }, 'fresh'],
  ];
  test.each(cases)('%s', (_name, input, want) => {
    expect(classifyFreshness({ now: NOW, budgetMs: 5 * MIN, ...(input as object), observedAt: input.observedAt as never })).toBe(want);
  });

  test.each([
    ['negative', -1],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('a %s budget is a caller bug with a stable code', (_n, budgetMs) => {
    expect(() => classifyFreshness({ observedAt: NOW, now: NOW, budgetMs })).toThrow(expect.objectContaining({ name: 'StatusError', code: 'invalid-budget' }));
  });

  test('an unusable clock is a caller bug with a stable code', () => {
    expect(() => classifyFreshness({ observedAt: NOW, now: Number.NaN, budgetMs: 1 })).toThrow(StatusError);
    expect(() => classifyFreshness({ observedAt: NOW, now: Number.NaN, budgetMs: 1 })).toThrow(expect.objectContaining({ code: 'invalid-now' }));
  });
});

describe('formatRatio', () => {
  const cases: [string, Parameters<typeof formatRatio>[0], { kind: string; text: string; percent: number | null }][] = [
    ['an observed count', { numerator: 3, denominator: 10 }, { kind: 'value', text: '3 of 10 (30%)', percent: 30 }],
    ['an observed zero is shown as zero', { numerator: 0, denominator: 10 }, { kind: 'value', text: '0 of 10 (0%)', percent: 0 }],
    ['everything', { numerator: 10, denominator: 10 }, { kind: 'value', text: '10 of 10 (100%)', percent: 100 }],
    ['a tiny share is not rounded to zero', { numerator: 1, denominator: 1000 }, { kind: 'value', text: '1 of 1000 (<1%)', percent: 0 }],
    ['almost all is not rounded to all', { numerator: 999, denominator: 1000 }, { kind: 'value', text: '999 of 1000 (>99%)', percent: 100 }],
    ['unknown items are named and bound the share', { numerator: 3, denominator: 10, unknown: 2 }, { kind: 'partial', text: '3 of 10 (30%), 2 unknown', percent: 30 }],
    ['a zero denominator is no items, not zero percent', { numerator: 0, denominator: 0 }, { kind: 'none', text: 'No items', percent: null }],
    ['an unavailable source has no count', { numerator: 0, denominator: 10, state: 'unavailable' }, { kind: 'unknown', text: 'Unavailable', percent: null }],
    ['a denied source says so', { numerator: 5, denominator: 10, state: 'denied' }, { kind: 'unknown', text: 'Not permitted', percent: null }],
    ['a count with every item unknown is unknown, not zero', { numerator: 0, denominator: 4, unknown: 4 }, { kind: 'unknown', text: 'Unknown', percent: null }],
    ['a partial-coverage source is partial', { numerator: 2, denominator: 4, state: 'partial' }, { kind: 'partial', text: '2 of 4 (50%)', percent: 50 }],
    ['a numerator above the denominator is invalid', { numerator: 5, denominator: 4 }, { kind: 'unknown', text: 'Unknown', percent: null }],
    ['a negative count is invalid', { numerator: -1, denominator: 4 }, { kind: 'unknown', text: 'Unknown', percent: null }],
    ['a fractional count is invalid', { numerator: 1.5, denominator: 4 }, { kind: 'unknown', text: 'Unknown', percent: null }],
    ['NaN is invalid', { numerator: Number.NaN, denominator: 4 }, { kind: 'unknown', text: 'Unknown', percent: null }],
    ['numerator plus unknown above the denominator is invalid', { numerator: 3, denominator: 4, unknown: 2 }, { kind: 'unknown', text: 'Unknown', percent: null }],
  ];
  test.each(cases)('%s', (_name, ratio, want) => {
    expect(formatRatio(ratio)).toMatchObject(want);
  });

  test('the bounds treat unknown items as no and as yes', () => {
    const r = formatRatio({ numerator: 2, denominator: 10, unknown: 3 });
    expect(r.min).toBeCloseTo(0.2);
    expect(r.max).toBeCloseTo(0.5);
  });

  test('a product replaces every word', () => {
    const r = formatRatio({ numerator: 1, denominator: 3, unknown: 1 }, { of: (n, d) => `${n}/${d}`, percent: (v) => `${v} pct`, unknownCount: (c) => `${c} inconnu` });
    expect(r.text).toBe('1/3 (33 pct), 1 inconnu');
    expect(formatRatio({ numerator: 0, denominator: 0 }, { none: 'aucun' }).text).toBe('aucun');
    expect(formatRatio({ numerator: 0, denominator: 1, state: 'denied' }, { denied: 'refuse' }).text).toBe('refuse');
    expect(formatRatio({ numerator: 0, denominator: 1, state: 'unavailable' }, { unavailable: 'indisponible' }).text).toBe('indisponible');
  });
});

describe('aggregateStatus', () => {
  const ok = (id: string, over: Partial<StatusInput> = {}): StatusInput => ({ id, tone: 'success', ...over });
  const cases: [string, StatusInput[], string, string[]][] = [
    ['all healthy, fresh, qualified and available is success', [ok('a'), ok('b')], 'success', []],
    ['no inputs is unknown, not success', [], 'unknown', ['no-inputs']],
    ['a stale input refuses green', [ok('a'), ok('b', { freshness: 'stale' })], 'stale', ['stale']],
    ['an unknown input refuses green', [ok('a'), ok('b', { freshness: 'unknown' })], 'unknown', ['unknown']],
    ['a partial input refuses green', [ok('a'), ok('b', { freshness: 'partial' })], 'partial', ['partial']],
    ['an unavailable input refuses green', [ok('a'), ok('b', { available: false })], 'unknown', ['unavailable']],
    ['an unqualified input refuses green', [ok('a'), ok('b', { qualified: false })], 'unknown', ['unqualified']],
    ['a danger input wins over missing data', [ok('a', { tone: 'danger' }), ok('b', { freshness: 'unknown' })], 'danger', ['danger', 'unknown']],
    ['a warn input is not hidden by a stale one', [ok('a', { tone: 'warn' }), ok('b', { freshness: 'stale' })], 'warn', ['warn', 'stale']],
    ['unknown outranks stale', [ok('a', { freshness: 'stale' }), ok('b', { freshness: 'unknown' })], 'unknown', ['stale', 'unknown']],
    ['a source reporting the stale tone counts once', [ok('a', { tone: 'stale', freshness: 'stale' })], 'stale', ['stale']],
    ['a source reporting the unknown tone is unknown', [ok('a', { tone: 'unknown' })], 'unknown', ['unknown']],
    ['info over success is info, not green', [ok('a'), ok('b', { tone: 'info' })], 'info', []],
    ['neutral over success is neutral, not green', [ok('a'), ok('b', { tone: 'neutral' })], 'neutral', []],
  ];
  test.each(cases)('%s', (_name, inputs, tone, kinds) => {
    const got = aggregateStatus(inputs);
    expect(got.tone).toBe(tone);
    expect(got.reasons.map((r) => r.kind).sort()).toEqual([...kinds].sort());
  });

  test('a reason names the input that held the result back', () => {
    expect(aggregateStatus([ok('runner-1'), ok('runner-2', { freshness: 'stale' })]).reasons).toEqual([{ id: 'runner-2', kind: 'stale' }]);
  });
});

describe('formatting', () => {
  test.each([
    [0, '0 seconds'],
    [999, '0 seconds'],
    [1000, '1 second'],
    [59_000, '59 seconds'],
    [60_000, '1 minute'],
    [5 * MIN, '5 minutes'],
    [3 * 3_600_000, '3 hours'],
    [2 * 86_400_000, '2 days'],
    [-5, '0 seconds'],
  ])('formatDuration %i', (ms, want) => {
    expect(formatDuration(ms)).toBe(want);
  });

  test('formatUtc is exact and locale free', () => {
    expect(formatUtc(NOW)).toBe('2026-10-12 14:00:00 UTC');
    expect(formatUtc(Date.UTC(5, 0, 2, 3, 4, 5))).toMatch(/^\d{4}-01-02 03:04:05 UTC$/);
  });
});

describe('describeFreshness', () => {
  const base = { now: NOW, budgetMs: 5 * MIN };
  test('a fresh reading carries the state, the relative and the absolute time and the budget as text', () => {
    const d = describeFreshness({ ...base, observedAt: NOW - 2 * MIN });
    expect(d).toMatchObject({ freshness: 'fresh', word: 'Fresh', relative: '2 minutes ago', absolute: '2026-10-12 13:58:00 UTC' });
    expect(d.label).toBe('Fresh, observed 2 minutes ago, 2026-10-12 13:58:00 UTC, budget 5 minutes');
  });
  test('stale says stale and keeps the time', () => {
    const d = describeFreshness({ ...base, observedAt: NOW - 3 * 3_600_000 });
    expect(d.label).toBe('Stale, observed 3 hours ago, 2026-10-12 11:00:00 UTC, budget 5 minutes');
  });
  test('a reading under five seconds old is just now', () => {
    expect(describeFreshness({ ...base, observedAt: NOW - 1000 }).relative).toBe('just now');
  });
  test('unknown without any observation says never observed and has no absolute time', () => {
    const d = describeFreshness({ ...base, observedAt: null });
    expect(d).toMatchObject({ freshness: 'unknown', word: 'Unknown', relative: 'never observed', absolute: null });
    expect(d.label).toBe('Unknown, never observed, budget 5 minutes');
  });
  test('an unavailable source still shows its last observation, as unknown', () => {
    const d = describeFreshness({ ...base, observedAt: NOW - 10 * MIN, state: 'unavailable' });
    expect(d.freshness).toBe('unknown');
    expect(d.absolute).toBe('2026-10-12 13:50:00 UTC');
  });
  test('an observation from the future is not shown as a time', () => {
    const d = describeFreshness({ ...base, observedAt: NOW + 60 * MIN });
    expect(d).toMatchObject({ freshness: 'unknown', absolute: null, relative: 'never observed' });
  });
  test('partial is worded', () => {
    expect(describeFreshness({ ...base, observedAt: NOW, state: 'partial' }).word).toBe('Partial');
  });
  test('a product replaces the words', () => {
    const d = describeFreshness(
      { ...base, observedAt: NOW - 2 * MIN },
      { fresh: 'Frais', unit: (n, u) => `${n} ${u}`, ago: (x) => `il y a ${x}`, observed: (r, a) => `vu ${r}, ${a}`, budget: (x) => `budget ${x}` },
    );
    expect(d.label).toBe('Frais, vu il y a 2 minute, 2026-10-12 13:58:00 UTC, budget 5 minute');
  });
});
