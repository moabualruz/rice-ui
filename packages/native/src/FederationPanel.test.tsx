import {
  defaultFederationLabels,
  type FederationRead,
  type FederationRow,
  type FederationState,
  federationRows,
  readPanelRecord,
  useFederationPanel,
} from '@moabualruz/rice-ui-core/federation';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import fixture from '../../core/test/fixtures/federation-v1/panel-review-with-pending.json';
import { FederationPanel } from './FederationPanel';

const states: FederationState[] = ['ok', 'stale', 'pending', 'unavailable', 'denied', 'unsupported-version'];
const rows: FederationRow[] = states.map((state) => ({
  key: state,
  kind: 'source',
  product: 'rice-review',
  label: state,
  state,
  count: state === 'ok' ? 0 : 'unknown',
  denominator: 'unknown',
  unit: 'reports',
}));
const panel = readPanelRecord(fixture, fixture.project);
const options = { project: panel.project, product: 'rice-review', permissionEpoch: 7, now: Date.parse(panel.sources[0].evaluatedAt) };
const read: FederationRead = async (request) =>
  request.path === '/api/v1/discovery'
    ? { schema: 'federation/v1/discovery', contracts: { api: { min: '1.0.0', max: '1.0.0' } } }
    : request.path === '/api/v1/scope'
      ? { schema: 'federation/v1/scope', scope: { project: panel.project }, aclEpoch: 7 }
      : fixture;

test('every row state has an accessible text name, with unavailable counts unknown and observed zero visible', async () => {
  await render(<FederationPanel view={{ rows, noSibling: false, loading: false }} />);
  expect(screen.getByRole('heading', { name: 'Linked context' })).toBeOnTheScreen();
  for (const state of states)
    expect(
      screen.getByRole('text', { name: `rice-review, ${state}, ${defaultFederationLabels.states[state]}, ${state === 'ok' ? '0' : 'Unknown'} of Unknown reports` }),
    ).toBeOnTheScreen();
});

test('standalone empty, loading and custom labels stay explicit', async () => {
  const rendered = await render(
    <FederationPanel
      view={{ rows: [], noSibling: true, loading: false }}
      labels={{ ...defaultFederationLabels, noSibling: 'Kein Geschwisterprodukt eingerichtet', empty: 'Keine Referenzen' }}
    />,
  );
  expect(screen.getByText('Kein Geschwisterprodukt eingerichtet')).toBeOnTheScreen();
  expect(screen.getByText('Keine Referenzen')).toBeOnTheScreen();
  await rendered.rerender(<FederationPanel view={{ rows: [], noSibling: false, loading: true }} />);
  expect(screen.getByText('Loading linked context')).toBeOnTheScreen();
});

test('owner navigation forwards context only, never an Edit apply or source credential', async () => {
  const onOpenOwner = jest.fn();
  const view = { rows: federationRows(panel, options.now), noSibling: false, loading: false };
  const rendered = await render(<FederationPanel view={view} onOpenOwner={onOpenOwner} />);
  await fireEvent.press(screen.getByRole('link', { name: 'Open report rpt-5521' }));
  expect(onOpenOwner).toHaveBeenCalledWith(
    expect.objectContaining({ authentication: 'owner', project: fixture.project, version: '3', object: { id: 'rpt-5521', kind: 'review.report' } }),
  );
  await rendered.rerender(<FederationPanel view={{ ...view, rows: view.rows.map((row) => ({ ...row, state: 'denied' })) }} onOpenOwner={onOpenOwner} />);
  expect(screen.queryByRole('link')).toBeNull();
});

test('a directly supplied native view cannot open a credential-bearing owner link', async () => {
  const view = {
    rows: federationRows(panel, options.now).map((row) => (row.link ? { ...row, link: { ...row.link, href: 'https://review.example.org/x?token=fixture' } } : row)),
    noSibling: false,
    loading: false,
  };
  await render(<FederationPanel view={view} onOpenOwner={jest.fn()} />);
  expect(screen.queryByRole('link')).toBeNull();
});

test('native headless hook loads all rows, then redacts them when the source is revoked', async () => {
  let revoked = false;
  const source: FederationRead = (request) => (revoked ? Promise.reject({ status: 403 }) : read(request));
  const { result, rerender } = await renderHook(({ revision }: { revision: number }) => useFederationPanel({ ...options, read: source, reload: [revision] }), {
    initialProps: { revision: 0 },
  });
  await waitFor(() => expect(result.current.rows).toHaveLength(3));
  expect(result.current.rows.map((row) => row.state)).toEqual(['ok', 'ok', 'pending']);
  revoked = true;
  await rerender({ revision: 1 });
  await waitFor(() => expect(result.current.rows[0]?.state).toBe('denied'));
  expect(result.current.rows).toHaveLength(1);
  expect(JSON.stringify(result.current)).not.toContain('rpt-5521');
});

test.each(['unavailable', 'stale', 'denied', 'unsupported-version'] as const)('native headless failure %s is explicit and has no cached details', async (state) => {
  const source: FederationRead = async (request) => {
    if (state === 'unavailable' || state === 'denied') throw Object.assign(new Error(state), { status: state === 'denied' ? 403 : 503 });
    if (request.path === '/api/v1/discovery' && state === 'unsupported-version') return { schema: 'federation/v1/discovery', contracts: { api: { min: '2.0.0', max: '2.0.0' } } };
    if (request.path === '/api/v1/scope') return { schema: 'federation/v1/scope', scope: { project: panel.project }, aclEpoch: 6 };
    return read(request);
  };
  const { result } = await renderHook(() => useFederationPanel({ ...options, read: source }));
  await waitFor(() => expect(result.current.rows[0]?.state).toBe(state));
  expect(result.current.rows[0]?.count).toBe('unknown');
  expect(JSON.stringify(result.current)).not.toContain('rpt-5521');
});

test('native hook works alone and invalidates cached local references on an epoch change', async () => {
  const { result, rerender } = await renderHook(({ epoch }: { epoch: number }) => useFederationPanel({ ...options, permissionEpoch: epoch, local: panel }), {
    initialProps: { epoch: 7 },
  });
  expect(result.current.noSibling).toBe(true);
  expect(result.current.rows).toHaveLength(3);
  await act(async () => {
    await rerender({ epoch: 8 });
  });
  expect(result.current.rows[0]?.state).toBe('denied');
  expect(JSON.stringify(result.current)).not.toContain('rpt-5521');
});
