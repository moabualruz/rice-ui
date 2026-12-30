import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { ExplainTree } from './ExplainTree';
import { GraphCanvas } from './GraphCanvas';
import { GraphOutline } from './GraphOutline';
import { ImpactPreview } from './ImpactPreview';
import { ADVICE, BLOCKERS, CATEGORIES, EDGES, EXPLAIN, NODES } from './samples';

// ---- GraphOutline ----

test('the outline lists every node once nested under what it connects to, says how it is reached and marks a repeat', () => {
  render(<GraphOutline label="Release graph, text form" nodes={NODES} edges={EDGES} />);
  const region = screen.getByRole('region', { name: 'Release graph, text form' });
  expect(region).toHaveTextContent('5 nodes, 5 connections');
  const items = within(region).getAllByRole('listitem');
  expect(items[0]).toHaveTextContent('Plan the release');
  expect(within(region).getAllByText('already listed above')).toHaveLength(2);
  expect(within(region).getAllByText('blocks').length).toBeGreaterThanOrEqual(4);
  expect(within(region).getByText('blocked')).toBeInTheDocument();
});

test('an outline says when edges name a node that is not there, and when it is empty; labels are replaceable', () => {
  const { rerender } = render(<GraphOutline label="G" nodes={NODES.slice(0, 2)} edges={[...EDGES, { from: 'ghost', to: 'plan' }]} />);
  expect(screen.getByText(/connections name a node that is not in this graph/)).toBeInTheDocument();
  rerender(<GraphOutline label="G" nodes={[]} edges={[]} labels={{ noNodes: 'Aucun noeud' }} />);
  expect(screen.getByRole('status')).toHaveTextContent('Aucun noeud');
});

test('node labels are buttons when onSelect is given, and the selected node is marked', async () => {
  const onSelect = vi.fn();
  render(<GraphOutline label="G" nodes={NODES} edges={EDGES} onSelect={onSelect} selectedId="build" />);
  await userEvent.click(screen.getAllByRole('button', { name: 'Build the packages' })[0] as HTMLElement);
  expect(onSelect).toHaveBeenCalledWith('build');
  expect(document.querySelector('[aria-current="location"]')).toHaveTextContent('Build the packages');
});

test('hostile text in a label is shown as text with visible markers', () => {
  const { container } = render(<GraphOutline label="G" nodes={[{ id: 'x', label: '<img src=x onerror=alert(1)>\u202egnp' }]} edges={[]} />);
  expect(container.querySelector('img')).toBeNull();
  expect(container.textContent).toContain('<U+202E>');
});

test('the outline has no axe violations', async () => {
  render(<GraphOutline label="G" nodes={NODES} edges={EDGES} onSelect={() => {}} />);
  expect(await a11yViolations()).toEqual([]);
});

// ---- ExplainTree ----

test('every node shows its status, source, revision and permission epoch; unknown facts say unknown, never blank', () => {
  render(<ExplainTree label="Why listen.address is 127.0.0.1:8080" nodes={EXPLAIN} />);
  const rows = screen.getAllByRole('row');
  expect(rows[0]).toHaveAccessibleName('listen.address is 127.0.0.1:8080, won, Source: environment RICE_LISTEN, Revision 41, Permission epoch 7, 3 causes');
  const mystery = rows.find((r) => r.textContent?.includes('a layer nobody named')) as HTMLElement;
  expect(mystery).toHaveAccessibleName('a layer nobody named, unknown, Source: unknown, Revision: unknown, Permission epoch: unknown, 1 cause');
  const deep = rows.find((r) => r.textContent?.includes('a cause below it')) as HTMLElement;
  expect(deep).toHaveTextContent('Source: unknown');
  expect(screen.getByText('Read under an older permission epoch than the winner.')).toBeInTheDocument();
});

test('the tree is the platform tree: arrows move, Left collapses, Right expands, and the roots-only start hides the causes', async () => {
  const user = userEvent.setup();
  render(<ExplainTree label="Why" nodes={EXPLAIN} defaultExpanded="roots" />);
  expect(screen.getAllByRole('row')).toHaveLength(1);
  const root = screen.getAllByRole('row')[0] as HTMLElement;
  root.focus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getAllByRole('row')).toHaveLength(4);
  await user.keyboard('{ArrowDown}');
  expect(document.activeElement).toHaveAccessibleName(/^repository config, overridden/);
  await user.keyboard('{ArrowUp}{ArrowLeft}');
  expect(screen.getAllByRole('row')).toHaveLength(1);
});

test('an empty tree says so, and the product replaces the words', () => {
  render(<ExplainTree label="Why" nodes={[]} labels={{ empty: 'Rien a expliquer' }} />);
  expect(screen.getByRole('status')).toHaveTextContent('Rien a expliquer');
});

