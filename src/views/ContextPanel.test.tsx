import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { ContextPanel, byRelation, nextSteps } from './ContextPanel';
import { SimilarityNotConfigured, type ChangeEvent, type Context, type FleetHealth, type Item, type Mutation } from '../lib/api';
import { publishLiveMessage, setLiveConnected } from '../lib/live';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

const it_ = (id: string, kind: string, title: string, status = 'open', over: Partial<Item> = {}): Item => ({ id, kind, title, status, blockedBy: 0, unblocks: 0, ...over });
const ctx: Context = {
  item: it_('iss/1', 'Issue', 'the work', 'open', { blockedBy: 1, unblocks: 1, repository: 'acme/web', priority: 'P1', assignee: 'mkh' }),
  blockers: [it_('iss/0', 'Issue', 'blocker', 'open', { unblocks: 1 })],
  related: [
    { rel: 'blocks', dir: 'in', item: it_('iss/0', 'Issue', 'blocker') },
    { rel: 'blocks', dir: 'out', item: it_('iss/2', 'Issue', 'freed next') },
    { rel: 'depends-on', dir: 'out', item: it_('adr/1', 'ADR', 'a decision', 'resolved') },
    { rel: 'assigned-to', dir: 'out', item: it_('person/mkh', 'Person', 'mkh', 'active') },
  ],
  links: [{ url: 'https://wiki.example/runbook', title: 'Runbook', source: 'outline' }],
  steps: [],
  gather: [],
  stackTrace: [],
};
const people = async () => [it_('person/mkh', 'Person', 'mkh', 'active'), it_('person/ana', 'Person', 'Ana', 'active')];
const noHistory = async (): Promise<ChangeEvent[]> => [];
const panel = (over: Partial<React.ComponentProps<typeof ContextPanel>> = {}) => (
  <ContextPanel id="iss/1" load={async () => ctx} people={people} history={noHistory} search={async () => []} similar={async () => []} {...over} />
);
const section = (name: string) => screen.getByRole('region', { name });

