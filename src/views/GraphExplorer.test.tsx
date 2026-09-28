import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { FANOUT, GraphExplorer, toFlow } from './GraphExplorer';
import type { Graph, Item } from '../lib/api';

const node = (id: string, extra: Partial<Item> = {}): Item => ({ id, kind: 'Issue', title: `title ${id}`, status: 'open', blockedBy: 0, unblocks: 0, ...extra });
const sample: Graph = {
  root: 'issue/1',
  depth: 2,
  nodes: [node('issue/1', { unblocks: 1 }), node('issue/2', { blockedBy: 1 }), node('adr/1', { kind: 'ADR' })],
  edges: [
    { src: 'issue/1', dst: 'issue/2', rel: 'blocks' },
    { src: 'adr/1', dst: 'issue/1', rel: 'decides' },
  ],
};

test('toFlow draws the centre, a custom node per item and a themed edge per relation', () => {
  const { nodes, edges } = toFlow(sample);
  expect(nodes.map((n) => n.id).sort()).toEqual(['adr/1', 'issue/1', 'issue/2']);
  expect(nodes.every((n) => n.type === 'gnode')).toBe(true);
  expect(nodes.find((n) => n.id === 'issue/1')!.data.center).toBe(true);
  const blocks = edges.find((e) => e.label === 'blocks')!;
  expect(blocks).toMatchObject({ source: 'issue/1', target: 'issue/2', type: 'straight' });
  expect(blocks.style).toMatchObject({ stroke: 'var(--danger)' });
  expect(edges.find((e) => e.label === 'decides')!.style).toMatchObject({ stroke: 'var(--cat-2)' });
});

test('a relation filter keeps only those edges and the nodes they still reach', () => {
  const { nodes, edges } = toFlow(sample, ['blocks']);
  expect(edges.map((e) => e.label)).toEqual(['blocks']);
  expect(nodes.map((n) => n.id).sort()).toEqual(['issue/1', 'issue/2']);
});

test('a fan-out past FANOUT leaves collapses into one cluster node until expanded', () => {
  const leaves = Array.from({ length: FANOUT + 3 }, (_, i) => node(`i/${i}`));
  const g: Graph = { root: 'repo', depth: 1, nodes: [node('repo', { kind: 'Repository' }), ...leaves], edges: leaves.map((l) => ({ src: l.id, dst: 'repo', rel: 'part-of' })) };
  const collapsed = toFlow(g);
  expect(collapsed.nodes).toHaveLength(2);
  const cluster = collapsed.nodes.find((n) => n.data.cluster)!;
  expect(cluster.data.cluster).toMatchObject({ count: FANOUT + 3, rel: 'part-of' });
  expect(collapsed.edges).toHaveLength(1);
  const open = toFlow(g, [], new Set([cluster.data.cluster!.key]));
  expect(open.nodes).toHaveLength(FANOUT + 4);
});

test('rings keep node boxes apart and hops read outward', () => {
  const hop1 = ['a', 'b', 'c'];
  const hop2 = Array.from({ length: 20 }, (_, i) => `x${i}`);
  const g: Graph = {
    root: 'r',
    depth: 2,
    nodes: [node('r'), ...hop1.map((h) => node(h)), ...hop2.map((h) => node(h))],
    edges: [...hop1.map((h) => ({ src: 'r', dst: h, rel: 'blocks' })), ...hop2.map((h, i) => ({ src: hop1[i % 3], dst: h, rel: 'references' }))],
  };
  const { nodes } = toFlow(g);
  const at = (id: string) => nodes.find((n) => n.id === id)!.position;
  const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) expect(dist(nodes[i].position, nodes[j].position)).toBeGreaterThanOrEqual(200);
  const inner = Math.max(...hop1.map((h) => dist(at(h), at('r'))));
  for (const h of hop2) expect(dist(at(h), at('r'))).toBeGreaterThan(inner);
});

