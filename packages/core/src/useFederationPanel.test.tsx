import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import fixture from '../test/fixtures/federation-v1/panel-review-with-pending.json';
import { ApiError } from './client';
import { createMemoryTokenStore, createSession } from './session';
import { type FederationRead, loadFederationPanel, readPanelRecord, useFederationPanel } from './useFederationPanel';

const panel = readPanelRecord(fixture, fixture.project);
const options = { project: panel.project, product: 'rice-review', permissionEpoch: 7, now: Date.parse(panel.sources[0].evaluatedAt) };
function transport(record: unknown = fixture, epoch = 7, version = '1.0.0'): FederationRead {
  return vi.fn(async (request) => {
    expect(request.method).toBe('GET');
    if (request.path === '/api/v1/discovery') return { schema: 'federation/v1/discovery', contracts: { api: { min: version, max: version } } };
    if (request.path === '/api/v1/scope') return { schema: 'federation/v1/scope', scope: { project: panel.project }, aclEpoch: epoch };
    return record;
  });
}

test.each([
  ['consumed', 'observedAt'],
  ['pending', 'since'],
] as const)('rejects a %s timestamp without a zone', (list, field) => {
  const record = { ...fixture, [list]: [{ ...fixture[list][0], [field]: '2026-10-12T00:01:00' }] };
  expect(() => readPanelRecord(record, panel.project)).toThrow('unavailable');
});

test('loads panel rows after discovery and current owner scope, using reads only', async () => {
  const read = transport();
  const { result } = renderHook(() => useFederationPanel({ ...options, read }));
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.rows).toHaveLength(3));
  expect(result.current.rows.map((row) => row.state)).toEqual(['ok', 'ok', 'pending']);
  expect(read).toHaveBeenCalledTimes(3);
  expect('write' in result.current).toBe(false);
  expect('apply' in result.current).toBe(false);
  const readOnly: Extract<keyof typeof result.current, 'apply' | 'write'> extends never ? (Parameters<FederationRead>[0]['method'] extends 'GET' ? true : never) : never = true;
  expect(readOnly).toBe(true);
});

test.each([
  [new ApiError(503), 'unavailable'],
  [new ApiError(403), 'denied'],
  [new ApiError(401), 'denied'],
])('failure %s clears cached reference details and returns %s with unknown counts', async (error, state) => {
  const good = transport();
  let denied = false;
  const read: FederationRead = (request) => (denied ? Promise.reject(error) : good(request));
  const { result, rerender } = renderHook(({ reload }) => useFederationPanel({ ...options, read, reload: [reload] }), { initialProps: { reload: 0 } });
  await waitFor(() => expect(result.current.rows).toHaveLength(3));
  denied = true;
  rerender({ reload: 1 });
  await waitFor(() => expect(result.current.rows[0]?.state).toBe(state));
  expect(result.current.rows).toHaveLength(1);
  expect(result.current.rows[0]).toMatchObject({ count: 'unknown', denominator: 'unknown' });
  expect(JSON.stringify(result.current)).not.toContain('rpt-5521');
  expect(JSON.stringify(result.current)).not.toContain('sha256:');
});

test.each([
  [6, '1.0.0', 'stale'],
  [7, '2.0.0', 'unsupported-version'],
])('epoch %s and version %s fail closed as %s before loading details', async (epoch, version, state) => {
  const read = transport(fixture, epoch, version);
  const { result } = renderHook(() => useFederationPanel({ ...options, read }));
  await waitFor(() => expect(result.current.rows[0]?.state).toBe(state));
  expect(read).toHaveBeenCalledTimes(state === 'stale' ? 2 : 1);
  expect(result.current.rows[0]?.count).toBe('unknown');
});

test('partial records are explicitly stale, not a green total', async () => {
  const record = { ...fixture, sources: [{ ...fixture.sources[0], state: 'partial', count: 1, partial: { reason: 'scope-filtered', missing: 2 } }] };
  const read = transport(record);
  const { result } = renderHook(() => useFederationPanel({ ...options, read }));
  await waitFor(() => expect(result.current.rows).toHaveLength(3));
  expect(result.current.rows.slice(0, 2).map((row) => row.state)).toEqual(['stale', 'stale']);
  expect(result.current.rows[0]?.partial).toMatchObject({ reason: 'scope-filtered', missing: 2 });
});

