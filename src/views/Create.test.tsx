import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { DeclareIncident, NewItem } from './Create';

test('New Release creates through scaffold with a slug id, part-of the scope, and reports the id', async () => {
  const create = vi.fn(async () => ({ applied: 2 }));
  const created = vi.fn();
  render(<NewItem kind="Release" scope="ws:curaos" create={create} onCreated={created} />);
  fireEvent.click(screen.getByRole('button', { name: 'New Release' }));
  const panel = screen.getByRole('region', { name: 'New Release' });
  fireEvent.change(within(panel).getByLabelText('Title'), { target: { value: 'v0.4: MCP packets' } });
  expect(within(panel).getByLabelText('Id')).toHaveAttribute('placeholder', 'release:v0-4-mcp-packets');
  fireEvent.click(within(panel).getByRole('button', { name: 'Create Release' }));
  await waitFor(() => expect(created).toHaveBeenCalledWith('release:v0-4-mcp-packets'));
  expect(create).toHaveBeenCalledWith({ id: 'release:v0-4-mcp-packets', kind: 'Release', title: 'v0.4: MCP packets', project: 'ws:curaos' });
  expect(screen.queryByRole('region', { name: 'New Release' })).toBeNull();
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