test('loads the root at depth 2, re-explores on submit and on a depth change', async () => {
  const load = vi.fn(async (id: string) => ({ ...sample, root: id }));
  render(<GraphExplorer rootId="issue/1" load={load} search={async () => []} />);
  await waitFor(() => expect(screen.getByTestId('graph-canvas')).toBeInTheDocument());
  expect(load).toHaveBeenCalledWith('issue/1', 2);
  expect(screen.getByRole('heading', { level: 1, name: 'Graph' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '3 hops' }));
  await waitFor(() => expect(load).toHaveBeenCalledWith('issue/1', 3));
  fireEvent.change(screen.getByLabelText('Center node'), { target: { value: 'issue/9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  await waitFor(() => expect(load).toHaveBeenCalledWith('issue/9', 3));
});

test('the centre field searches titles and offers the hits', async () => {
  const search = vi.fn(async () => [node('iss:7', { title: 'the hit' })]);
  const { container } = render(<GraphExplorer load={async () => sample} search={search} />);
  fireEvent.change(screen.getByLabelText('Center node'), { target: { value: 'hit' } });
  await waitFor(() => expect(container.querySelector('#graph-roots option[value="iss:7"]')).toHaveTextContent('Issue: the hit'));
});

test('the relation filter lists the relations present, with counts', async () => {
  render(<GraphExplorer rootId="issue/1" load={async () => sample} search={async () => []} />);
  const rels = await screen.findByRole('group', { name: 'Relations' });
  expect(within(rels).getByRole('button', { name: 'blocks 1' })).toBeInTheDocument();
  fireEvent.click(within(rels).getByRole('button', { name: 'decides 1' }));
  expect(within(rels).getByRole('button', { name: 'decides 1' })).toHaveAttribute('aria-pressed', 'true');
});

test('the legend names every relation style and the node marks', async () => {
  render(<GraphExplorer rootId="issue/1" load={async () => sample} search={async () => []} />);
  await screen.findByTestId('graph-canvas');
  const legend = screen.getByRole('group', { name: 'Graph legend' });
  for (const w of ['blocks', 'depends-on', 'implements', 'decides', 'documents', 'other', 'centre', 'ready', 'blocked']) expect(legend).toHaveTextContent(w);
});

test('shows a readable error with a retry when the loader fails', async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error('No node with id "x".');
    return sample;
  });
  render(<GraphExplorer rootId="x" load={load} search={async () => []} />);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No node with id "x".'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByTestId('graph-canvas')).toBeInTheDocument());
});

// Before an id is typed the view draws the scope's most connected nodes (the overview), never one
// arbitrary root's neighbourhood: on a 38k-node live graph that root was often isolated and the view
// drew a single node (ticket 68, J4).
test('with no root it draws the scope overview, not a placeholder id', async () => {
  const load = vi.fn(async () => sample);
  const overviewGraph: Graph = {
    root: 'ws/1',
    depth: 0,
    nodes: Array.from({ length: 50 }, (_, i) => node(`item/${i}`)),
    edges: Array.from({ length: 56 }, (_, i) => ({ src: `item/${i % 50}`, dst: `item/${(i + 1) % 50}`, rel: 'part-of' })),
  };
  const overview = vi.fn(async () => overviewGraph);
  const { container } = render(<GraphExplorer load={load} overview={overview} scope="ws/1" search={async () => []} />);
  await waitFor(() => expect(screen.getByTestId('graph-canvas')).toBeInTheDocument());
  expect(load).not.toHaveBeenCalled();
  expect(overview).toHaveBeenCalledWith('ws/1');
  expect(screen.getByText(/50 most connected nodes and 56 edges/)).toBeInTheDocument();
  await waitFor(() => expect(container.querySelectorAll('.react-flow__node').length).toBeGreaterThan(1));
});