test('permission epoch replacement hides cached details immediately and rejects an old reply', async () => {
  const old = transport();
  let resolve!: (value: unknown) => void;
  const pending = new Promise<unknown>((done) => {
    resolve = done;
  });
  const read: FederationRead = (request) => (request.path === '/api/v1/panel' ? pending : old(request));
  const { result, rerender } = renderHook(({ epoch }) => useFederationPanel({ ...options, read, permissionEpoch: epoch }), { initialProps: { epoch: 7 } });
  await act(async () => {});
  rerender({ epoch: 8 });
  expect(result.current.rows).toEqual([]);
  await act(async () => resolve(fixture));
  await waitFor(() => expect(result.current.rows[0]?.state).toBe('stale'));
  expect(JSON.stringify(result.current)).not.toContain('rpt-5521');
});

test('a product works alone, preserving local references and saying no sibling is configured', () => {
  const { result, rerender } = renderHook(({ epoch, local }) => useFederationPanel({ ...options, permissionEpoch: epoch, local }), { initialProps: { epoch: 7, local: panel } });
  expect(result.current).toMatchObject({ noSibling: true, loading: false });
  expect(result.current.rows).toHaveLength(3);
  rerender({ epoch: 8, local: panel });
  expect(result.current.rows[0]?.state).toBe('denied');
  expect(result.current.rows).toHaveLength(1);
  rerender({ epoch: 8, local: { ...panel } });
  expect(result.current.rows).toHaveLength(3);
});

test('replacing a session at the same epoch immediately redacts local details until a new record binds', async () => {
  const first = createSession({ store: createMemoryTokenStore() });
  const replacement = createSession({ store: createMemoryTokenStore() });
  await first.authenticate('first-disposable-fixture');
  await replacement.authenticate('replacement-disposable-fixture');
  expect(first.getSnapshot().epoch).toBe(replacement.getSnapshot().epoch);
  const { result, rerender } = renderHook(({ session, local }) => useFederationPanel({ ...options, local, session }), {
    initialProps: { session: first, local: panel },
  });
  expect(result.current.rows).toHaveLength(3);
  rerender({ session: replacement, local: panel });
  expect(result.current.rows).toHaveLength(1);
  expect(result.current.rows[0]?.state).toBe('denied');
  expect(JSON.stringify(result.current)).not.toContain('rpt-5521');
  expect(JSON.stringify(result.current)).not.toContain('sha256:');
  expect(result.current.rows.every((row) => !row.link)).toBe(true);
  rerender({ session: replacement, local: { ...panel } });
  expect(result.current.rows).toHaveLength(3);
});

test('revoking the session hides cached local details and does not fetch or reauthenticate', async () => {
  const session = createSession({ store: createMemoryTokenStore() });
  await session.authenticate('disposable-fixture');
  const { result } = renderHook(() => useFederationPanel({ ...options, local: panel, session }));
  expect(result.current.rows).toHaveLength(3);
  await act(async () => {
    await session.invalidate('revoked');
  });
  expect(result.current.rows[0]?.state).toBe('denied');
  expect(JSON.stringify(result.current)).not.toContain('rpt-5521');
});

test('a standalone product with no local references is an empty non-error view', () => {
  const { result } = renderHook(() => useFederationPanel(options));
  expect(result.current).toEqual({ rows: [], noSibling: true, loading: false });
});

test('an observed source becomes stale when its budget expires without a parent rerender', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(panel.sources[0].fetchedAt) + 30000);
  try {
    const { result, unmount } = renderHook(() => useFederationPanel({ ...options, now: undefined, local: panel }));
    expect(result.current.rows[0]?.state).toBe('ok');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30001);
    });
    expect(result.current.rows[0]?.state).toBe('stale');
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

test('unauthenticated sessions do not invoke the product reader', async () => {
  const session = createSession({ store: createMemoryTokenStore() });
  const read = transport();
  const { result } = renderHook(() => useFederationPanel({ ...options, read, session }));
  await act(async () => {});
  expect(result.current.rows[0]?.state).toBe('denied');
  expect(read).not.toHaveBeenCalled();
});

test('unsupported panel versions and mismatched scopes do not return details', async () => {
  await expect(loadFederationPanel(transport({ ...fixture, schema: 'federation/v2/panel' }), options.project, 7)).rejects.toMatchObject({ state: 'unsupported-version' });
  await expect(loadFederationPanel(transport({ ...fixture, project: 'another' }), options.project, 7)).rejects.toMatchObject({ state: 'denied' });
});
