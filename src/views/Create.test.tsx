import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { DeclareIncident, NewItem } from './Create';

test('New Release asks for the version, names and ids the release by it, part-of the scope', async () => {
  const create = vi.fn(async () => ({ applied: 2 }));
  const created = vi.fn();
  render(<NewItem kind="Release" scope="ws:curaos" create={create} onCreated={created} />);
  fireEvent.click(screen.getByRole('button', { name: 'New Release' }));
  const panel = screen.getByRole('region', { name: 'New Release' });
  expect(within(panel).getByRole('button', { name: 'Create Release' })).toBeDisabled();
  fireEvent.change(within(panel).getByLabelText('Version'), { target: { value: 'v0.4.0' } });
  expect(within(panel).getByLabelText('Id')).toHaveAttribute('placeholder', 'release:v0-4-0');
  fireEvent.click(within(panel).getByRole('button', { name: 'Create Release' }));
  await waitFor(() => expect(created).toHaveBeenCalledWith('release:v0-4-0'));
  expect(create).toHaveBeenCalledWith({ id: 'release:v0-4-0', kind: 'Release', title: 'v0.4.0', project: 'ws:curaos' });
  expect(screen.queryByRole('region', { name: 'New Release' })).toBeNull();
});

test('New Release offers the open work in scope as its targets and sends the picked ones', async () => {
  const create = vi.fn(async () => ({ applied: 4 }));
  const item = (id: string, kind: string, status = 'open') => ({ id, kind, title: `t ${id}`, status, blockedBy: 0, unblocks: 0 });
  const work = vi.fn(async () => [item('iss:1', 'Issue'), item('iss:2', 'Issue', 'resolved'), item('pr:3', 'PullRequest')]);
  render(<NewItem kind="Release" scope="ws:a" create={create} work={work} />);
  fireEvent.click(screen.getByRole('button', { name: 'New Release' }));
  const panel = screen.getByRole('region', { name: 'New Release' });
  const targets = within(panel).getByRole('listbox', { name: /^Targets/ });
  await waitFor(() => expect(within(targets).getAllByRole('option').map((o) => o.textContent)).toEqual(['Issue: t iss:1', 'PullRequest: t pr:3']));
  expect(work).toHaveBeenCalledWith('ws:a');
  (within(targets).getByRole('option', { name: 'Issue: t iss:1' }) as HTMLOptionElement).selected = true;
  (within(targets).getByRole('option', { name: 'PullRequest: t pr:3' }) as HTMLOptionElement).selected = true;
  fireEvent.change(targets);
  fireEvent.change(within(panel).getByLabelText('Version'), { target: { value: 'v1' } });
  fireEvent.click(within(panel).getByRole('button', { name: 'Create Release' }));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ id: 'release:v1', kind: 'Release', title: 'v1', project: 'ws:a', targets: ['iss:1', 'pr:3'] }));
});

test('a live change refreshes the target options in an open Release form', async () => {
  const item = (id: string, title: string) => ({ id, kind: 'Issue', title, status: 'open', blockedBy: 0, unblocks: 0 });
  let workCalls = 0;
  const work = vi.fn(async () => [item('iss:1', ++workCalls === 1 ? 'old issue' : 'new issue')]);
  const view = (reload: number) => <NewItem kind="Release" scope="ws:a" work={work} reload={reload} />;
  const { rerender } = render(view(0));
  fireEvent.click(screen.getByRole('button', { name: 'New Release' }));
  const panel = screen.getByRole('region', { name: 'New Release' });
  const targets = within(panel).getByRole('listbox', { name: /^Targets/ });
  await waitFor(() => expect(within(targets).getByRole('option').textContent).toBe('Issue: old issue'));

  rerender(view(1));
  await waitFor(() => expect(within(targets).getByRole('option').textContent).toBe('Issue: new issue'));
  expect(work).toHaveBeenCalledTimes(2);
  expect(work).toHaveBeenLastCalledWith('ws:a');
});

