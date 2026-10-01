import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Config } from './Config';
import { ContextPanel } from './ContextPanel';
import type { Settings, SourcesReport, Context } from '../lib/api';
import { setLiveConnected } from '../lib/live';

const at = Date.parse('2026-10-01T00:00:00Z');
const name = 'github:acme/app';
const report: SourcesReport = { sources: [{ name, config: 'gh', kind: 'github', lastSuccess: new Date(at).toISOString(), lastRun: new Date(at).toISOString(), failing: false, stale: false, items: 1, hits: 1, charged: 1, notModified: 0, bytes: 0 }] };
const settings: Settings = { mode: 'solo', isolation: 'shared', addr: ':8080', storePath: ':memory:', sources: [{ name: 'gh', kind: 'github', repo: 'acme/app' }], slos: [], views: [], workspaces: [], defaultWorkspaces: [], retention: { events: 'off', metrics: '90d', snapshots: '27w' } };
const packet: Context = { item: { id: name, kind: 'Source', title: 'Source fixture', status: 'up', blockedBy: 0, unblocks: 0 }, related: [], blockers: [], links: [], steps: [], gather: [], stackTrace: [] };

afterEach(() => {
  setLiveConnected(false);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function start() {
  vi.useFakeTimers();
  vi.setSystemTime(at + 3_570_000);
  setLiveConnected(true);
  const http = vi.fn(() => Promise.reject(new Error('fixture forbids HTTP')));
  vi.stubGlobal('fetch', http);
  return http;
}

test('retained Config report becomes stale strictly after one hour without events or reads', async () => {
  const http = start();
  const load = vi.fn(async () => settings), loadDeps = vi.fn(async () => []), loadHealth = vi.fn(async () => report);
  render(<Config load={load} loadDeps={loadDeps} loadHealth={loadHealth} />);
  await act(async () => {});
  const table = screen.getByRole('table', { name: 'Sources' });
  expect(table).toHaveTextContent('synced 59m ago');
  await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
  expect(table).not.toHaveTextContent('stale');
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(table).toHaveTextContent('stale, last 1h ago');
  expect([load.mock.calls.length, loadDeps.mock.calls.length, loadHealth.mock.calls.length, http.mock.calls.length]).toEqual([1, 1, 1, 0]);
});

test('retained Source context becomes stale strictly after one hour without events or reads', async () => {
  const http = start(), load = vi.fn(async () => packet), sourceReport = vi.fn(async () => report), empty = vi.fn(async () => []);
  render(<ContextPanel id={name} load={load} sourceReport={sourceReport} people={empty} history={empty} similar={empty} search={empty} />);
  await act(async () => {});
  const row = screen.getByText('syncStatus').parentElement!;
  expect(row).toHaveTextContent('healthy');
  await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
  expect(row).toHaveTextContent('healthy');
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(row).toHaveTextContent('stale');
  expect([load.mock.calls.length, sourceReport.mock.calls.length, http.mock.calls.length]).toEqual([1, 1, 0]);
});

test('a clean Source remains fresh when either presentation mounts exactly at the one-hour deadline', async () => {
  start();
  vi.setSystemTime(at + 3_600_000);
  const sourceReport = async () => report, empty = async () => [];
  const first = render(<Config load={async () => settings} loadDeps={empty} loadHealth={sourceReport} />);
  await act(async () => {});
  expect(screen.getByRole('table', { name: 'Sources' })).toHaveTextContent('synced 1h ago');
  expect(screen.getByRole('table', { name: 'Sources' })).not.toHaveTextContent('stale');
  first.unmount();
  render(<ContextPanel id={name} load={async () => packet} sourceReport={sourceReport} people={empty} history={empty} similar={empty} search={empty} />);
  await act(async () => {});
  expect(screen.getByText('syncStatus').parentElement).toHaveTextContent('healthy');
});

test.each(['config', 'context'])('a fresh accepted %s report restores health and replaces the old expiry', async (view) => {
  const http = start();
  let current = report;
  const sourceReport = vi.fn(async () => current), load = vi.fn(async () => packet), empty = vi.fn(async () => []);
  const configLoad = vi.fn(async () => settings);
  const page = (sourcesReload: number) => view === 'config'
    ? <Config load={configLoad} loadDeps={empty} loadHealth={sourceReport} sourcesReload={sourcesReload} />
    : <ContextPanel id={name} load={load} sourceReport={sourceReport} people={empty} history={empty} similar={empty} search={empty} sourcesReload={sourcesReload} />;
  const { rerender } = render(page(0));
  await act(async () => {});
  const row = view === 'config' ? screen.getByRole('table', { name: 'Sources' }) : screen.getByText('syncStatus').parentElement!;
  await act(async () => { await vi.advanceTimersByTimeAsync(30_001); });
  expect(row).toHaveTextContent('stale');
  current = { sources: [{ ...report.sources![0], lastSuccess: new Date(Date.now()).toISOString() }] };
  rerender(page(1));
  await act(async () => {});
  expect(row).not.toHaveTextContent('stale');
  expect(row).toHaveTextContent(view === 'config' ? 'synced 0s ago' : 'healthy');
  await act(async () => { await vi.advanceTimersByTimeAsync(1001); });
  expect(row).not.toHaveTextContent('stale');
  expect(sourceReport).toHaveBeenCalledTimes(2);
  expect(view === 'config' ? configLoad : load).toHaveBeenCalledTimes(1);
  expect(http).not.toHaveBeenCalled();
});

test.each([
  ['failing', { failing: true }, 'failing'],
  ['server stale', { stale: true }, 'stale'],
  ['never succeeded', { lastSuccess: undefined }, 'stale'],
  ['invalid success time', { lastSuccess: 'not a timestamp' }, 'stale'],
])('Source freshness preserves %s precedence in both presentations', async (_reason, override, status) => {
  start();
  const sourceReport = async () => ({ sources: [{ ...report.sources![0], ...override }] });
  const empty = async () => [];
  const first = render(<Config load={async () => settings} loadDeps={empty} loadHealth={sourceReport} />);
  await act(async () => {});
  expect(screen.getByRole('table', { name: 'Sources' })).toHaveTextContent(status);
  first.unmount();
  render(<ContextPanel id={name} load={async () => packet} sourceReport={sourceReport} people={empty} history={empty} similar={empty} search={empty} />);
  await act(async () => {});
  expect(screen.getByText('syncStatus').parentElement).toHaveTextContent(status);
});