test('the tree has no axe violations', async () => {
  render(<ExplainTree label="Why" nodes={EXPLAIN} />);
  expect(await a11yViolations()).toEqual([]);
});

// ---- ImpactPreview ----

test('counts per category: an unknown count is Unknown and never zero, an observed zero is 0, and the summary says what was not counted', () => {
  render(<ImpactPreview categories={CATEGORIES} onConfirm={() => {}} />);
  const counts = screen.getAllByRole('term').map((t) => [t.textContent, t.nextElementSibling?.textContent]);
  expect(counts).toEqual([
    ['Documents', '128'],
    ['Links', '0'],
    ['Saved views', 'Unknown'],
    ['Open sessions', '3'],
  ]);
  expect(screen.getByText('131 things counted; 1 category was not counted.')).toBeInTheDocument();
});

test('a blocker disables the whole gate and says why next to the button; advice shows no percent for an unknown denominator', () => {
  render(<ImpactPreview categories={CATEGORIES} blockedBy={BLOCKERS} advice={ADVICE} onConfirm={() => {}} confirmLabel="Delete the source" />);
  expect(screen.getByText('Release 0.3.0 is running', { exact: false })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Delete the source' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Delete the source' })).toHaveAccessibleDescription('Resolve the blockers to continue.');
  expect(screen.getByRole('checkbox', { name: 'I understand what this changes' })).toBeDisabled();
  expect(screen.getByText('12 of 128 (9%)')).toBeInTheDocument();
  expect(screen.getByText('4 relevant, total unknown')).toBeInTheDocument();
  expect(screen.getByText('Relevance unknown')).toBeInTheDocument();
});

test('an acknowledgement and a typed phrase belong to the impact they were given for', async () => {
  const user = userEvent.setup();
  const onConfirm = vi.fn();
  const one = [{ id: 'documents', label: 'Documents', count: 1 }];
  const gate = (title: string, categories: typeof one) => <ImpactPreview title={title} categories={categories} onConfirm={onConfirm} phrase="DELETE" />;
  const { rerender } = render(gate('Delete A', one));
  const give = async () => {
    await user.click(screen.getByRole('checkbox', { name: 'I understand what this changes' }));
    await user.type(screen.getByRole('textbox', { name: 'Type DELETE to confirm' }), 'DELETE');
  };
  await give();
  // The same impact in a new array is still the one that was read.
  rerender(gate('Delete A', [...one]));
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  for (const [title, count] of [
    ['Delete B', 1],
    ['Delete B', 100],
  ] as const) {
    rerender(gate(title, [{ id: 'documents', label: 'Documents', count }]));
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'I understand what this changes' })).not.toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Type DELETE to confirm' })).toHaveValue('');
    await give();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  }
  expect(onConfirm).not.toHaveBeenCalled();
});

test('the confirm gate needs the acknowledgement and, when asked, the exact phrase; confirming only calls onConfirm', async () => {
  const user = userEvent.setup();
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<ImpactPreview categories={CATEGORIES} onConfirm={onConfirm} onCancel={onCancel} phrase="DELETE" danger />);
  const confirm = screen.getByRole('button', { name: 'Confirm' });
  expect(confirm).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: 'I understand what this changes' }));
  expect(confirm).toBeDisabled();
  await user.type(screen.getByRole('textbox', { name: 'Type DELETE to confirm' }), 'delete');
  expect(confirm).toBeDisabled();
  await user.clear(screen.getByRole('textbox'));
  await user.type(screen.getByRole('textbox'), 'DELETE');
  expect(confirm).toBeEnabled();
  await user.click(confirm);
  expect(onConfirm).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test('the impact preview has no axe violations', async () => {
  render(<ImpactPreview categories={CATEGORIES} blockedBy={BLOCKERS} advice={ADVICE} onConfirm={() => {}} onCancel={() => {}} phrase="DELETE" />);
  expect(await a11yViolations()).toEqual([]);
});

// ---- GraphCanvas ----

beforeAll(() => {
  // React Flow measures with ResizeObserver and a DOM matrix; jsdom has neither (its documented testing setup).
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', RO);
  class Matrix {
    m22 = 1;
  }
  vi.stubGlobal('DOMMatrixReadOnly', Matrix);
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 600 });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 900 });
});

const nodeEl = (name: RegExp) => screen.getByRole('group', { name });