test('history recovers a healthy event read after 503 without losing the packet drafts', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    const old: ChangeEvent = { id: 1, kind: 'set-status', ts: '2026-09-27T00:00:00Z', summary: 'earlier change' };
    const next: ChangeEvent = { ...old, id: 2, summary: 'new history change' };
    const history = vi.fn().mockResolvedValueOnce([old])
      .mockRejectedValueOnce(new Error('history request failed: 503')).mockResolvedValueOnce([next, old]);
    const load = vi.fn(async () => ctx);
    const search = vi.fn(async () => []);
    const similar = vi.fn(async () => []);
    const view = (reload: number) => panel({ load, history, search, similar, reload });
    const { rerender } = render(view(0));
    await act(async () => {});
    expect(section('History')).toHaveTextContent('earlier change');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'P0' } });
    fireEvent.change(screen.getByLabelText('Link to'), { target: { value: 'draft target' } });

    act(() => publishLiveMessage({ schemaVersion: 1, cursor: 2, id: 2, ts: next.ts, kind: 'set-status', summary: 'selected item changed', nodes: ['iss/1'] }));
    rerender(view(1));
    await act(async () => {});
    expect(history).toHaveBeenCalledTimes(2);
    expect(section('History')).toHaveTextContent('earlier change');
    expect(within(section('History')).getByRole('alert')).toHaveTextContent('history request failed: 503');
    expect(section('History')).not.toHaveTextContent('No recorded changes.');
    expect(screen.getByLabelText('Status')).toHaveValue('done');
    expect(screen.getByLabelText('Priority')).toHaveValue('P0');
    expect(screen.getByLabelText('Link to')).toHaveValue('draft target');

    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(history).toHaveBeenCalledTimes(3);
    expect(section('History')).toHaveTextContent('new history change');
    expect(within(section('History')).queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('done');
    expect(screen.getByLabelText('Priority')).toHaveValue('P0');
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(history).toHaveBeenCalledTimes(3);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('a terminal history failure stays secondary and its retry reads only history', async () => {
  vi.useFakeTimers();
  setLiveConnected(true);
  try {
    const load = vi.fn(async () => ctx);
    const history = vi.fn().mockRejectedValueOnce(new Error('history request failed: 403')).mockResolvedValueOnce([]);
    render(panel({ load, history }));
    await act(async () => {});
    expect(screen.getByRole('heading', { name: 'the work' })).toBeInTheDocument();
    expect(within(section('History')).getByRole('alert')).toHaveTextContent('history request failed: 403');
    expect(section('History')).not.toHaveTextContent('No recorded changes.');
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(history).toHaveBeenCalledTimes(1);
    fireEvent.click(within(section('History')).getByRole('button', { name: 'Retry history' }));
    await act(async () => {});
    expect(section('History')).toHaveTextContent('No recorded changes.');
    expect(within(section('History')).queryByRole('alert')).not.toBeInTheDocument();
    expect(history).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenCalledTimes(1);
  } finally {
    setLiveConnected(false);
    vi.useRealTimers();
  }
});

test('the packet leads with its kind, id and title, then the contract fields by exact name', async () => {
  render(panel());
  expect(screen.getByRole('status', { name: 'Loading packet' })).toBeInTheDocument();
  await screen.findByRole('heading', { level: 2, name: 'the work' });
  const fields = screen.getByLabelText('Item fields');
  expect(within(fields).getAllByRole('term').map((t) => t.textContent)).toEqual(['id', 'kind', 'title', 'status', 'blockedBy', 'unblocks', 'repository', 'priority', 'assigned-to']);
  expect(fields).toHaveTextContent('Blocked');
  expect(fields).toHaveTextContent('acme/web');
  expect(fields).toHaveTextContent('P1');
});

test('a Failure packet renders its visible stack frames', async () => {
  const failure: Context = {
    item: it_('fail/1', 'Failure', 'go test failed'),
    blockers: [],
    related: [],
    links: [],
    steps: [],
    gather: [],
    stackTrace: [
      { filename: 'internal/sentry/stack.go', function: 'runFailure', line: 42 },
      { filename: 'runtime/asm_arm64.s', function: 'goexit', line: 123 },
    ],
  };
  render(panel({ id: 'fail/1', load: async () => failure }));
  const frames = await screen.findByRole('region', { name: 'Stack trace' });
  expect(within(frames).getAllByRole('listitem')).toHaveLength(2);
  expect(frames).toHaveTextContent('runFailure');
  expect(frames).toHaveTextContent('internal/sentry/stack.go:42');
  expect(frames).toHaveTextContent('goexit');
  expect(frames).toHaveTextContent('runtime/asm_arm64.s:123');
});

test('blockedBy and unblocks are id chips that open the item', async () => {
  const onOpen = vi.fn();
  render(panel({ onOpen }));
  const fields = await screen.findByLabelText('Item fields');
  fireEvent.click(within(fields).getByRole('button', { name: 'iss/0' }));
  fireEvent.click(within(fields).getByRole('button', { name: 'iss/2' }));
  expect(onOpen.mock.calls.map((c) => c[0].id)).toEqual(['iss/0', 'iss/2']);
});

test('with no edges the chips read none, and an unblocks count without edges is printed', async () => {
  const bare: Context = { item: it_('x', 'Issue', 'bare', 'open', { unblocks: 3 }), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] };
  render(panel({ load: async () => bare }));
  const fields = await screen.findByLabelText('Item fields');
  expect(within(fields).getByText('[] none')).toBeInTheDocument();
  expect(within(fields).getByText('3')).toBeInTheDocument();
  expect(section('Gather first')).toHaveTextContent('No linked ADRs');
  expect(section('Related')).toHaveTextContent('No links yet.');
  expect(section('History')).toHaveTextContent('No recorded changes.');
});

test('next steps wait for each open blocker, read the knowledge, then say what finishing frees', () => {
  expect(nextSteps(ctx)).toEqual(['Wait for iss/0 (blocker) to finish; it blocks this item.', 'Read adr/1 before starting.']);
  const ready = { ...ctx, blockers: [], related: [] };
  expect(nextSteps(ready)).toEqual(['Grab it and do it; finishing it unblocks 1 item.']);
  expect(nextSteps({ ...ready, item: { ...ready.item, unblocks: 2 } })).toEqual(['Grab it and do it; finishing it unblocks 2 items.']);
  expect(nextSteps({ ...ready, item: { ...ready.item, unblocks: 0 } })).toEqual(['Grab it and do it.']);
  const many = { ...ready, blockers: ['a', 'b', 'c', 'd', 'e'].map((i) => it_(i, 'Issue', i)) };
  expect(nextSteps(many).slice(3)).toEqual(['Then the 2 other open blockers.']);
});

