import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { aggregateStatus, classifyFreshness, type Freshness, formatRatio, STATUS_TONES, type StatusInput, type StatusTone } from './index.js';

// Property tests for the rules that must hold for every input, not the examples somebody thought of
// (fast-check 4.10.2, MIT). The headline rule: an aggregate is never green over a stale, unknown, unqualified
// or unavailable source.

const tone = fc.constantFrom<StatusTone>(...STATUS_TONES);
const freshness = fc.constantFrom<Freshness>('fresh', 'stale', 'unknown', 'partial');
const input = fc.record({ id: fc.string({ minLength: 1, maxLength: 6 }), tone, freshness, qualified: fc.boolean(), available: fc.boolean() }, { requiredKeys: ['id', 'tone'] });
const inputs = fc.array(input, { minLength: 0, maxLength: 12 });

const clean = (i: StatusInput) => i.tone === 'success' && (i.freshness ?? 'fresh') === 'fresh' && i.qualified !== false && i.available !== false;

describe('aggregateStatus properties', () => {
  test('success only when every input is success, fresh, qualified and available (never green over stale)', () => {
    fc.assert(
      fc.property(inputs, (list) => {
        const got = aggregateStatus(list);
        if (got.tone === 'success') {
          expect(list.length).toBeGreaterThan(0);
          expect(list.every(clean)).toBe(true);
          expect(got.reasons).toEqual([]);
        }
      }),
      { numRuns: 2000 },
    );
  });

  test('a list of clean inputs is success, and one stale input anywhere removes it', () => {
    fc.assert(
      fc.property(fc.array(fc.string({ minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 8 }), fc.nat(), (ids, at) => {
        const good: StatusInput[] = ids.map((id) => ({ id, tone: 'success' }));
        expect(aggregateStatus(good).tone).toBe('success');
        const spoiled = good.map((g, i) => (i === at % good.length ? { ...g, freshness: 'stale' as const } : g));
        const got = aggregateStatus(spoiled);
        expect(got.tone).not.toBe('success');
        expect(got.reasons.some((r) => r.kind === 'stale')).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  test('any unavailable, unqualified, stale or unknown input forbids success, whatever else is there', () => {
    fc.assert(
      fc.property(inputs, fc.constantFrom('unavailable', 'unqualified', 'stale', 'unknown'), fc.nat(), (list, flaw, at) => {
        const bad: StatusInput = {
          id: 'bad',
          tone: 'success',
          ...(flaw === 'unavailable' ? { available: false } : flaw === 'unqualified' ? { qualified: false } : { freshness: flaw as Freshness }),
        };
        const mixed = [...list.slice(0, at % (list.length + 1)), bad, ...list.slice(at % (list.length + 1))];
        expect(aggregateStatus(mixed).tone).not.toBe('success');
      }),
      { numRuns: 1000 },
    );
  });

  test('a danger input always yields danger', () => {
    fc.assert(
      fc.property(inputs, (list) => {
        expect(aggregateStatus([...list, { id: 'x', tone: 'danger' }]).tone).toBe('danger');
      }),
      { numRuns: 500 },
    );
  });

  test('the result does not depend on the order of the inputs', () => {
    fc.assert(
      fc.property(inputs, fc.infiniteStream(fc.nat()), (list, _s) => {
        const reversed = [...list].reverse();
        const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id) || a.tone.localeCompare(b.tone));
        const base = aggregateStatus(list).tone;
        expect(aggregateStatus(reversed).tone).toBe(base);
        expect(aggregateStatus(sorted).tone).toBe(base);
      }),
      { numRuns: 500 },
    );
  });
});

describe('classifyFreshness properties', () => {
  const ms = fc.integer({ min: 0, max: 4_000_000_000_000 });
  test('fresh needs an age inside the budget and a source that reported ok', () => {
    fc.assert(
      fc.property(ms, ms, fc.integer({ min: 0, max: 10_000_000 }), fc.constantFrom('ok', 'partial', 'unavailable', 'denied'), (now, observedAt, budgetMs, state) => {
        const got = classifyFreshness({ now, observedAt, budgetMs, state });
        if (got === 'fresh') {
          expect(state).toBe('ok');
          expect(Math.max(0, now - observedAt)).toBeLessThanOrEqual(budgetMs);
        }
        if (now - observedAt > budgetMs && now - observedAt >= -5000 && state !== 'unavailable' && state !== 'denied') expect(got).toBe('stale');
      }),
      { numRuns: 2000 },
    );
  });
  test('an unavailable or denied source is never anything but unknown', () => {
    fc.assert(
      fc.property(ms, ms, fc.constantFrom('unavailable', 'denied'), (now, observedAt, state) => {
        expect(classifyFreshness({ now, observedAt, budgetMs: 1000, state })).toBe('unknown');
      }),
      { numRuns: 500 },
    );
  });
});

describe('formatRatio properties', () => {
  test('zero percent is stated only for an observed zero of a non-empty, fully known set from a source that answered', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -3, max: 50 }),
        fc.integer({ min: -3, max: 50 }),
        fc.integer({ min: -3, max: 50 }),
        fc.constantFrom<'ok' | 'partial' | 'unavailable' | 'denied' | undefined>('ok', 'partial', 'unavailable', 'denied', undefined),
        (numerator, denominator, unknown, state) => {
          const r = formatRatio({ numerator, denominator, unknown, state });
          const observedZero = state !== 'unavailable' && state !== 'denied' && numerator === 0 && denominator > 0 && unknown === 0;
          if (r.percent === 0 && r.kind !== 'partial') expect(r.text).toContain('(0%)');
          if (/\b0%/.test(r.text) && !/<1%/.test(r.text)) expect(observedZero || r.kind === 'partial').toBe(true);
          if (state === 'unavailable' || state === 'denied' || denominator === 0) expect(r.percent).toBeNull();
          if (r.percent !== null) expect(r.kind === 'value' || r.kind === 'partial').toBe(true);
        },
      ),
      { numRuns: 3000 },
    );
  });
  test('the bounds always bracket the observed share', () => {
    fc.assert(
      fc.property(fc.nat(100), fc.nat(100), fc.nat(100), (a, b, c) => {
        const denominator = a + b + c + 1;
        const r = formatRatio({ numerator: a, denominator, unknown: b });
        if (r.min !== null && r.max !== null) {
          expect(r.min).toBeLessThanOrEqual(a / denominator + 1e-12);
          expect(r.max).toBeGreaterThanOrEqual(a / denominator - 1e-12);
          expect(r.max).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 1000 },
    );
  });
});