test('every node is a named group with one roving tab stop', async () => {
  render(<GraphCanvas label="Release graph" nodes={NODES} edges={EDGES} />);
  expect(screen.getByRole('group', { name: 'Release graph' })).toBeInTheDocument();
  expect(nodeEl(/^Plan the release, task, done\. 2 outgoing, 0 incoming\.$/)).toHaveAttribute('tabindex', '0');
  expect(nodeEl(/^Build the packages, task, blocked\. 1 outgoing, 1 incoming\.$/)).toHaveAttribute('tabindex', '-1');
  expect(document.querySelectorAll('[data-rice-key][tabindex="0"]')).toHaveLength(1);
});

// jsdom has no layout, so React Flow draws no connections here; walking through connections is in e2e/graph.spec.ts (real Chromium).
test('up and down move among sibling nodes, Home and End jump, the roving tab stop follows, and the move is said in the status line', async () => {
  const user = userEvent.setup();
  render(<GraphCanvas label="Release graph" nodes={NODES} edges={EDGES} />);
  nodeEl(/^Build the packages/).focus();
  await user.keyboard('{ArrowDown}');
  expect(document.activeElement).toHaveAccessibleName(/^Run the tests, task, running/);
  expect(screen.getByRole('status')).toHaveTextContent(/^Run the tests, task, running/);
  expect(document.querySelectorAll('[data-rice-key][tabindex="0"]')).toHaveLength(1);
  await user.keyboard('{ArrowUp}');
  expect(document.activeElement).toHaveAccessibleName(/^Build the packages/);
  await user.keyboard('{End}');
  expect(document.activeElement).toHaveAccessibleName(/^Publish/);
  await user.keyboard('{Home}');
  expect(document.activeElement).toHaveAccessibleName(/^Plan the release/);
});

test('Enter selects a node and a click selects it too', async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(<GraphCanvas label="Release graph" nodes={NODES} edges={EDGES} onSelect={onSelect} />);
  nodeEl(/^Plan the release/).focus();
  await user.keyboard('{Enter}');
  expect(onSelect).toHaveBeenCalledWith('plan');
  await act(async () => {
    fireEvent.click(nodeEl(/^Run the tests/));
  });
  expect(onSelect).toHaveBeenLastCalledWith('test');
});

test('dangling edges, a bounded node count and an empty graph are said in words', () => {
  const { rerender } = render(<GraphCanvas label="G" nodes={NODES} edges={[...EDGES, { from: 'ghost', to: 'plan' }]} maxNodes={3} />);
  expect(screen.getByText(/Showing 3 of 5 nodes/)).toBeInTheDocument();
  expect(screen.getByText(/connection names a node that is not in this graph|connections name a node that is not in this graph/)).toBeInTheDocument();
  rerender(<GraphCanvas label="G" nodes={[]} edges={[]} />);
  expect(screen.getByRole('status')).toHaveTextContent('No nodes');
});

test('keys that walk to connections, Space, unrelated keys and a custom layout are handled', async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  const layout = vi.fn((model: { nodes: { id: string }[] }) => Object.fromEntries(model.nodes.map((n, i) => [n.id, { x: i * 300, y: 0 }])));
  render(<GraphCanvas label="Release graph" nodes={NODES} edges={EDGES} layout={layout} onSelect={onSelect} selectedId="plan" />);
  expect(layout).toHaveBeenCalled();
  nodeEl(/^Plan the release/).focus();
  await user.keyboard('a');
  expect(screen.getByRole('status')).toHaveTextContent('');
  await user.keyboard(' ');
  expect(onSelect).toHaveBeenCalledWith('plan');
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('status')).toHaveTextContent('Plan the release blocks Build the packages');
  await user.keyboard('{ArrowDown}{ArrowUp}{ArrowLeft}{ArrowRight}{Enter}');
  nodeEl(/^Publish/).focus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('status')).toHaveTextContent('Publish: none');
  await user.keyboard('{ArrowUp}');
  expect(screen.getByRole('status')).toHaveTextContent('none');
});

test('the zoom buttons and Reset view work and a node with no status or kind still draws', async () => {
  const user = userEvent.setup();
  render(<GraphCanvas label="G" nodes={[{ id: 'a', label: 'Bare' }]} edges={[]} />);
  await user.click(screen.getByRole('button', { name: 'Zoom in' }));
  await user.click(screen.getByRole('button', { name: 'Zoom out' }));
  await user.click(screen.getByRole('button', { name: 'Reset view' }));
  expect(nodeEl(/^Bare\./)).toBeInTheDocument();
});

test('the canvas has Reset view, Zoom in and Zoom out buttons and the key hint', () => {
  render(<GraphCanvas label="G" nodes={NODES} edges={EDGES} />);
  for (const name of ['Reset view', 'Zoom in', 'Zoom out']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'G' })).toHaveAccessibleDescription(/Arrow keys follow connections/);
});
