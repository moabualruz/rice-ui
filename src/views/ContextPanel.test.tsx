import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { ContextPanel } from './ContextPanel';
import type { Context, Mutation } from '../lib/api';

const ctx: Context = {
  item: { id: 'iss/1', kind: 'Issue', title: 'the work', status: 'open', blockedBy: 1, unblocks: 0 },
  blockers: [{ id: 'iss/0', kind: 'Issue', title: 'blocker', status: 'open', blockedBy: 0, unblocks: 1 }],
  related: [{ rel: 'depends-on', dir: 'out', item: { id: 'adr/1', kind: 'ADR', title: 'a decision', status: 'open', blockedBy: 0, unblocks: 0 } }],
  links: [],
  steps: [],
  gather: [],
};

test('incoming links show their direction and feed the gather list with external docs', async () => {
  const pr = { id: 'pr/88', kind: 'PullRequest', title: 'the poller', status: 'open', blockedBy: 0, unblocks: 0 };
  const plan = { id: 'plan/9', kind: 'Plan', title: 'ingest v2', status: 'open', blockedBy: 0, unblocks: 0 };
  const both: Context = {
    ...ctx,
    related: [...ctx.related, { rel: 'implements', dir: 'in', item: pr }, { rel: 'documents', dir: 'in', item: plan }],
    links: [{ url: 'https://wiki.example/runbook', title: 'Runbook', source: 'outline' }],
  };
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => both} />);
  await waitFor(() => expect(screen.getByText('Next steps')).toBeInTheDocument());
  expect(screen.getByText(/ingest v2/, { selector: '[data-gather] *' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Runbook' })).toHaveAttribute('href', 'https://wiki.example/runbook');
  const implRow = screen.getByText('implements', { selector: 'span' }).parentElement!;
  expect(implRow).toHaveTextContent('the poller');
  expect(implRow.querySelector('[aria-label="incoming"]')).not.toBeNull();
  const depRow = screen.getByText('depends-on', { selector: 'span' }).parentElement!;
  expect(depRow.querySelector('[aria-label="outgoing"]')).not.toBeNull();
});

test('renders item, blockers, and related', async () => {
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => ctx} />);
  await waitFor(() => expect(screen.getByText('Issue: the work', { exact: false })).toBeInTheDocument());
  expect(screen.getByText('Issue: blocker', { exact: false })).toBeInTheDocument();
  expect(screen.getByText('depends-on', { selector: 'span' })).toBeInTheDocument();
  expect(screen.getAllByText(/a decision/).length).toBeGreaterThan(0);
});

test('a late answer for a previously selected id never replaces the current packet', async () => {
  const pending: Record<string, (c: Context) => void> = {};
  const load = (id: string) => new Promise<Context>((r) => (pending[id] = r));
  const { rerender } = render(<ContextPanel id="iss/a" onBack={() => {}} load={load} />);
  rerender(<ContextPanel id="iss/b" onBack={() => {}} load={load} />);
  const packet = (id: string, title: string): Context => ({ ...ctx, item: { ...ctx.item, id, title } });
  await act(async () => pending['iss/b'](packet('iss/b', 'chosen second')));
  await act(async () => pending['iss/a'](packet('iss/a', 'chosen first')));
  expect(screen.getAllByText(/chosen second/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/chosen first/)).toBeNull();
});

test('back button fires onBack', async () => {
  const onBack = vi.fn();
  render(<ContextPanel id="iss/1" onBack={onBack} load={async () => ctx} />);
  fireEvent.click(screen.getByRole('button', { name: /back/ }));
  expect(onBack).toHaveBeenCalled();
});

test('shows the contract fields by exact name, next steps, gather checklist and the three calls', async () => {
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => ctx} />);
  await waitFor(() => expect(screen.getByText('Next steps')).toBeInTheDocument());
  for (const f of ['id', 'kind', 'title', 'status', 'blockedBy', 'unblocks']) {
    expect(screen.getByText(f, { selector: 'dt' })).toBeInTheDocument();
  }
  expect(screen.getByText(/Resolve 1 blocker first/)).toBeInTheDocument();
  expect(screen.getByText(/a decision/, { selector: '[data-gather] *' })).toBeInTheDocument();
  expect(screen.getByText('GET /api/context/iss%2F1')).toBeInTheDocument();
  expect(screen.getByText('rice-observe context iss/1')).toBeInTheDocument();
  expect(screen.getByText('context {"id":"iss/1"}')).toBeInTheDocument();
});

