import { describe, expect, test } from 'vitest';

import { type ApiError, describeCoverage, describeError, describeExport, describeRedaction, formatBytes, isRedaction } from './listStates';

const error = (extra: Partial<ApiError> = {}): ApiError => ({
  class: 'unavailable-backend',
  code: 'index-offline',
  message: 'The index did not answer.',
  correlationId: 'req-7f3a',
  ...extra,
});

describe('describeError', () => {
  test('the message is returned exactly as the API wrote it, with class, code and request id', () => {
    const d = describeError(error({ message: 'The index   did not answer.' }));
    expect(d.message).toBe('The index   did not answer.');
    expect(d.lines).toEqual([
      { label: 'Class', value: 'unavailable-backend' },
      { label: 'Code', value: 'index-offline' },
      { label: 'Request id', value: 'req-7f3a' },
    ]);
    expect(d.retryable).toBe(false);
    expect(d.retryNote).toBeUndefined();
  });

  test('scopes and fields are listed; the retry hint follows the API', () => {
    const d = describeError(
      error({
        class: 'invalid',
        requiredScopes: ['work.read', 'work.write'],
        fields: [
          { pointer: '/limit', code: 'too-large' },
          { pointer: '', code: 'required' },
        ],
        retry: { retryable: true, afterSeconds: 30 },
      }),
    );
    expect(d.lines.slice(3)).toEqual([
      { label: 'Required scopes', value: 'work.read, work.write' },
      { label: 'Fields', value: '/limit (too-large), / (required)' },
    ]);
    expect(d.retryable).toBe(true);
    expect(d.retryNote).toBe('Retry in 30 seconds');
  });

  test('a retryable error without a delay has no note; a non retryable one says so; labels are replaceable', () => {
    expect(describeError(error({ retry: { retryable: true } })).retryNote).toBeUndefined();
    expect(describeError(error({ retry: { retryable: false } })).retryNote).toBe('Retrying will not help');
    expect(describeError(error({ retry: { retryable: false } }), { requestId: 'Anfrage', notRetryable: 'Nein' })).toMatchObject({
      retryNote: 'Nein',
      lines: [{}, {}, { label: 'Anfrage' }],
    });
  });
});

describe('describeCoverage', () => {
  test('full coverage is not partial', () => {
    expect(describeCoverage({ answered: 5, total: 5 })).toMatchObject({ partial: false, text: 'Covers 5 of 5 (100%)' });
  });

  test('partial coverage names the sources that did not answer and the reason', () => {
    const d = describeCoverage({ answered: 3, total: 5, missing: ['gateway', 'billing'], reason: 'Two sources timed out.' });
    expect(d).toEqual({ partial: true, text: 'Covers 3 of 5 (60%)', missing: 'Not answered: gateway, billing', reason: 'Two sources timed out.' });
  });

  test('no sources, or numbers that cannot be right, are partial and never claim full coverage', () => {
    expect(describeCoverage({ answered: 0, total: 0 })).toMatchObject({ partial: true, text: 'Covers No items' });
    expect(describeCoverage({ answered: 6, total: 5 })).toMatchObject({ partial: true, text: 'Covers Unknown' });
    expect(describeCoverage({ answered: 0, total: 4 }).text).toBe('Covers 0 of 4 (0%)');
  });

  test('the wording is replaceable', () => {
    expect(describeCoverage({ answered: 1, total: 2, missing: ['a'] }, { scope: (t) => `Abdeckung ${t}`, missing: (n) => `Fehlt: ${n}` })).toMatchObject({
      text: 'Abdeckung 1 of 2 (50%)',
      missing: 'Fehlt: a',
    });
  });
});

describe('redaction, bytes and exports', () => {
  test('a redaction never carries a value; the description gives the reason when there is one', () => {
    expect(isRedaction({ redacted: true })).toBe(true);
    expect(isRedaction({ redacted: false })).toBe(false);
    expect(isRedaction('secret')).toBe(false);
    expect(isRedaction(null)).toBe(false);
    expect(describeRedaction({ redacted: true })).toBe('Redacted');
    expect(describeRedaction({ redacted: true, reason: 'retention policy' })).toBe('Redacted: retention policy');
    expect(describeRedaction({ redacted: true }, { redacted: 'Geschwaerzt' })).toBe('Geschwaerzt');
  });

  test.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1 KB'],
    [1536, '1.5 KB'],
    [5 * 1024 * 1024, '5 MB'],
    [3 * 1024 ** 5, '3072 TB'],
    [-1, ''],
    [Number.NaN, ''],
  ])('%d bytes is %j', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });

  test('an export is described by format, size and rows', () => {
    expect(describeExport({ format: 'csv', bytes: 2048, rows: 1204 })).toBe('CSV, 2 KB, 1204 rows');
    expect(describeExport({ format: 'json' })).toBe('JSON');
  });
});
