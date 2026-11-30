import type { ExplainTreeProps, GraphOutlineProps, ImpactPreviewProps } from '@moabualruz/rice-ui-core/contracts';
import { act, render as baseRender, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

import { ExplainTree } from './ExplainTree.tsx';
import type { GraphOutline } from './GraphOutline.tsx';
import type { ImpactPreview } from './ImpactPreview.tsx';

// Compile-time: the native graph views take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
// FlashList shows its rows after its own load timer, so a render waits for it (as in graph.test.tsx).
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 30)));
async function render(ui: Parameters<typeof baseRender>[0]) {
  const result = await baseRender(ui);
  await settle();
  return result;
}

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [
  Equal<ComponentProps<typeof ExplainTree>, ExplainTreeProps>,
  Equal<ComponentProps<typeof GraphOutline>, GraphOutlineProps>,
  Equal<ComponentProps<typeof ImpactPreview>, ImpactPreviewProps>,
] = [true, true, true];

test('the graph views take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});

test('ExplainTree takes the open ids as any iterable, the web Tree name', async () => {
  const nodes: ExplainTreeProps['nodes'] = [
    { id: 'root', label: 'listen.address', status: 'success', statusLabel: 'won', children: [{ id: 'leaf', label: 'from the default', status: 'success', statusLabel: 'won' }] },
  ];
  const { unmount } = await render(<ExplainTree label="Why" nodes={nodes} defaultExpanded="all" expandedKeys={[]} />);
  expect(screen.queryByLabelText(/^from the default/)).toBeNull();
  unmount();
  await render(<ExplainTree label="Why" nodes={nodes} defaultExpanded="roots" expandedKeys={['root']} />);
  expect(screen.getByLabelText(/^from the default/)).toBeTruthy();
});
