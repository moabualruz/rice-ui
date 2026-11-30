import { describe, expect, test } from 'vitest';

import { type ControlStatus, defaultControlStatusLabels, presentControlStatus } from './status.js';

const every: ControlStatus[] = [
  { kind: 'idle' },
  { kind: 'dirty' },
  { kind: 'saving' },
  { kind: 'invalid', count: 1 },
  { kind: 'invalid', count: 3 },
  { kind: 'pending', reference: 'op-7' },
  { kind: 'completed' },
  { kind: 'conflict', reason: 'stale-revision', serverRevision: 4 },
  { kind: 'conflict', reason: 'idempotency-mismatch' },
  { kind: 'conflict', reason: 'state-transition' },
  { kind: 'denied', reason: 'session-required' },
  { kind: 'denied', reason: 'forbidden' },
  { kind: 'denied', reason: 'not-found' },
  { kind: 'denied', reason: 'throttled' },
  { kind: 'unknown', reference: 'op-9' },
  { kind: 'failed', retryable: true },
  { kind: 'failed', retryable: false },
  { kind: 'readonly', reason: 'Archived records cannot change.' },
  { kind: 'stale', observedAt: '28 Nov 2026, 10:00' },
  { kind: 'offline' },
];

describe('presentControlStatus', () => {
  test('every outcome has words and a shared tone; only idle is empty', () => {
    for (const status of every) {
      const p = presentControlStatus(status);
      expect(['neutral', 'info', 'warn', 'danger', 'success', 'stale', 'unknown']).toContain(p.tone);
      if (status.kind === 'idle') expect(p.label).toBe('');
      else expect(p.label, status.kind).not.toBe('');
      expect(`${p.label} ${p.detail ?? ''}`).not.toMatch(/\{\w+\}/);
    }
  });

  test('fills counts, references, revisions and times', () => {
    expect(presentControlStatus({ kind: 'invalid', count: 1 }).label).toBe('1 field needs correction');
    expect(presentControlStatus({ kind: 'invalid', count: 3 }).label).toBe('3 fields need correction');
    expect(presentControlStatus({ kind: 'pending', reference: 'op-7' }).detail).toBe('Reference op-7');
    expect(presentControlStatus({ kind: 'conflict', reason: 'stale-revision', serverRevision: 4 }).detail).toBe('Current revision 4. Review both versions before saving.');
    expect(presentControlStatus({ kind: 'conflict', reason: 'state-transition' }).detail).toBe('Review the current record before saving.');
    expect(presentControlStatus({ kind: 'stale', observedAt: '10:00' }).detail).toBe('Last updated 10:00');
    expect(presentControlStatus({ kind: 'readonly', reason: 'Archived' }).detail).toBe('Archived');
  });

  test('errors and conflicts interrupt, progress is polite, standing states are silent', () => {
    expect(presentControlStatus({ kind: 'invalid', count: 2 }).announce).toBe('assertive');
    expect(presentControlStatus({ kind: 'conflict', reason: 'stale-revision' }).announce).toBe('assertive');
    expect(presentControlStatus({ kind: 'failed', retryable: true }).announce).toBe('assertive');
    expect(presentControlStatus({ kind: 'saving' }).announce).toBe('polite');
    expect(presentControlStatus({ kind: 'dirty' }).announce).toBeNull();
    expect(presentControlStatus({ kind: 'stale', observedAt: 'x' }).announce).toBeNull();
  });

  test('a pending or unknown outcome blocks a second submit; read only and denied stop editing, throttling does not', () => {
    expect(presentControlStatus({ kind: 'pending', reference: 'a' })).toMatchObject({ blocksSubmit: true, blocksEditing: true });
    expect(presentControlStatus({ kind: 'unknown', reference: 'a' })).toMatchObject({ blocksSubmit: true, tone: 'unknown' });
    expect(presentControlStatus({ kind: 'denied', reason: 'forbidden' }).blocksEditing).toBe(true);
    expect(presentControlStatus({ kind: 'denied', reason: 'throttled' }).blocksEditing).toBe(false);
    expect(presentControlStatus({ kind: 'failed', retryable: true }).blocksSubmit).toBe(false);
    expect(presentControlStatus({ kind: 'failed', retryable: false }).blocksSubmit).toBe(true);
    expect(presentControlStatus({ kind: 'stale', observedAt: 'x' }).tone).toBe('stale');
  });

  test('uses the words it is given', () => {
    const labels = { ...defaultControlStatusLabels, invalidMany: '{count} حقول تحتاج إلى تصحيح' };
    expect(presentControlStatus({ kind: 'invalid', count: 4 }, labels).label).toBe('4 حقول تحتاج إلى تصحيح');
  });
});
