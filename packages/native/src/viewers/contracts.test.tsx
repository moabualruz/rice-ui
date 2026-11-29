import type { DiffProps, LogViewerProps, TimelineProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import type { Diff } from './Diff.tsx';
import { LogViewer } from './LogViewer.tsx';
import type { Timeline } from './Timeline.tsx';

// Compile-time: the native viewers take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [Equal<ComponentProps<typeof Diff>, DiffProps>, Equal<ComponentProps<typeof LogViewer>, LogViewerProps>, Equal<ComponentProps<typeof Timeline>, TimelineProps>] = [
  true,
  true,
  true,
];

test('the viewers take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});

test('LogViewer keeps its default height for a web only CSS length and takes a pixel height', async () => {
  type Node = { props?: { style?: unknown }; children?: (Node | string)[] | null };
  const frameHeight = (node: Node | string | null): number | undefined => {
    if (!node || typeof node === 'string') return undefined;
    const style = StyleSheet.flatten(node.props?.style as never) as { overflow?: string; height?: number } | undefined;
    if (style?.overflow === 'hidden' && typeof style.height === 'number') return style.height;
    for (const child of node.children ?? []) {
      const found = frameHeight(child);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  await render(<LogViewer label="Build log" lines={['one']} height="50vh" />);
  expect(frameHeight(screen.toJSON() as Node)).toBe(320);
  await render(<LogViewer label="Build log" lines={['one']} height={200} />);
  expect(frameHeight(screen.toJSON() as Node)).toBe(200);
});