test('the sections: numbered steps, the gather checklist (in graph or to gather), and related rows that open', async () => {
  const onOpen = vi.fn();
  render(panel({ onOpen }));
  await screen.findByText('the work', { selector: 'h2' });
  expect(within(section('Next steps')).getAllByRole('listitem')).toHaveLength(2);
  const gather = section('Gather first');
  expect(gather).toHaveTextContent('1 of 2 in graph');
  expect(gather).toHaveTextContent('ADR adr/1: a decisionin graph');
  expect(within(gather).getByRole('link', { name: 'Runbook' })).toHaveAttribute('href', 'https://wiki.example/runbook');
  expect(gather).toHaveTextContent('to gather · outline');
  const related = section('Related');
  const row = within(related).getByRole('button', { name: /depends-on/ });
  expect(row).toHaveTextContent('Done · outgoing');
  expect(within(related).getByRole('button', { name: /blocks.*blocker/ })).toHaveTextContent('incoming');
  fireEvent.click(row);
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'adr/1' }));
  expect(screen.getByLabelText('MCP, API and CLI')).toHaveTextContent('GET /api/context/iss%2F1');
});

test('Copy packet JSON copies the six contract fields', async () => {
  const writeText = vi.fn(async (_t: string) => {});
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  render(panel());
  fireEvent.click(await screen.findByRole('button', { name: /Copy packet JSON/ }));
  expect(JSON.parse(writeText.mock.calls[0][0])).toEqual({ id: 'iss/1', kind: 'Issue', title: 'the work', status: 'open', blockedBy: ['iss/0'], unblocks: ['iss/2'] });
  expect(screen.getByRole('button', { name: /Copied/ })).toBeInTheDocument();
});

test('a ready item can be grabbed by the known user; a blocked one says why not', async () => {
  const claim = vi.fn(async () => ({}));
  const ready: Context = { item: it_('r', 'Issue', 'ready one'), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] };
  const { unmount } = render(panel({ load: async () => ready, claim }));
  expect(await screen.findByRole('button', { name: 'Grab this item' })).toBeDisabled();
  unmount();
  localStorage.setItem('rice.me', 'mkh');
  render(panel({ load: async () => ready, claim }));
  fireEvent.click(await screen.findByRole('button', { name: 'Grab this item' }));
  await waitFor(() => expect(claim).toHaveBeenCalledWith('r', 'mkh'));
});

test('a blocked or claimed item cannot be grabbed', async () => {
  const { unmount } = render(panel());
  expect(await screen.findByRole('button', { name: 'Not ready yet' })).toBeDisabled();
  unmount();
  render(panel({ load: async () => ({ ...ctx, item: { ...ctx.item, status: 'claimed', blockedBy: 0 } }) }));
  expect(await screen.findByRole('button', { name: 'Claimed' })).toBeDisabled();
});

test('an incident offers its lifecycle actions, and a refused one shows the reason', async () => {
  const act_ = vi.fn(async () => {
    throw new Error('incident ack failed: 400 already acknowledged');
  });
  const inc: Context = { item: it_('inc/1', 'Incident', 'api down'), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] };
  render(panel({ load: async () => inc, act: act_ }));
  await screen.findByText('api down', { selector: 'h2' });
  expect(screen.queryByLabelText('Status')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Acknowledge' }));
  await waitFor(() => expect(act_).toHaveBeenCalledWith('inc/1', 'ack'));
  expect(await screen.findByRole('alert')).toHaveTextContent('incident ack failed: 400 already acknowledged');
  expect(screen.getByRole('button', { name: 'Mark mitigated' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument();
});

test('a resolved incident can start its postmortem or reopen', async () => {
  const act_ = vi.fn(async () => ({}));
  render(panel({ load: async () => ({ item: it_('inc/1', 'Incident', 'api down', 'resolved'), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] }), act: act_ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reopen' }));
  await waitFor(() => expect(act_).toHaveBeenCalledWith('inc/1', 'declare'));
});

test('a done item reviewed here can be reopened through progress; a mirrored one too, written back', async () => {
  const progress = vi.fn(async () => ({}));
  const done: Context = { item: it_('iss/9', 'Issue', 'finished', 'done'), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] };
  render(panel({ load: async () => ({ ...done, source: 'github' }), progress }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reopen' }));
  await waitFor(() => expect(progress).toHaveBeenCalledWith('iss/9', { status: 'open' }));
  expect(screen.queryByRole('button', { name: 'Not ready yet' })).toBeNull();
});

test('Edit applies status and priority only on Apply, each as one mutation, then reloads', async () => {
  const write = vi.fn(async (_m: Mutation[]) => ({}));
  const load = vi.fn(async () => ctx);
  render(panel({ write, load }));
  await screen.findByText('the work', { selector: 'h2' });
  expect(screen.getByRole('button', { name: 'Apply status' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply status' }));
  await waitFor(() => expect(write).toHaveBeenCalledWith([{ op: 'set-status', id: 'iss/1', status: 'done' }]));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'P0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply priority' }));
  await waitFor(() => expect(write).toHaveBeenLastCalledWith([{ op: 'merge-payload', id: 'iss/1', payload: '{"priority":"P0"}' }]));
});

test('Assign reuses a known person and drops the current assignee in the same batch; a new name creates a Person', async () => {
  const write = vi.fn(async (_m: Mutation[]) => ({}));
  render(panel({ write }));
  await screen.findByText('the work', { selector: 'h2' });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled());
  fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'ana' } });
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  await waitFor(() =>
    expect(write).toHaveBeenCalledWith([
      { op: 'remove-edge', src: 'iss/1', dst: 'person/mkh', rel: 'assigned-to' },
      { op: 'add-edge', src: 'iss/1', dst: 'person/ana', rel: 'assigned-to' },
    ]),
  );
  fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'zoe' } });
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  await waitFor(() =>
    expect(write).toHaveBeenLastCalledWith([
      { op: 'remove-edge', src: 'iss/1', dst: 'person/mkh', rel: 'assigned-to' },
      { op: 'upsert-node', id: 'person/zoe', kind: 'Person', title: 'zoe', status: 'active' },
      { op: 'add-edge', src: 'iss/1', dst: 'person/zoe', rel: 'assigned-to' },
    ]),
  );
});

