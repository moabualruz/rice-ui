// biome-ignore-all lint/a11y/useSemanticElements: bench only
import { unifiedMergeView } from '@codemirror/merge';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { FileDiff as PierreFileDiff } from '@pierre/diffs';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef } from 'react';

import { Diff } from './Diff';
import { bigChange } from './samples';

// Bench only (ticket rice-ui-v1/21): the same 5,000 line change drawn by the three diff viewer candidates, so
// bench/diff-compare.mjs can measure render time, DOM size, axe, keyboard and screen reader output on equal input. The
// stories are tagged `bench` and the catalog gate skips them (e2e/catalog.ts); they are not components and are not exported.
// docs/viewers.md records the numbers and the decision.
const { before, after } = bigChange(5000);

declare global {
  interface Window {
    __benchStart?: number;
    __benchReady?: number;
  }
}
const start = () => {
  window.__benchStart = performance.now();
};
const ready = () =>
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      window.__benchReady = performance.now();
    }),
  );

function Owned() {
  start();
  useEffect(() => {
    ready();
  }, []);
  return <Diff label="5000 line change" before={before} after={after} context={3} />;
}

function CodeMirror() {
  const host = useRef<HTMLDivElement>(null);
  start();
  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: after,
        extensions: [
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          unifiedMergeView({ original: before, mergeControls: false, diffConfig: { scanLimit: 100_000 } }),
        ],
      }),
    });
    ready();
    return () => view.destroy();
  }, []);
  return <div ref={host} role="group" aria-label="5000 line change, CodeMirror merge" style={{ height: 600, overflow: 'auto' }} />;
}

function Pierre() {
  const host = useRef<HTMLDivElement>(null);
  start();
  useEffect(() => {
    if (!host.current) return;
    const diff = new PierreFileDiff({ theme: { dark: 'github-dark', light: 'github-light' }, diffStyle: 'unified', onPostRender: () => ready() });
    diff.render({ oldFile: { name: 'a.ts', contents: before }, newFile: { name: 'a.ts', contents: after }, containerWrapper: host.current });
    return () => diff.cleanUp();
  }, []);
  return <div ref={host} role="group" aria-label="5000 line change, Pierre diffs" style={{ height: 600, overflow: 'auto' }} />;
}

const meta = { title: 'Bench/Diff candidates', tags: ['bench'], parameters: { layout: 'padded' }, render: () => <Owned /> } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const OwnedRenderer5000: Story = { render: () => <Owned /> };
export const CodeMirrorMerge5000: Story = { render: () => <CodeMirror /> };
export const PierreDiffs5000: Story = { render: () => <Pierre /> };
