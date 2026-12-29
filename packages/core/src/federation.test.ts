import { expect, test } from 'vitest';

import observed from '../test/fixtures/federation-v1/freshness-observed-zero.json';
import partial from '../test/fixtures/federation-v1/freshness-partial.json';
import stale from '../test/fixtures/federation-v1/freshness-stale.json';
import unavailable from '../test/fixtures/federation-v1/freshness-unavailable-unknown.json';
import fixture from '../test/fixtures/federation-v1/panel-review-with-pending.json';
import { defaultFederationLabels, type FederationPanel, federationRows, federationRowText, ownerLink } from './federation';
import { readPanelRecord } from './useFederationPanel';

const panel = readPanelRecord(fixture, fixture.project);
const link = panel.links[0];

test.each([
  [observed, 'ok', 0],
  [stale, 'stale', stale.count],
  [partial, 'stale', partial.count],
  [unavailable, 'unavailable', 'unknown'],
])('golden freshness %j produces %s without inventing a zero', (source, state, count) => {
  const record = readPanelRecord({ ...fixture, consumed: [], pending: [], sources: [source] }, fixture.project);
  const rows = federationRows(record, Date.parse((source as typeof observed).evaluatedAt));
  expect(rows[0]).toMatchObject({ state, count });
  if (state === 'unavailable') expect(rows[0]?.denominator).toBe('unknown');
});

test.each(['observedAt', 'fetchedAt', 'evaluatedAt'] as const)('a source with no zone on %s is unavailable', (field) => {
  const source = { ...panel.sources[0], observedAt: '2026-10-10T00:00:00Z', fetchedAt: '2026-10-12T00:00:00Z', evaluatedAt: '2026-10-14T00:00:00Z' };
  const rows = federationRows({ ...panel, sources: [{ ...source, [field]: source[field].slice(0, -1) }] }, Date.UTC(2026, 9, 14));
  expect(rows[0]).toMatchObject({ state: 'unavailable', count: 'unknown' });
});

test('the panel preserves immutable reference, filters and pending delivery details', () => {
  const rows = federationRows(panel, Date.parse(panel.sources[0].evaluatedAt));
  expect(rows.map((row) => row.state)).toEqual(['ok', 'ok', 'pending']);
  expect(rows[0]).toMatchObject({ count: 0, denominator: 12, filters: [{ field: 'verdict', value: 'failed' }] });
  expect(rows[1]).toMatchObject({
    digest: panel.consumed[0]?.digest,
    version: '3',
    link: { authentication: 'owner', project: fixture.project, object: link.object, version: '3' },
  });
  expect(rows[2]).toMatchObject({ attempts: 3, observedAt: '2026-10-12T11:01:00Z' });
  const words = rows.map((row) => federationRowText(row)).join('\n');
  expect(words).toContain('0 of 12 reports');
  expect(words).toContain('freshness budget 60 seconds');
  expect(words).toContain('Digest: sha256:');
  expect(words).toContain('Delivery attempts: 3');
});

test('aging and partial sources cannot present references as green; unavailable dominates another source', () => {
  expect(
    federationRows(panel, Date.parse(panel.sources[0].fetchedAt) + 61000)
      .slice(0, 2)
      .map((row) => row.state),
  ).toEqual(['stale', 'stale']);
  const input: FederationPanel = {
    ...panel,
    sources: [...panel.sources, { ...panel.sources[0], state: 'unavailable', count: 'unknown', denominator: { unit: 'reports', count: 'unknown' }, observedAt: null }],
  };
  const reference = federationRows(input, Date.parse(panel.sources[0].evaluatedAt)).find((row) => row.kind === 'reference');
  expect(reference?.state).toBe('unavailable');
  expect(reference?.link).toBeUndefined();
});

test.each([
  'http://review.example.org/x',
  'https://user:password@review.example.org/x',
  'https://review.example.org/x?token=fixture',
  'https://review.example.org/x#token=fixture',
  'https://review.example.org/x?',
  'https://review.example.org/ x',
])('credential-bearing or unsafe owner URI %s is not a descriptor', (href) => {
  expect(ownerLink({ ...link, href })).toBeUndefined();
});

test('owner links whitelist context and never copy authentication material', () => {
  const result = ownerLink({ ...link, token: 'disposable-marker', headers: { Authorization: 'disposable-marker' } } as typeof link);
  expect(result).toMatchObject({ authentication: 'owner', object: link.object, project: link.project, version: link.version });
  expect(JSON.stringify(result)).not.toContain('disposable-marker');
  expect(ownerLink({ ...link, version: '' })).toBeUndefined();
  expect(ownerLink({ ...link, action: 'apply' } as never)).toBeUndefined();
  expect(ownerLink({ ...link, href: 'not-an-url' })).toBeUndefined();
});

test('invalid times/counts never manufacture a successful source, and unknown remains textual', () => {
  const input: FederationPanel = { ...panel, sources: [{ ...panel.sources[0], fetchedAt: 'not-a-time', count: 0 }] };
  expect(federationRows(input)[0]).toMatchObject({ state: 'unavailable', count: 'unknown', denominator: 'unknown' });
  const row = {
    ...federationRows(panel, Date.parse(panel.sources[0].evaluatedAt))[0],
    count: 'unknown' as const,
    denominator: 'unknown' as const,
    partial: { reason: 'source-timeout' as const },
  };
  expect(federationRowText(row, { ...defaultFederationLabels, unknown: 'Unbekannt' })).toContain('Unbekannt of Unbekannt');
  expect(federationRowText(row)).toContain('Partial: source-timeout');
});

test.each([{ schema: 'federation/v2/panel' }, { project: 'another-project' }, { consumed: [{}] }, { sources: [{}] }, { pending: [{}] }, { links: [{}] }, { consumed: null }])(
  'malformed or cross-project panel %j fails closed',
  (patch) => {
    expect(() => readPanelRecord({ ...fixture, ...patch }, fixture.project)).toThrow();
  },
);