test('a ready item says so', async () => {
  const ready: Context = { ...ctx, item: { ...ctx.item, blockedBy: 0, unblocks: 3 }, blockers: [] };
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => ready} />);
  await waitFor(() => expect(screen.getByText(/Ready to start; finishing it unblocks 3/)).toBeInTheDocument());
});

test('resolved blockers are history, not next steps; an in-review one still blocks', async () => {
  const done = { id: 'iss/0', kind: 'Issue', title: 'old blocker', status: 'resolved', blockedBy: 0, unblocks: 1 };
  const history: Context = { ...ctx, item: { ...ctx.item, blockedBy: 0, unblocks: 1 }, blockers: [done] };
  const { unmount } = render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => history} />);
  await waitFor(() => expect(screen.getByText(/Ready to start; finishing it unblocks 1/)).toBeInTheDocument());
  unmount();

  const review = { ...done, id: 'iss/9', title: 'reviewing', status: 'in-review' };
  const mixed: Context = { ...history, blockers: [done, review] };
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => mixed} />);
  await waitFor(() => expect(screen.getByText(/Resolve 1 blocker first, starting with reviewing/)).toBeInTheDocument());
});

test("history lists this node's changes with who made them", async () => {
  const history = vi.fn(async (_id: string) => [
    { id: 7, ts: '2026-09-23T10:00:00Z', kind: 'set-status', summary: 'set-status iss/1 = in-review', actor: 'person/claude', nodes: ['iss/1'] },
  ]);
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => ctx} history={history} />);
  const list = await screen.findByRole('list', { name: 'History' });
  expect(history).toHaveBeenCalledWith('iss/1');
  expect(list).toHaveTextContent('set-status iss/1 = in-review');
  expect(list).toHaveTextContent('person/claude');
});

test('copy packet JSON copies exactly the six contract fields', async () => {
  const writeText = vi.fn(async (_text: string) => {});
  Object.assign(navigator, { clipboard: { writeText } });
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => ctx} />);
  await waitFor(() => expect(screen.getByText('Next steps')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Copy packet JSON' }));
  expect(JSON.parse(writeText.mock.calls[0][0])).toEqual(ctx.item);
});