test('a Release title, when given, wins over the version', async () => {
  const create = vi.fn(async () => ({ applied: 2 }));
  render(<NewItem kind="Release" create={create} />);
  fireEvent.click(screen.getByRole('button', { name: 'New Release' }));
  const panel = screen.getByRole('region', { name: 'New Release' });
  fireEvent.change(within(panel).getByLabelText('Version'), { target: { value: 'v0.4.0' } });
  fireEvent.change(within(panel).getByLabelText(/^Title/), { target: { value: 'v0.4: MCP packets' } });
  fireEvent.click(within(panel).getByRole('button', { name: 'Create Release' }));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ id: 'release:v0-4-0', kind: 'Release', title: 'v0.4: MCP packets' }));
});

test('a typed id wins, no scope sends no project, and a refusal shows the reason', async () => {
  const create = vi.fn(async () => {
    throw new Error('create failed: 409 iss:1 exists');
  });
  render(<NewItem kind="Issue" create={create} />);
  fireEvent.click(screen.getByRole('button', { name: 'New Issue' }));
  const panel = screen.getByRole('region', { name: 'New Issue' });
  fireEvent.change(within(panel).getByLabelText('Title'), { target: { value: 'x' } });
  fireEvent.change(within(panel).getByLabelText('Id'), { target: { value: 'iss:1' } });
  fireEvent.click(within(panel).getByRole('button', { name: 'Create Issue' }));
  await waitFor(() => expect(within(panel).getByRole('alert')).toHaveTextContent('create failed: 409 iss:1 exists'));
  expect(create).toHaveBeenCalledWith({ id: 'iss:1', kind: 'Issue', title: 'x' });
  fireEvent.click(within(panel).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('region', { name: 'New Issue' })).toBeNull();
});

test('Declare incident posts a declare in the scope with the severity, and reports the id', async () => {
  const declare = vi.fn(async () => ({ id: 'incident:api-down', kind: 'Incident', title: 'API down', status: 'open', blockedBy: 0, unblocks: 0 }));
  const declared = vi.fn();
  render(<DeclareIncident scope="repo:web" declare={declare} onDeclared={declared} />);
  fireEvent.click(screen.getByRole('button', { name: 'Declare incident' }));
  const panel = screen.getByRole('region', { name: 'Declare incident' });
  fireEvent.change(within(panel).getByLabelText('What is degraded'), { target: { value: 'API down' } });
  fireEvent.change(within(panel).getByLabelText('Severity'), { target: { value: 'ticket' } });
  fireEvent.click(within(panel).getByRole('button', { name: 'Declare' }));
  await waitFor(() => expect(declared).toHaveBeenCalledWith('incident:api-down'));
  expect(declare).toHaveBeenCalledWith({ id: 'incident:api-down', title: 'API down', severity: 'ticket', occursIn: ['repo:web'] });
});

test('a declare with no scope sends no occursIn, and a refusal shows the reason', async () => {
  const declare = vi.fn(async () => {
    throw new Error('declare failed: 400 a new incident needs occursIn');
  });
  render(<DeclareIncident declare={declare} />);
  fireEvent.click(screen.getByRole('button', { name: 'Declare incident' }));
  const panel = screen.getByRole('region', { name: 'Declare incident' });
  fireEvent.change(within(panel).getByLabelText('What is degraded'), { target: { value: 'db slow' } });
  fireEvent.click(within(panel).getByRole('button', { name: 'Declare' }));
  await waitFor(() => expect(within(panel).getByRole('alert')).toHaveTextContent('a new incident needs occursIn'));
  expect(declare).toHaveBeenCalledWith({ id: 'incident:db-slow', title: 'db slow', severity: 'page' });
  // The head button toggles the panel closed too.
  fireEvent.click(screen.getByRole('button', { name: 'Declare incident' }));
  expect(screen.queryByRole('region', { name: 'Declare incident' })).toBeNull();
});
