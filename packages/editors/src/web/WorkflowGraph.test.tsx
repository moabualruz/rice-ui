// @vitest-environment jsdom
import { defaultWorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, expect, test, vi } from 'vitest';

import { sequentialIds, workflowContext } from '../../test/fixtures/workflow-context.mjs';
import { WorkflowEditor } from '../workflow/controller.js';
import { routesFor } from '../workflow/validation.js';
import { commitGraphPositions, commitGraphViewport, graphAriaLabels, selectGraphChanges, shortcutKey, WorkflowGraph } from './WorkflowGraph.js';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      m22 = 1;
    },
  );
});

const words = defaultWorkflowAuthoringLabels;
const make = (allowed = ['edit', 'save', 'simulate', 'inspect']) =>
  new WorkflowEditor(workflowContext({ capability: { status: 'current', allowed, offlineEditing: true } }) as never, sequentialIds());

test('graph selection changes select and clear the editor selection the same way for pointer and keyboard', () => {
  const editor = make();
  selectGraphChanges(editor, [{ type: 'select', id: 'reroute', selected: true }]);
  expect(editor.snapshot().selected).toBe('reroute');
  selectGraphChanges(editor, [{ type: 'select', id: 'reroute', selected: true }]);
  expect(editor.snapshot().selected).toBe('reroute');
  selectGraphChanges(editor, [{ type: 'select', id: 'held', selected: false }]);
  expect(editor.snapshot().selected).toBe('reroute');
  selectGraphChanges(editor, [{ type: 'select', id: 'reroute', selected: false }]);
  expect(editor.snapshot().selected).toBeNull();
});

test('final positions commit once as layout; unknown, unchanged and non-finite positions are ignored', () => {
  const editor = make();
  const layout = vi.spyOn(editor, 'layout');
  commitGraphPositions(editor, [
    { id: 'reroute', position: { x: 80, y: 40 } },
    { id: 'ghost', position: { x: 1, y: 1 } },
    { id: 'held', position: { x: Number.NaN, y: 1 } },
  ]);
  expect(layout).not.toHaveBeenCalled();
  commitGraphPositions(editor, [{ id: 'held', position: { x: 300, y: 10 } }]);
  expect(editor.snapshot().presentation.positions.held).toEqual({ x: 300, y: 10 });
  commitGraphViewport(editor, editor.snapshot().presentation.viewport);
  commitGraphViewport(editor, { x: 5, y: 6, zoom: 2 });
  expect(editor.snapshot().presentation.viewport).toEqual({ x: 5, y: 6, zoom: 2 });
  expect(layout).toHaveBeenCalledTimes(2);
  const readonly = make([]);
  const blocked = vi.spyOn(readonly, 'layout');
  commitGraphPositions(readonly, [{ id: 'held', position: { x: 1, y: 1 } }]);
  commitGraphViewport(readonly, { x: 1, y: 1, zoom: 1 });
  expect(blocked).not.toHaveBeenCalled();
});

test('shortcuts: undo, redo and Escape outside text entry; text entry keeps its keys', () => {
  const div = document.createElement('div');
  const input = document.createElement('input');
  const base = { ctrlKey: false, metaKey: false, shiftKey: false };
  expect(shortcutKey({ ...base, key: 'z', ctrlKey: true, target: div })).toBe('undo');
  expect(shortcutKey({ ...base, key: 'Z', metaKey: true, shiftKey: true, target: div })).toBe('redo');
  expect(shortcutKey({ ...base, key: 'Escape', target: div })).toBe('clear');
  expect(shortcutKey({ ...base, key: 'a', target: div })).toBeNull();
  expect(shortcutKey({ ...base, key: 'z', ctrlKey: true, target: input })).toBeNull();
});

test('the canvas names its controls and routes from the labels, and keys act on the editor', () => {
  const labels = graphAriaLabels(words);
  expect(labels['controls.zoomIn.ariaLabel']).toBe('Zoom in');
  expect(labels['node.a11yDescription.ariaLiveMessage']({ direction: 'left', x: 1, y: 2 })).toBe('Moved selected node left. New position, x: 1, y: 2.');
  const editor = make();
  render(<WorkflowGraph editor={editor} words={words} routesFor={routesFor} />);
  const canvas = screen.getByTestId('workflow-graph');
  expect(screen.getByRole('toolbar', { name: 'Workflow graph controls' })).toBeInTheDocument();
  editor.select('reroute');
  const undo = vi.spyOn(editor, 'undo');
  const redo = vi.spyOn(editor, 'redo');
  fireEvent.keyDown(canvas, { key: 'z', ctrlKey: true });
  fireEvent.keyDown(canvas, { key: 'z', ctrlKey: true, shiftKey: true });
  expect([undo.mock.calls.length, redo.mock.calls.length]).toEqual([1, 1]);
  fireEvent.keyDown(canvas, { key: 'Escape' });
  expect(editor.snapshot().selected).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Toggle graph interactivity' }));
  expect(screen.getByRole('button', { name: 'Toggle graph interactivity' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Fit workflow to view' }));
});

test('without a model the canvas renders nothing', () => {
  const { container } = render(<WorkflowGraph editor={new WorkflowEditor(null, sequentialIds())} words={words} routesFor={routesFor} />);
  expect(container).toBeEmptyDOMElement();
});

test('pointer clicks on nodes and the pane select and clear; zoom controls act on the view', () => {
  const editor = make();
  const { container } = render(<WorkflowGraph editor={editor} words={words} routesFor={routesFor} />);
  const node = container.querySelector('.react-flow__node[data-id="reroute"]') as HTMLElement;
  fireEvent.click(node);
  expect(editor.snapshot().selected).toBe('reroute');
  fireEvent.click(container.querySelector('.react-flow__pane') as HTMLElement);
  expect(editor.snapshot().selected).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
  fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
  expect(screen.getByText('Reroute')).toBeInTheDocument();
});