describe('actions', () => {
  // Each action is one mutate batch; on success the packet reloads.
  const person = (id: string, title: string, kind = 'Person') => ({ id, kind, title, status: 'active', blockedBy: 0, unblocks: 0 });
  const known = [person('person/mkh', 'mkh'), person('person/claude', 'claude (agent)'), person('team/core', 'core', 'Team')];

  async function setup(write = vi.fn(async (_m: Mutation[]) => ({ applied: 1 })), people = async () => known) {
    const load = vi.fn(async () => ctx);
    render(<ContextPanel id="iss/1" onBack={() => {}} load={load} write={write} people={people} />);
    await waitFor(() => expect(screen.getByText('Next steps')).toBeInTheDocument());
    return { write, load };
  }

  test('choosing a status writes nothing until Apply; Apply writes set-status and reloads', async () => {
    const { write, load } = await setup();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'in-review' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } }); // e.g. arrow-key stepping
    expect(write).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Apply status' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith([{ op: 'set-status', id: 'iss/1', status: 'done' }]);
  });

  test('assigning an existing Person or Team only links it: no upsert, so its node is never overwritten', async () => {
    const { write } = await setup();
    expect(screen.getByLabelText('Assignee')).toHaveAttribute('list');
    for (const [typed, id] of [['mkh', 'person/mkh'], ['Claude (agent)', 'person/claude'], ['core', 'team/core']]) {
      write.mockClear();
      fireEvent.change(await screen.findByLabelText('Assignee'), { target: { value: typed } }); // the packet reloads after each write
      fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
      await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
      expect(write).toHaveBeenCalledWith([{ op: 'add-edge', src: 'iss/1', dst: id, rel: 'assigned-to' }]);
    }
  });

  test('Assign waits for the people list, so an unknown lookup never overwrites a Person', async () => {
    await setup(undefined, () => new Promise(() => {}));
    fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'mkh' } });
    expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled();
  });

  test('a failed people list says why Assign is off instead of leaving it silently disabled', async () => {
    await setup(undefined, async () => {
      throw new Error('people down');
    });
    expect(await screen.findByText(/people down/)).toHaveAttribute('role', 'alert');
    fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'mkh' } });
    expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled();
  });

  test('a new name creates the Person once and adds an assigned-to edge in one batch', async () => {
    const { write } = await setup();
    fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'ana' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    expect(write).toHaveBeenCalledWith([
      { op: 'upsert-node', id: 'person/ana', kind: 'Person', title: 'ana', status: 'active' },
      { op: 'add-edge', src: 'iss/1', dst: 'person/ana', rel: 'assigned-to' },
    ]);
  });

  test('set priority merges only the priority key (other payload keys survive)', async () => {
    const { write } = await setup();
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'P0' } });
    expect(write).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Apply priority' }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    expect(write).toHaveBeenCalledWith([{ op: 'merge-payload', id: 'iss/1', payload: '{"priority":"P0"}' }]);
  });

  test('reassigning removes the previous assignee edge in the same batch', async () => {
    const withBob: Context = {
      ...ctx,
      related: [
        ...ctx.related,
        { rel: 'assigned-to', dir: 'out', item: { id: 'person/bob', kind: 'Person', title: 'bob', status: 'active', blockedBy: 0, unblocks: 0 } },
        // An incoming assigned-to is some other node assigned to this one: never this item's assignee.
        { rel: 'assigned-to', dir: 'in', item: { id: 'iss/7', kind: 'Issue', title: 'x', status: 'open', blockedBy: 0, unblocks: 0 } },
      ],
    };
    const write = vi.fn(async (_m: Mutation[]) => ({ applied: 1 }));
    render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => withBob} write={write} people={async () => []} />);
    await waitFor(() => expect(screen.getByText('Next steps')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Assignee'), { target: { value: 'ana' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    expect(write).toHaveBeenCalledWith([
      { op: 'remove-edge', src: 'iss/1', dst: 'person/bob', rel: 'assigned-to' },
      { op: 'upsert-node', id: 'person/ana', kind: 'Person', title: 'ana', status: 'active' },
      { op: 'add-edge', src: 'iss/1', dst: 'person/ana', rel: 'assigned-to' },
    ]);
  });

  test('a mirrored item offers no second editor for the fields its source owns', async () => {
    const mirrored: Context = { ...ctx, source: 'github:o/r' };
    render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => mirrored} />);
    await waitFor(() => expect(screen.getByText(/owned by github:o\/r/)).toBeInTheDocument());
    for (const f of ['Status', 'Priority', 'Assignee']) expect(screen.queryByLabelText(f)).toBeNull();
    const rels = [...(screen.getByLabelText('Relation') as HTMLSelectElement).options].map((o) => o.value);
    expect(rels).toContain('blocks');
    expect(rels).not.toContain('assigned-to');
    expect(rels).not.toContain('mirrors');
  });

  test('add and remove a link use the chosen relation and target', async () => {
    const { write } = await setup();
    fireEvent.change(screen.getByLabelText('Relation'), { target: { value: 'blocks' } });
    fireEvent.change(screen.getByLabelText('Target id'), { target: { value: 'iss/9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith([{ op: 'add-edge', src: 'iss/1', dst: 'iss/9', rel: 'blocks' }]));
    fireEvent.click(screen.getByRole('button', { name: 'Remove link' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith([{ op: 'remove-edge', src: 'iss/1', dst: 'iss/9', rel: 'blocks' }]));
  });

  test('a failed write shows the error inline and keeps the packet', async () => {
    await setup(
      vi.fn(async () => {
        throw new Error('mutate failed: 403');
      }),
    );
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply status' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('mutate failed: 403'));
    expect(screen.getByText('Next steps')).toBeInTheDocument();
  });
});