test('the link target is searched by title, and Add or Remove link writes the chosen relation', async () => {
  const write = vi.fn(async (_m: Mutation[]) => ({}));
  const search = vi.fn(async (q: string) => [it_('iss/1', 'Issue', 'self'), it_('iss/9', 'Issue', `found ${q}`)]);
  const { container } = render(panel({ write, search }));
  await screen.findByText('the work', { selector: 'h2' });
  expect(screen.getByRole('button', { name: 'Add link' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Link to'), { target: { value: 'w' } });
  expect(search).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Link to'), { target: { value: 'webhook' } });
  await waitFor(() => expect(container.querySelectorAll('#act-targets option')).toHaveLength(1));
  expect(container.querySelector('#act-targets option')).toHaveAttribute('value', 'iss/9');
  fireEvent.change(screen.getByLabelText('Relation'), { target: { value: 'implements' } });
  fireEvent.change(screen.getByLabelText('Link to'), { target: { value: 'iss/9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
  await waitFor(() => expect(write).toHaveBeenCalledWith([{ op: 'add-edge', src: 'iss/1', dst: 'iss/9', rel: 'implements' }]));
  fireEvent.click(screen.getByRole('button', { name: 'Remove link' }));
  await waitFor(() => expect(write).toHaveBeenLastCalledWith([{ op: 'remove-edge', src: 'iss/1', dst: 'iss/9', rel: 'implements' }]));
});

test('a failed search clears the targets; a refused write shows the server reason', async () => {
  const write = vi.fn(async () => {
    throw new Error('mutate failed: 400 cycle: iss/1 blocks iss/9 blocks iss/1');
  });
  const search = vi.fn(async () => {
    throw new Error('down');
  });
  const { container } = render(panel({ write, search }));
  await screen.findByText('the work', { selector: 'h2' });
  fireEvent.change(screen.getByLabelText('Link to'), { target: { value: 'iss/9' } });
  await waitFor(() => expect(search).toHaveBeenCalled());
  expect(container.querySelectorAll('#act-targets option')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('mutate failed: 400 cycle: iss/1 blocks iss/9 blocks iss/1');
});

test('a mirrored item leaves its own fields to the source, offering only links', async () => {
  render(panel({ load: async () => ({ ...ctx, source: 'github' }) }));
  await screen.findByText('the work', { selector: 'h2' });
  expect(screen.getByLabelText('Item fields')).toHaveTextContent('owned by github');
  expect(screen.getByText(/owned by github; edit them there/)).toBeInTheDocument();
  expect(screen.queryByLabelText('Status')).toBeNull();
  expect(screen.queryByLabelText('Assignee')).toBeNull();
  const rels = within(screen.getByLabelText('Relation')).getAllByRole('option').map((o) => o.textContent);
  expect(rels).not.toContain('assigned-to');
  expect(rels).not.toContain('mirrors');
});

test('a machine packet shows its health and agent version drift', async () => {
  const m: Context = { item: it_('agent:mkh-pc', 'Machine', 'mkh-pc', 'up'), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [], health: { up: 1, cpu: 0.62 }, agent: { running: '0.4.1', desired: '0.5.0', drift: true } };
  render(panel({ load: async () => m }));
  const fields = await screen.findByLabelText('Item fields');
  expect(fields).toHaveTextContent('upyes');
  expect(fields).toHaveTextContent('cpu62%');
  expect(fields).toHaveTextContent('agent0.4.1 (wants 0.5.0)');
  const down: Context = { ...m, health: { up: 0 }, agent: { running: '0.5.0', desired: '0.5.0', drift: false } };
  render(panel({ load: async () => down }));
  await waitFor(() => expect(screen.getAllByLabelText('Item fields')[1]).toHaveTextContent('upno'));
  expect(screen.getAllByLabelText('Item fields')[1]).toHaveTextContent('agent0.5.0');
});

test('history lists the node changes; a failed people list turns Assign off with the reason', async () => {
  const history = async (): Promise<ChangeEvent[]> => [{ id: 1, ts: '2026-09-22T10:11:12Z', kind: 'set-status', actor: '', nodes: ['iss/1'], summary: '' }];
  render(
    panel({
      history,
      people: async () => {
        throw new Error('people down');
      },
    }),
  );
  await waitFor(() => expect(within(screen.getByRole('list', { name: 'History' })).getByRole('listitem')).toHaveTextContent('2026-09-22 10:11 system set-status'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Assign is off: the people list did not load');
});

test('a Source page shows sync health, rate budgets, and mirrored items', async () => {
  const source: Context = {
    ...ctx,
    item: it_('github:acme/web', 'Source', 'github:acme/web', 'up'),
    related: [{ rel: 'mirrors', dir: 'in', item: it_('github:acme/web:issue/7', 'Issue', 'Palette focus ring') }],
  };
  const sourceReport = vi.fn(async () => ({
    sources: [{
      name: 'github:acme/web', lastRun: '2026-09-27T10:00:00Z', lastSuccess: '2026-09-27T09:30:00Z',
      lastError: 'upstream timeout', lastErrorAt: '2026-09-27T10:00:00Z', failing: true, stale: true,
      items: 4, hits: 12, notModified: 3, charged: 9, bytes: 1024, rateLimitRemaining: 850,
      rateLimitReset: '2026-09-27T11:00:00Z', dependencies: '',
    }],
    budget: { perRun: 20, perHour: 500, usedLastHour: 120 },
    identities: [{ identity: 'installation:42', limit: 5000, remaining: 4700, reset: '2026-09-27T11:00:00Z', backoffUntil: '', usedThisHour: 300, low: false }],
  }));
  render(panel({ id: source.item.id, load: async () => source, sourceReport }));
  const fields = await screen.findByLabelText('Item fields');
  await waitFor(() => expect(fields).toHaveTextContent('lastErrorupstream timeout'));
  expect(fields).toHaveTextContent('syncStatusfailing');
  expect(fields).toHaveTextContent('lastRun2026-09-27T10:00:00Z');
  expect(fields).toHaveTextContent('850 source requests remaining');
  expect(fields).toHaveTextContent('120/500 shared requests this hour');
  expect(fields).toHaveTextContent('20 per run');
  expect(fields).toHaveTextContent('installation:42 4700/5000 remaining');
  expect(section('mirrors (incoming)')).toHaveTextContent('Palette focus ring');
  expect(sourceReport).toHaveBeenCalledTimes(1);
});

test.each(['AgentSlot', 'AgentRunner'] as const)('%s page shows state, machine, current job, and lease', async (kind) => {
  const id = `agent:mac-mini/${kind === 'AgentSlot' ? 'slot-codex' : 'runner-codex'}`;
  const machine = it_('agent:mac-mini', 'Machine', 'mac-mini', 'up');
  const item = it_(id, kind, kind === 'AgentSlot' ? 'agent-slot-codex' : 'agent-runner-codex', 'busy');
  const agent: Context = {
    ...ctx,
    item,
    related: [
      { rel: 'runs-on', dir: 'out', item: machine },
      ...(kind === 'AgentSlot' ? [{ rel: 'runs-on', dir: 'in' as const, item: it_('job:agent-slot', 'Job', 'agent slot job') }] : []),
    ],
    lease: { id, claimer: 'person/claude', expiresAt: '2099-01-01T00:00:00Z' },
  };
  const fleet: FleetHealth = {
    machines: [{
      machine,
      runners: [item],
      capabilities: ['agent-execution'],
      health: {},
      healthy: true,
      queued: { [id]: 1 },
      runnerState: {
        [id]: {
          unit: 'agent-codex.service', tier: 'agent-execution', pool: 'fast', path: '/work/agent', labels: ['agent-execution'],
          job: { repo: 'rice-observe/rice-observe', runId: '42', name: 'agent-execution' }, lastSeen: '2026-09-28T11:00:00Z',
          disk: { name: 'fast', path: '/work/agent', freeBytes: 1000, sizeBytes: 2000 },
        },
      },
    }],
    queueDepth: 1,
    unhealthy: [],
    pipelines: { running: 0, passed: 0, failed: 0 },
  };
  render(panel({ id, load: async () => agent, fleet }));
  const fields = await screen.findByLabelText('Item fields');
  expect(fields).toHaveTextContent(/busy/i);
  expect(fields).toHaveTextContent('machine');
  expect(fields).toHaveTextContent('mac-mini');
  expect(fields).toHaveTextContent('currentJob');
  expect(fields).toHaveTextContent('rice-observe/rice-observe');
  expect(fields).toHaveTextContent('agent-execution');
  expect(fields).toHaveTextContent('lease');
  expect(fields).toHaveTextContent('person/claude');
  expect(fields).toHaveTextContent('2099-01-01T00:00:00Z');
});

test('a runner packet says why it is offline beside its status', async () => {
  const rn: Context = { ...ctx, item: it_('rn:h1', 'Runner', 'runner-h1', 'offline'), blockers: [], related: [] };
  render(panel({ id: 'rn:h1', load: async () => rn, why: 'machine down' }));
  const fields = await screen.findByLabelText('Item fields');
  expect(within(fields).getByText('machine down')).toHaveAttribute('title', 'Offline: machine down');
});

test("history shows a sync's field diffs on this node, old to new", async () => {
  const history = async (): Promise<ChangeEvent[]> => [
    { id: 2, ts: '2026-09-22T10:11:12Z', kind: 'sync', summary: 'sync', nodes: ['iss/1', 'iss/9'], changes: { 'iss/1': { status: { old: 'idle', new: 'offline' }, reason: { old: null, new: 'listener down' } }, 'iss/9': { title: { old: 'a', new: 'b' } } } },
  ];
  render(panel({ history }));
  const diff = await screen.findByRole('list', { name: 'Field changes' });
  expect(within(diff).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['status idle → offline', 'reason none → listener down']);
});

test('a failed packet is a readable error with a retry; a late answer never replaces the current packet', async () => {
  let n = 0;
  const load = vi.fn(async () => {
    if (n++ === 0) throw new Error('context request failed: 502');
    return ctx;
  });
  render(panel({ load }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this packetcontext request failed: 502');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('the work', { selector: 'h2' });

  const pending: Record<string, (c: Context) => void> = {};
  const slow = (id: string) => new Promise<Context>((r) => (pending[id] = r));
  const { rerender } = render(<ContextPanel id="iss/a" load={slow} people={people} history={noHistory} />);
  rerender(<ContextPanel id="iss/b" load={slow} people={people} history={noHistory} />);
  const packet = (id: string, title: string): Context => ({ ...ctx, item: { ...ctx.item, id, title } });
  await act(async () => pending['iss/b'](packet('iss/b', 'chosen second')));
  await act(async () => pending['iss/a'](packet('iss/a', 'chosen first')));
  expect(screen.getByText('chosen second', { selector: 'h2' })).toBeInTheDocument();
  expect(screen.queryByText('chosen first', { selector: 'h2' })).toBeNull();
});

test('the served packet leads: the Open in GitHub link, author and body, authored steps with done ones marked, and the gather list', async () => {
  const served: Context = {
    ...ctx,
    item: { ...ctx.item, url: 'https://github.com/acme/web/issues/7', source: 'github' },
    author: 'ana',
    body: 'Webhooks arrive twice.',
    steps: [
      { text: 'Reproduce with the replay tool', done: true },
      { text: 'Add an idempotency key', done: false },
    ],
    gather: [
      { id: 'adr:12', kind: 'ADR', title: 'Idempotent ingest', inGraph: true, rel: 'references' },
      { id: '', kind: 'Doc', title: 'Vendor retry policy', inGraph: false, rel: 'references' },
    ],
  };
  render(panel({ load: async () => served }));
  expect(await screen.findByRole('link', { name: /Open in GitHub/ })).toHaveAttribute('href', 'https://github.com/acme/web/issues/7');
  expect(screen.getByText(/by ana/)).toBeInTheDocument();
  expect(screen.getByText('Webhooks arrive twice.')).toBeInTheDocument();
  const steps = section('Next steps');
  expect(steps).toHaveTextContent('Reproduce with the replay tool (done)');
  expect(steps).toHaveTextContent('Add an idempotency key');
  const gather = section('Gather first');
  expect(gather).toHaveTextContent('1 of 3 in graph');
  expect(gather).toHaveTextContent('ADR adr:12: Idempotent ingestin graph');
  expect(gather).toHaveTextContent('Vendor retry policyto gather');
});

test('Grab this item claims for the caller the server names, without asking', async () => {
  const claim = vi.fn(async () => ({}));
  render(panel({ load: async () => ({ ...ctx, item: it_('r', 'Issue', 'ready one'), related: [], blockers: [] }), claim, me: 'person/mkh' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Grab this item' }));
  await waitFor(() => expect(claim).toHaveBeenCalledWith('r', 'person/mkh'));
});

test('Similar lists the nearest items by score and opens one; no backend and a failure say so', async () => {
  const onOpen = vi.fn();
  const { unmount } = render(panel({ onOpen, similar: async () => [{ item: it_('iss/9', 'Issue', 'a near twin'), score: 0.914 }] }));
  const sim = await screen.findByRole('region', { name: 'Similar' });
  await waitFor(() => expect(sim).toHaveTextContent('91%'));
  fireEvent.click(within(sim).getByRole('button', { name: /a near twin/ }));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'iss/9' }));
  unmount();
  const r = render(panel({ similar: async () => Promise.reject(new SimilarityNotConfigured()) }));
  await waitFor(() => expect(section('Similar')).toHaveTextContent('Similarity is off: this deployment has no embedding backend.'));
  r.unmount();
  render(panel({ similar: async () => Promise.reject(new Error('similar request failed: 500')) }));
  await waitFor(() => expect(section('Similar')).toHaveTextContent('Similar items did not load (similar request failed: 500).'));
});

test('Similar with nothing near says so', async () => {
  render(panel());
  await waitFor(() => expect(section('Similar')).toHaveTextContent('Nothing similar yet.'));
});

test('byRelation groups edges by relation and direction in first-seen order', () => {
  expect(byRelation(ctx.related).map(([k, rs]) => [k, rs.length])).toEqual([
    ['blocks (incoming)', 1],
    ['blocks', 1],
    ['depends-on', 1],
    ['assigned-to', 1],
  ]);
});

// The node pages: one panel, per-kind sections and actions.
const nodeCtx = (kind: string, id: string): Context => ({
  item: it_(id, kind, `the ${kind}`, 'active', { assignee: 'mkh', priority: 'P1' }),
  blockers: [],
  related: [
    { rel: 'part-of', dir: 'in', item: it_('repo/web', 'Repository', 'web') },
    { rel: 'part-of', dir: 'in', item: it_('repo/api', 'Repository', 'api') },
    { rel: 'assigned-to', dir: 'in', item: it_('iss/4', 'Issue', 'fix it') },
  ],
  links: [],
  steps: [],
  gather: [],
  stackTrace: [],
});

test.each([
  ['Spec', 'spec/1', ['Open in graph']],
  ['Project', 'proj/1', ['Open in graph', 'Scope to this']],
  ['Workspace', 'ws/1', ['Open in graph', 'Scope to this']],
  ['Job', 'job/1', ['Open in graph']],
  ['Deployment', 'dep/1', ['Open in graph']],
  ['Person', 'person/ana', ['Open in graph', 'See activity']],
  ['Team', 'team/core', ['Open in graph']],
])('a %s page shows its fields, its edges by relation, and its actions', async (kind, id, actions) => {
  const onGo = vi.fn();
  const onOpen = vi.fn();
  render(panel({ id, load: async () => nodeCtx(kind, id), onGo, onOpen }));
  const fields = await screen.findByLabelText('Item fields');
  expect(within(fields).getAllByRole('term').map((t) => t.textContent)).toEqual(['id', 'kind', 'title', 'status']);
  expect(screen.queryByRole('region', { name: 'Next steps' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Grab this item/ })).toBeNull();
  expect(within(section('part-of (incoming)')).getAllByRole('button')).toHaveLength(2);
  fireEvent.click(within(section('assigned-to (incoming)')).getByRole('button', { name: /fix it/ }));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'iss/4' }));
  for (const a of actions) fireEvent.click(screen.getByRole('button', { name: a }));
  expect(onGo.mock.calls).toEqual(
    actions.map((a) => (a === 'Open in graph' ? ['graph'] : a === 'Scope to this' ? ['scope', { id }] : ['activity', { actor: id }])),
  );
});

test('a node page with no edges says so', async () => {
  render(panel({ id: 'team/x', load: async () => ({ ...nodeCtx('Team', 'team/x'), related: [] }) }));
  await waitFor(() => expect(section('Linked')).toHaveTextContent('No links yet.'));
});

test("an ADR's Decision log walks its supersedes chain, newest first, marking this one", async () => {
  const adr = (id: string, rel: Context['related']): Context => ({ item: it_(id, 'ADR', `decision ${id}`, 'resolved'), blockers: [], related: rel, links: [], steps: [], gather: [], stackTrace: [] });
  const chain: Record<string, Context> = {
    'adr/2': adr('adr/2', [{ rel: 'supersedes', dir: 'out', item: it_('adr/1', 'ADR', 'decision adr/1', 'resolved') }]),
    'adr/1': adr('adr/1', [
      { rel: 'supersedes', dir: 'in', item: it_('adr/2', 'ADR', 'decision adr/2', 'resolved') },
      { rel: 'supersedes', dir: 'out', item: it_('adr/0', 'ADR', 'decision adr/0', 'resolved') },
    ]),
    'adr/0': adr('adr/0', [{ rel: 'supersedes', dir: 'in', item: it_('adr/1', 'ADR', 'decision adr/1', 'resolved') }]),
  };
  const onOpen = vi.fn();
  render(panel({ id: 'adr/1', load: async (id) => chain[id], onOpen }));
  const log = await screen.findByRole('region', { name: 'Decision log' });
  await waitFor(() => expect(within(log).getAllByRole('listitem')).toHaveLength(3));
  expect(within(log).getAllByRole('listitem').map((l) => l.textContent)).toEqual([
    expect.stringContaining('decision adr/2'),
    expect.stringMatching(/this decision.*decision adr\/1/),
    expect.stringContaining('decision adr/0'),
  ]);
  fireEvent.click(within(log).getByRole('button', { name: /decision adr\/0/ }));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'adr/0' }));
});

test('only an ADR has a Decision log', async () => {
  render(panel());
  await screen.findByRole('heading', { level: 2, name: 'the work' });
  expect(screen.queryByRole('region', { name: 'Decision log' })).toBeNull();
});

test('a live change reloads the open packet in place', async () => {
  let status = 'open';
  const load = vi.fn(async () => ({ ...ctx, item: { ...ctx.item, blockedBy: 0, status } }));
  const { rerender } = render(panel({ load, reload: 0 }));
  await screen.findByRole('heading', { level: 2, name: 'the work' });
  status = 'claimed';
  rerender(panel({ load, reload: 1 }));
  await waitFor(() => expect(screen.getByLabelText('Item fields')).toHaveTextContent('Claimed'));
  expect(load).toHaveBeenCalledTimes(2);
});

test('a live change refreshes history, people and similar items inside the open packet', async () => {
  let historyCalls = 0;
  const history = vi.fn(async (): Promise<ChangeEvent[]> => {
    historyCalls++;
    return historyCalls === 1 ? [] : [{ id: 2, ts: '2026-09-23T10:11:12Z', kind: 'set-status', actor: 'ana', nodes: ['iss/1'], summary: '' }];
  });
  let peopleCalls = 0;
  const people = vi.fn(async () => [
    it_('person/mkh', 'Person', 'mkh', 'active'),
    it_('person/ana', 'Person', 'Ana', 'active'),
    ...(++peopleCalls > 1 ? [it_('person/zoe', 'Person', 'Zoe', 'active')] : []),
  ]);
  let similarCalls = 0;
  const similar = vi.fn(async () => [{ item: it_('iss/9', 'Issue', ++similarCalls === 1 ? 'old match' : 'new match'), score: 0.9 }]);
  const write = vi.fn(async (_m: Mutation[]) => ({}));
  const view = (reload: number) => panel({ reload, history, people, similar, write });
  const { rerender } = render(view(0));
  await screen.findByText('old match');
  expect(within(section('History')).getByText('No recorded changes.')).toBeInTheDocument();

  rerender(view(1));
  await screen.findByText('new match');
  await waitFor(() => expect(within(screen.getByRole('list', { name: 'History' })).getByRole('listitem')).toHaveTextContent('ana set-status'));
  expect(history).toHaveBeenCalledTimes(2);
  expect(people).toHaveBeenCalledTimes(2);
  expect(similar).toHaveBeenCalledTimes(2);

  fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'zoe' } });
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  await waitFor(() =>
    expect(write).toHaveBeenCalledWith([
      { op: 'remove-edge', src: 'iss/1', dst: 'person/mkh', rel: 'assigned-to' },
      { op: 'add-edge', src: 'iss/1', dst: 'person/zoe', rel: 'assigned-to' },
    ]),
  );
});
