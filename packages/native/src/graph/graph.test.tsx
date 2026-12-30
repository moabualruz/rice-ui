import { act, render as baseRender, fireEvent, screen } from '@testing-library/react-native';

import { ExplainTree } from './ExplainTree.tsx';
import { GraphOutline } from './GraphOutline.tsx';
import { ImpactPreview } from './ImpactPreview.tsx';

// FlashList shows its rows after its own load timer (it renders them hidden until then), so every render waits for it.
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 30)));
async function render(ui: Parameters<typeof baseRender>[0]) {
  const result = await baseRender(ui);
  await settle();
  return result;
}

const NODES = [
  { id: 'plan', label: 'Plan the release', kind: 'task', status: 'success' as const, statusLabel: 'done' },
  { id: 'build', label: 'Build the packages', kind: 'task', status: 'danger' as const, statusLabel: 'blocked' },
  { id: 'ship', label: 'Publish', status: 'unknown' as const, statusLabel: 'unknown' },
];
const EDGES = [
  { from: 'plan', to: 'build', label: 'blocks' },
  { from: 'plan', to: 'ship', label: 'blocks' },
  { from: 'build', to: 'ship', label: 'blocks' },
];

describe('GraphOutline', () => {
  test('each row is one element: how it is reached, the node, its kind, its status word and its level; a repeat is marked', async () => {
    await render(<GraphOutline label="Release graph, text form" nodes={NODES} edges={EDGES} />);
    expect(screen.getByText('3 nodes, 3 connections')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plan the release, task, done, level 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('blocks, Build the packages, task, blocked, level 2')).toBeOnTheScreen();
    expect(screen.getByLabelText('blocks, Publish, unknown, level 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('blocks, Publish, unknown, already listed above, level 2')).toBeOnTheScreen();
  });

  test('a selectable outline reports the chosen node and marks the selected one', async () => {
    const onSelect = jest.fn();
    await render(<GraphOutline label="G" nodes={NODES} edges={EDGES} onSelect={onSelect} selectedId="plan" />);
    await fireEvent.press(screen.getByLabelText('blocks, Build the packages, task, blocked, level 2'));
    expect(onSelect).toHaveBeenCalledWith('build');
    expect(screen.getByLabelText('Plan the release, task, done, level 1').props.accessibilityState).toMatchObject({ selected: true });
  });

  test('dangling edges, an empty graph and hostile text are said in words with visible markers', async () => {
    await render(<GraphOutline label="G" nodes={[{ id: 'x', label: 'evil\u202egnp.exe', kind: 'nul\u0000' }]} edges={[{ from: 'ghost', to: 'x' }]} />);
    expect(screen.getByText(/connection names a node that is not in this graph/)).toBeOnTheScreen();
    expect(screen.getByLabelText('evil<U+202E>gnp.exe, nul<U+0000>, level 1')).toBeOnTheScreen();
  });

  test('an empty outline says so', async () => {
    await render(<GraphOutline label="G" nodes={[]} edges={[]} labels={{ noNodes: 'Aucun noeud' }} />);
    expect(screen.getByText('Aucun noeud')).toBeOnTheScreen();
  });
});

const TREE = [
  {
    id: 'win',
    label: 'listen.address is 127.0.0.1:8080',
    status: 'success' as const,
    statusLabel: 'won',
    source: 'environment',
    revision: '41',
    permissionEpoch: 7,
    children: [
      { id: 'repo', label: 'repository config', status: 'neutral' as const, statusLabel: 'overridden', source: 'repo config', revision: '9', permissionEpoch: 7 },
      { id: 'mystery', label: 'a layer nobody named', status: 'unknown' as const, statusLabel: 'unknown' },
    ],
  },
];

describe('ExplainTree', () => {
  test('a row is read with status, source, revision, epoch and its causes; unknown facts say unknown; expanded rows show their children', async () => {
    await render(<ExplainTree label="Why" nodes={TREE} />);
    expect(screen.getByRole('header', { name: 'Why' })).toBeOnTheScreen();
    expect(screen.getByLabelText('listen.address is 127.0.0.1:8080, won, Source: environment, Revision 41, Permission epoch 7, 2 causes, level 1')).toBeOnTheScreen();
    expect(
      screen.getByRole('treeitem', { name: 'listen.address is 127.0.0.1:8080, won, Source: environment, Revision 41, Permission epoch 7, 2 causes, level 1' }).props
        .accessibilityState,
    ).toMatchObject({ expanded: true });
    expect(screen.getByLabelText('a layer nobody named, unknown, Source: unknown, Revision: unknown, Permission epoch: unknown, level 2')).toBeOnTheScreen();
  });

  test('the chevron collapses and expands, says its state, and reports the change', async () => {
    const onExpandedChange = jest.fn();
    await render(<ExplainTree label="Why" nodes={TREE} onExpandedChange={onExpandedChange} />);
    const collapse = screen.getByRole('button', { name: 'Collapse listen.address is 127.0.0.1:8080' });
    expect(collapse.props.accessibilityState).toMatchObject({ expanded: true });
    await fireEvent.press(collapse);
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['repo', 'mystery']));
    expect(screen.queryByLabelText(/^repository config/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Expand listen.address is 127.0.0.1:8080' }));
    expect(screen.getByLabelText(/^repository config, overridden/)).toBeOnTheScreen();
  });

  test('roots only starts closed; an empty tree says so', async () => {
    const { unmount } = await render(<ExplainTree label="Why" nodes={TREE} defaultExpanded="roots" />);
    expect(screen.queryByLabelText(/^repository config/)).toBeNull();
    await unmount();
    await render(<ExplainTree label="Why" nodes={[]} labels={{ empty: 'Rien a expliquer' }} />);
    expect(screen.getByText('Rien a expliquer')).toBeOnTheScreen();
  });
});

describe('ImpactPreview', () => {
  const categories = [
    { id: 'docs', label: 'Documents', count: 128 },
    { id: 'links', label: 'Links', count: 0 },
    { id: 'views', label: 'Saved views' },
  ];

  test('counts: unknown is Unknown and never zero, an observed zero is 0; advice shows no percent for an unknown denominator', async () => {
    await render(
      <ImpactPreview
        categories={categories}
        advice={[
          { id: 'a', label: 'Cited', relevant: 12, total: 128 },
          { id: 'b', label: 'Filtered', relevant: 4 },
          { id: 'c', label: 'Touched' },
        ]}
        onConfirm={() => {}}
      />,
    );
    expect(screen.getByLabelText('Documents: 128')).toBeOnTheScreen();
    expect(screen.getByLabelText('Links: 0')).toBeOnTheScreen();
    expect(screen.getByLabelText('Saved views: Unknown')).toBeOnTheScreen();
    expect(screen.getByText('128 things counted; 1 category was not counted.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Cited: 12 of 128 (9%)')).toBeOnTheScreen();
    expect(screen.getByLabelText('Filtered: 4 relevant, total unknown')).toBeOnTheScreen();
    expect(screen.getByLabelText('Touched: Relevance unknown')).toBeOnTheScreen();
  });

  test('an acknowledgement and a typed phrase belong to the impact they were given for', async () => {
    const gate = (title: string, count: number) => <ImpactPreview title={title} categories={[{ id: 'docs', label: 'Documents', count }]} onConfirm={() => {}} phrase="DELETE" />;
    const { rerender } = await render(gate('Delete A', 1));
    await fireEvent(screen.getByRole('switch'), 'valueChange', true);
    await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    await rerender(gate('Delete A', 1));
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    await rerender(gate('Delete B', 100));
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByLabelText('Type DELETE to confirm').props.value).toBe('');
  });

  test('a blocker disables the gate and says why', async () => {
    const onConfirm = jest.fn();
    await render(
      <ImpactPreview
        categories={categories}
        blockedBy={[{ id: 'r', label: 'Release is running', reason: 'A release reads the source.' }]}
        onConfirm={onConfirm}
        confirmLabel="Delete the source"
      />,
    );
    expect(screen.getByLabelText('Blocked by: Release is running. A release reads the source.')).toBeOnTheScreen();
    expect(screen.getByText('Resolve the blockers to continue.')).toBeOnTheScreen();
    const confirm = screen.getByRole('button', { name: 'Delete the source' });
    expect(confirm).toBeDisabled();
    await fireEvent.press(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test('the gate opens with the acknowledgement and the exact phrase, and confirming only calls onConfirm', async () => {
    const onConfirm = jest.fn();
    await render(<ImpactPreview categories={categories} onConfirm={onConfirm} phrase="DELETE" danger />);
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    expect(confirm).toBeDisabled();
    await fireEvent(screen.getByRole('switch', { name: 'I understand what this changes' }), 'valueChange', true);
    expect(confirm).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'delete');
    expect(confirm).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    expect(confirm).toBeEnabled();
    await fireEvent.press(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