// The live overview (e747657) drew 369 edges of one relation, documents, and the filter was missing:
// it showed only for two or more relations. Whenever a graph is drawn it lists the relations in view.
test('the overview offers the relation filter, even over a single relation', async () => {
  const one: Graph = { ...sample, root: 'ws/1', depth: 0, edges: [sample.edges[0], { src: 'issue/2', dst: 'adr/1', rel: 'blocks' }] };
  render(<GraphExplorer overview={async () => one} scope="ws/1" search={async () => []} />);
  const rels = await screen.findByRole('group', { name: 'Relations' });
  expect(within(rels).getAllByRole('button')).toHaveLength(2);
  expect(within(rels).getByRole('button', { name: 'All relations' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(rels).getByRole('button', { name: 'blocks 2' })).toHaveAttribute('aria-pressed', 'false');
});

test('toFlow draws every node of an overview, whose root (the scope) is not one of them', () => {
  const { nodes, edges } = toFlow({ ...sample, root: '' });
  expect(nodes.map((n) => n.id).sort()).toEqual(['adr/1', 'issue/1', 'issue/2']);
  expect(edges).toHaveLength(2);
  expect(nodes.some((n) => n.data.center)).toBe(false);
});

test('Link items draws an edge from the centre to a searched item by the chosen relation, and shows a refusal', async () => {
  let refuse = true;
  const write = vi.fn(async () => {
    if (refuse) throw new Error('mutate failed: 400 edge would make a cycle');
    return { applied: 1 };
  });
  const load = vi.fn(async () => sample);
  const search = vi.fn(async () => [node('iss:9', { title: 'the target' })]);
  const { container } = render(<GraphExplorer rootId="issue/1" load={load} write={write} search={search} />);
  await screen.findByTestId('graph-canvas');
  fireEvent.click(screen.getByRole('button', { name: 'Link items' }));
  const form = screen.getByRole('form', { name: 'Link two items' });
  fireEvent.change(screen.getByLabelText('Draw edges as'), { target: { value: 'depends-on' } });
  fireEvent.change(within(form).getByLabelText('depends-on to'), { target: { value: 'target' } });
  await waitFor(() => expect(container.querySelector('#graph-link-targets option[value="iss:9"]')).not.toBeNull());
  fireEvent.change(within(form).getByLabelText('depends-on to'), { target: { value: 'iss:9' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Link' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('edge would make a cycle'));
  expect(write).toHaveBeenCalledWith([{ op: 'add-edge', src: 'issue/1', dst: 'iss:9', rel: 'depends-on' }]);
  refuse = false;
  fireEvent.change(within(form).getByLabelText('From'), { target: { value: 'issue/2' } });
  fireEvent.change(within(form).getByLabelText('depends-on to'), { target: { value: 'iss:9' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Link' }));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(write).toHaveBeenLastCalledWith([{ op: 'add-edge', src: 'issue/2', dst: 'iss:9', rel: 'depends-on' }]);
});

test('reload refetches the graph and preserves the relation filter', async () => {
  const load = vi.fn(async () => sample);
  const { rerender } = render(<GraphExplorer rootId="issue/1" load={load} search={async () => []} reload={0} />);
  const rels = await screen.findByRole('group', { name: 'Relations' });
  fireEvent.click(within(rels).getByRole('button', { name: 'decides 1' }));

  rerender(<GraphExplorer rootId="issue/1" load={load} search={async () => []} reload={1} />);

  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(within(screen.getByRole('group', { name: 'Relations' })).getByRole('button', { name: 'decides 1' })).toHaveAttribute('aria-pressed', 'true');
});

test('a live reload keeps the drawn graph on screen until the fresh graph arrives', async () => {
  let resolveReload: (g: Graph) => void = () => {};
  const load = vi.fn(async () => sample);
  const { rerender } = render(<GraphExplorer rootId="issue/1" load={load} search={async () => []} reload={0} />);
  await screen.findByTestId('graph-canvas');
  load.mockImplementationOnce(() => new Promise<Graph>((resolve) => (resolveReload = resolve)));

  rerender(<GraphExplorer rootId="issue/1" load={load} search={async () => []} reload={1} />);

  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(screen.getByTestId('graph-canvas')).toBeInTheDocument();
  expect(screen.getByText(/3 nodes and 2 edges/)).toBeInTheDocument();
  resolveReload(sample);
  await waitFor(() => expect(screen.getByTestId('graph-canvas')).toBeInTheDocument());
});

test('reload refreshes link targets while the typed query stays the same', async () => {
  let targetExists = false;
  const search = vi.fn(async () => (targetExists ? [node('issue/9', { title: 'new target' })] : []));
  const props = (reload: number) => ({ rootId: 'issue/1', load: async () => sample, search, reload });
  const { container, rerender } = render(<GraphExplorer {...props(0)} />);
  await screen.findByTestId('graph-canvas');
  fireEvent.click(screen.getByRole('button', { name: 'Link items' }));
  const form = screen.getByRole('form', { name: 'Link two items' });
  fireEvent.change(within(form).getByLabelText('blocks to'), { target: { value: 'target' } });
  await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
  expect(container.querySelector('#graph-link-targets option[value="issue/9"]')).toBeNull();

  targetExists = true;
  rerender(<GraphExplorer {...props(1)} />);

  await waitFor(() => expect(container.querySelector('#graph-link-targets option[value="issue/9"]')).not.toBeNull());
  expect(search).toHaveBeenCalledTimes(2);
});
