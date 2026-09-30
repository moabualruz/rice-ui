import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Access } from './Access';
import type { Access as AccessReport, Whoami } from '../lib/api';

const me: Whoami = { person: 'person/mkh', title: 'mkh', via: 'owner', mode: 'solo', agent: false, authenticated: true, memberships: [{ scope: 'ws:curaos', title: 'curaos', kind: 'Workspace', role: 'owner' }] };
const report: AccessReport = {
  mode: 'team',
  scope: 'ws:curaos',
  summary: '2 grants on curaos',
  teams: [{ id: 'team/core', title: 'core', members: 3, source: 'keycloak' }],
  grants: [
    { member: 'team/core', memberKind: 'Team', memberTitle: 'core', role: 'member', scope: 'ws:curaos', scopeKind: 'Workspace', scopeTitle: 'curaos', source: 'keycloak' },
    { member: 'person/ana', memberKind: 'Person', memberTitle: 'Ana', role: 'admin', scope: 'ws:curaos', scopeKind: 'Workspace', scopeTitle: 'curaos', source: '' },
  ],
};

test('Access shows who you are, the teams and every role grant on the scope', async () => {
  const load = vi.fn(async () => report);
  render(<Access scope="ws:curaos" scopeTitle="curaos" me={me} load={load} />);
  expect(await screen.findByText('2 grants on curaos')).toBeInTheDocument();
  expect(load).toHaveBeenCalledWith('ws:curaos');
  const you = screen.getByRole('region', { name: 'You' });
  expect(you).toHaveTextContent('mkh');
  expect(you).toHaveTextContent('owner');
  expect(you).toHaveTextContent('curaos · owner');
  expect(within(screen.getByRole('table', { name: 'Teams' })).getByRole('row', { name: /core 3 keycloak/ })).toBeInTheDocument();
  const roles = screen.getByRole('table', { name: 'Roles' });
  expect(roles).toHaveTextContent('coremembercuraosedit in keycloak');
  expect(roles).toHaveTextContent('Anaadmincuraoslocal');
});

test('solo mode with no grants, anonymous callers and no teams read as such', async () => {
  render(<Access me={{ ...me, person: '', title: '', memberships: [], signIn: 'Sign in through the edge' }} load={async () => ({ mode: 'solo', scope: '', summary: '', teams: [], grants: [] })} />);
  expect(await screen.findByText('No teams')).toBeInTheDocument();
  expect(screen.getByText(/Solo mode enforces no role/)).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'You' })).toHaveTextContent('anonymous');
  expect(screen.getByText('Sign in through the edge')).toBeInTheDocument();
  expect(screen.getByText('no team or scope membership')).toBeInTheDocument();
});

test('team mode with no grants, loading, and a failed load with retry', async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error('access request failed: 403');
    return { ...report, grants: [] };
  });
  render(<Access me={null} load={load} scopeTitle="curaos" />);
  expect(screen.getByRole('status', { name: 'Loading who you are' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('access request failed: 403'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Nobody holds a role on curaos yet.')).toBeInTheDocument();
});

test('a caller who manages no scope reads a notice, not an empty grant table', async () => {
  render(<Access me={{ ...me, mode: 'team', memberships: [{ scope: 'tenant:acme', title: 'acme', kind: 'Tenant', role: 'viewer' }] }} load={async () => ({ mode: 'team', scope: '', teams: [], grants: [], restricted: true })} />);
  expect(await screen.findByText('Access is for admins')).toBeInTheDocument();
  expect(screen.queryByRole('table', { name: 'Roles' })).not.toBeInTheDocument();
  expect(screen.queryByText('No teams')).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'You' })).toHaveTextContent('acme · viewer');
});

test('reload refetches access for the current scope', async () => {
  const load = vi.fn(async () => report);
  const props = { scope: 'ws:curaos', scopeTitle: 'curaos', me, load };
  const { rerender } = render(<Access {...props} reload={0} />);
  expect(await screen.findByText('2 grants on curaos')).toBeInTheDocument();

  rerender(<Access {...props} reload={1} />);

  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(screen.getByText('2 grants on curaos')).toBeInTheDocument();
});

test('changing scope clears grants and rejects a delayed refresh of the previous scope', async () => {
  let resolveRefresh!: (value: AccessReport) => void;
  let resolveScope!: (value: AccessReport) => void;
  const refresh = new Promise<AccessReport>((resolve) => { resolveRefresh = resolve; });
  const next = new Promise<AccessReport>((resolve) => { resolveScope = resolve; });
  const load = vi.fn().mockResolvedValueOnce(report).mockReturnValueOnce(refresh).mockReturnValueOnce(next);
  const props = { scopeTitle: 'curaos', me, load };
  const { rerender } = render(<Access {...props} scope="ws:curaos" reload={0} />);
  expect(await screen.findByText('2 grants on curaos')).toBeInTheDocument();
  rerender(<Access {...props} scope="ws:curaos" reload={1} />);
  expect(screen.getByText('2 grants on curaos')).toBeInTheDocument();
  rerender(<Access {...props} scope="ws:other" reload={1} />);
  expect(screen.queryByText('2 grants on curaos')).not.toBeInTheDocument();
  expect(screen.queryByRole('table', { name: 'Roles' })).not.toBeInTheDocument();
  await act(async () => resolveRefresh(report));
  expect(screen.queryByText('2 grants on curaos')).not.toBeInTheDocument();
  await act(async () => resolveScope({ ...report, scope: 'ws:other', summary: 'Other scope', grants: [] }));
  expect(screen.getByText('Other scope')).toBeInTheDocument();
});
