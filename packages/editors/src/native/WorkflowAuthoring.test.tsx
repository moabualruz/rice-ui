import { I18nProvider } from '@moabualruz/rice-ui-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import * as ReactNative from 'react-native';
import { StyleSheet } from 'react-native';

import { memoryStorage, sequentialIds, workflowContext } from '../../test/fixtures/workflow-context.mjs';
import type { WorkflowAuthoringProps } from '../contracts/index.js';
import { WorkflowEditor } from '../workflow/controller.js';
import type { WorkflowPorts } from '../workflow/types.js';
import { nativeErrorText, sideBySide, WorkflowAuthoring } from './WorkflowAuthoring.js';
import { edgePath, nodeBoxes } from './WorkflowCanvas.js';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: Equal<ComponentProps<typeof WorkflowAuthoring>, WorkflowAuthoringProps> = true;

const make = (ports: WorkflowPorts = {}, context = workflowContext()) => new WorkflowEditor(context, sequentialIds(), ports);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const directionOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).direction;
async function choose(label: string, option: string | RegExp) {
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${label},`) }));
  await fireEvent.press(screen.getByRole('radio', { name: option }));
}

let back: (() => boolean) | null = null;
beforeEach(() => {
  back = null;
  jest.spyOn(ReactNative.BackHandler, 'addEventListener').mockImplementation((_name, handler) => {
    back = handler as () => boolean;
    return { remove: () => {} };
  });
});
afterEach(() => jest.restoreAllMocks());

test('the renderer takes exactly the shared contract props', () => {
  expect(sameProps).toBe(true);
});

test('layout helpers: tablets at ordinary text size show panes together; boxes and connections follow positions', () => {
  expect(sideBySide({ width: 390, height: 844, fontScale: 1 })).toBe(false);
  expect(sideBySide({ width: 1133, height: 744, fontScale: 1 })).toBe(true);
  expect(sideBySide({ width: 1133, height: 744, fontScale: 2 })).toBe(false);
  const boxes = nodeBoxes(['a', 'b'], { a: { x: 0, y: 0 } }, { a: 200 });
  expect(boxes.get('a')).toEqual({ x: 0, y: 0, width: 220, height: 200 });
  expect(boxes.get('b')).toEqual({ x: 340, y: 60, width: 220, height: 112 });
  expect(edgePath(boxes.get('a')!, boxes.get('b')!)).toBe('M220,100 C280,100 280,116 340,116');
});

test('error codes of the interaction read as words', () => {
  const words = { staleProposal: 's', storageUnavailable: 'u', draftUnavailable: 'd', actionFailed: 'f' } as never;
  expect(['native.stale-proposal', 'native.storage-unavailable', 'native.authority-unavailable', 'other'].map((code) => nativeErrorText(code, words))).toEqual([
    's',
    'u',
    'd',
    'f',
  ]);
});

test('without a draft it says the draft is unavailable', async () => {
  await render(<WorkflowAuthoring editor={new WorkflowEditor(null, sequentialIds())} />);
  expect(screen.getByText('The authorized workflow draft is unavailable.')).toBeTruthy();
});

test('on a phone one pane shows at a time; the outline selects and configures, and Back returns to the outline', async () => {
  const editor = make();
  await render(<WorkflowAuthoring editor={editor} />);
  expect(screen.getByTestId('workflow-pane-outline')).toBeTruthy();
  expect(screen.queryByTestId('workflow-pane-inspector')).toBeNull();
  await fireEvent.press(screen.getByTestId('authoring-outline-reroute'));
  expect(editor.snapshot().selected).toBe('reroute');
  await fireEvent.press(screen.getByTestId('authoring-configure-await-handover'));
  expect(screen.getByTestId('workflow-pane-inspector')).toBeTruthy();
  expect(screen.queryByTestId('workflow-pane-outline')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Deadline / Source time zone'), 'Asia/Amman');
  await press('Apply complete property and route transaction');
  expect((editor.snapshot().model!.nodes.find((node) => node.id === 'await-handover') as { deadline: { sourceZone: string } }).deadline.sourceZone).toBe('Asia/Amman');
  await press('Undo semantic edit');
  expect(screen.queryByLabelText('Deadline / Source time zone')).toBeNull();
  expect((editor.snapshot().model!.nodes.find((node) => node.id === 'await-handover') as { deadline: { sourceZone: string } }).deadline.sourceZone).toBe('America/Toronto');
  await act(async () => {
    expect(back?.()).toBe(true);
  });
  expect(screen.getByTestId('workflow-pane-outline')).toBeTruthy();
  await act(async () => {
    expect(back?.()).toBe(false);
  });
});

test('moving a node requires both coordinates and accepts zero', async () => {
  const editor = make();
  await render(<WorkflowAuthoring editor={editor} />);
  await fireEvent.press(screen.getByTestId('authoring-outline-await-handover'));
  const move = () => screen.getByRole('button', { name: 'Move node without dragging' });
  const change = (axis: string, value: string) => fireEvent.changeText(screen.getByLabelText(`${axis} coordinate (presentation only)`), value);
  await change('y', '20');
  await change('x', '');
  expect(move()).toBeDisabled();
  await change('x', '0');
  expect(move()).toBeEnabled();
  await change('y', '  ');
  expect(move()).toBeDisabled();
});

test('outline: prepare, connect, move without dragging, remove with repair, routes and duplicate', async () => {
  const editor = make();
  const connect = jest.spyOn(editor, 'connect');
  const redirect = jest.spyOn(editor, 'removeAndRedirect');
  const remove = jest.spyOn(editor, 'remove');
  const duplicate = jest.spyOn(editor, 'duplicate');
  await render(<WorkflowAuthoring editor={editor} />);
  await choose('From node', /^eligibility \//);
  await fireEvent.press(screen.getByRole('button', { name: /^Explicit route,/ }));
  await fireEvent.press(screen.getAllByRole('radio')[0]);
  await choose('To node', /^held \//);
  await press('Connect or reconnect this route');
  expect(connect).toHaveBeenCalledWith('eligibility', 'held', expect.any(String));
  await fireEvent.press(screen.getByTestId('authoring-outline-await-handover'));
  await fireEvent.changeText(screen.getByLabelText('x coordinate (presentation only)'), '300');
  await fireEvent.changeText(screen.getByLabelText('y coordinate (presentation only)'), '20');
  await press('Move node without dragging');
  expect(editor.snapshot().presentation.positions['await-handover']).toEqual({ x: 300, y: 20 });
  await choose('Replacement target for dependent references', /^done \//);
  await press('Remove and redirect reviewed references');
  expect(redirect).toHaveBeenCalledWith('await-handover', 'done');
  await fireEvent.press(screen.getByTestId('authoring-route-e1'));
  expect(editor.snapshot().selected).toBe('e1');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Remove selected route' })[0]);
  expect(remove).toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('authoring-outline-reroute'));
  await press('Duplicate subtree with fresh IDs');
  expect(duplicate).toHaveBeenCalledWith('reroute');
  await choose('Construct', 'Parallel branches');
  await press('Prepare construct');
  expect(screen.getByText('All-branch join')).toBeTruthy();
  const group = jest.spyOn(editor, 'proposeGroup');
  await press('Apply complete property and route transaction');
  expect(group).toHaveBeenCalled();
});

test('inspector: display label, semantic order, metadata and sources', async () => {
  const editor = make();
  const metadata = jest.spyOn(editor, 'proposeMetadata');
  const sources = jest.spyOn(editor, 'sources');
  await render(<WorkflowAuthoring editor={editor} />);
  await fireEvent.press(screen.getByTestId('authoring-configure-reroute'));
  await fireEvent.changeText(screen.getByLabelText('Display label (presentation only)'), 'Rebook');
  expect(editor.snapshot().presentation.labels.reroute).toBe('Rebook');
  const replace = jest.spyOn(editor, 'replace').mockReturnValue(true);
  await press('Replace operation using a fresh identity');
  expect(replace).toHaveBeenCalledWith('reroute', expect.objectContaining({ kind: 'action' }));
  await press('Apply typed model metadata');
  expect(metadata).toHaveBeenCalled();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Add Inputs' })[0]);
  await press('Apply source bindings');
  expect(sources).toHaveBeenCalled();
});

test('a sequence shows its semantic order with move controls', async () => {
  const editor = make();
  const reorder = jest.spyOn(editor, 'reorder').mockReturnValue(true);
  const original = editor.snapshot;
  const cache = new WeakMap<object, ReturnType<typeof original>>();
  jest.spyOn(editor, 'snapshot').mockImplementation(() => {
    const state = original();
    if (!state.model) return state;
    const known = cache.get(state);
    if (known) return known;
    const nodes = [...state.model.nodes, { id: 'seq', kind: 'sequence', steps: ['reroute', 'held'] }] as typeof state.model.nodes;
    const next = { ...state, selected: 'seq', model: { ...state.model, nodes } };
    cache.set(state, next);
    return next;
  });
  await render(<WorkflowAuthoring editor={editor} />);
  await press('Inspector');
  await press('Move reroute later');
  expect(reorder).toHaveBeenCalledWith('seq', 'steps', ['held', 'reroute']);
  await press('Move held earlier');
  expect(reorder).toHaveBeenLastCalledWith('seq', 'steps', ['held', 'reroute']);
});

test('canvas: nodes are named buttons that select and open the inspector; zoom and gesture purpose', async () => {
  const editor = make();
  await render(<WorkflowAuthoring editor={editor} />);
  await press('Canvas');
  expect(screen.getByTestId('authoring-native-canvas')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('authoring-canvas-node-reroute'));
  expect(editor.snapshot().selected).toBe('reroute');
  await fireEvent(screen.getByTestId('authoring-canvas-node-held'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  expect(editor.snapshot().selected).toBe('held');
  await choose('Gesture purpose', 'Pan the canvas');
  await press('Zoom in');
  expect(editor.snapshot().presentation.viewport.zoom).toBeCloseTo(1.25);
  await press('Zoom out');
  await fireEvent(screen.getByTestId('authoring-canvas-node-reroute'), 'accessibilityAction', { nativeEvent: { actionName: 'inspect' } });
  expect(screen.getByTestId('workflow-pane-inspector')).toBeTruthy();
});

test('changing or clearing the import removes its preview', async () => {
  const editor = make();
  await render(<WorkflowAuthoring editor={editor} />);
  await press('Draft and import');
  const input = screen.getByLabelText('Canonical workflow JSON');
  const json = editor.exportModel();
  for (const value of [json.replace('America/Toronto', 'Europe/Paris'), '']) {
    await fireEvent.changeText(input, json);
    await press('Preview import');
    expect(screen.getByText('No semantic differences')).toBeTruthy();
    await fireEvent.changeText(input, value);
    expect(screen.queryByText('No semantic differences')).toBeNull();
  }
});

test('the import preview calls a removal a removal', async () => {
  const smaller = make();
  smaller.removeAndRedirect('await-handover', 'done');
  await render(<WorkflowAuthoring editor={make()} />);
  await press('Draft and import');
  await fireEvent.changeText(screen.getByLabelText('Canonical workflow JSON'), smaller.exportModel());
  await press('Preview import');
  expect(screen.getByText(/Removed: Node await-handover/)).toBeTruthy();
  expect(screen.queryByText(/Added: Node await-handover/)).toBeNull();
});

test('recovery: preview an import, read the protected draft and the current base', async () => {
  const current = jest.fn(async () => workflowContext());
  const editor = make({ storage: memoryStorage().port, current });
  await render(<WorkflowAuthoring editor={editor} />);
  await press('Draft and import');
  await fireEvent.changeText(screen.getByLabelText('Canonical workflow JSON'), editor.exportModel());
  await press('Preview import');
  expect(screen.getAllByText('No semantic differences').length).toBeGreaterThan(0);
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Find protected draft' }));
  });
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Read current base and rights' }));
  });
  await waitFor(() => expect(screen.getByText(/^Current base 4 \/ current/)).toBeTruthy());
  await press('Use reviewed current document');
});

test('results: diagnostics, simulation with invalid and valid facts, and pinned inspection', async () => {
  const simulate = jest.fn(async (input: { semanticHash: string; scenarioRef: string }) => ({
    semanticHash: input.semanticHash,
    scenarioRef: input.scenarioRef,
    provenance: 'SIMULATED' as const,
    trace: [{ nodeId: 'start', state: 'completed' }],
  }));
  let editor = make();
  const inspect = jest.fn(async (_scope: string, executionRef: string) => ({
    model: editor.snapshot().model!,
    semanticHash: editor.snapshot().semanticHash!,
    modelRevision: 4,
    executionRef,
    observedAt: '2026-11-28T00:00:00Z',
    source: 'synthetic',
    events: [{ nodeId: 'reroute', state: 'running', operationRef: 'op-1' }],
  }));
  editor = make({ simulate, inspect });
  await render(<WorkflowAuthoring editor={editor} />);
  await press('Results');
  expect(screen.getByText(/^The current document satisfies/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Actual scenario reference'), 'scenario-1');
  await fireEvent.changeText(screen.getByLabelText('Typed simulation facts JSON'), '{');
  await press('Run registered simulation');
  expect(screen.getByText('Simulation facts must be valid JSON. The draft and any pending save are unchanged.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText(/^Typed simulation facts JSON/), '{}');
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Run registered simulation' }));
  });
  await waitFor(() => expect(screen.getByText('1. Workflow node start: completed')).toBeTruthy());
  await fireEvent.changeText(screen.getByLabelText('Actual execution reference'), 'run-1');
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Inspect pinned execution' }));
  });
  await waitFor(() => expect(screen.getByText('1. Workflow node reroute: running / Operation reference: op-1')).toBeTruthy());
});

test('toolbar: save, export and cancel', async () => {
  const save = jest.fn(async (input: { operationId: string }) => ({ status: 'held' as const, operationId: input.operationId, reason: 'synthetic', dispatched: false as const }));
  const editor = make({ save, storage: memoryStorage().port });
  const onExport = jest.fn();
  await render(<WorkflowAuthoring editor={editor} onExport={onExport} density="compact" />);
  await press('Export supported JSON');
  expect(JSON.parse(onExport.mock.calls[0][0]).format).toBe('rice-ui.workflow-authoring/1');
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Save draft' }));
  });
  await waitFor(() => expect(save).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByText(/^Save held\. Nothing was sent\./)).toBeTruthy());
  await press('Cancel observation');
});

test('on a tablet the canvas, outline and inspector show together', async () => {
  jest.spyOn(require('react-native') as typeof ReactNative, 'useWindowDimensions').mockReturnValue({ width: 1180, height: 820, scale: 2, fontScale: 1 });
  await render(<WorkflowAuthoring editor={make()} />);
  for (const pane of ['canvas', 'outline', 'inspector']) expect(screen.getByTestId(`workflow-pane-${pane}`)).toBeTruthy();
  expect(screen.queryByTestId('workflow-pane-button-canvas')).toBeNull();
});

test('Arabic: catalog words, a labels override, English fallback and right-to-left direction', async () => {
  await render(
    <I18nProvider locale="ar" messages={{ 'workflowAuthoring.save': 'حفظ المسودة', 'workflowAuthoring.paneOutline': 'العناصر' }}>
      <WorkflowAuthoring editor={make()} labels={{ undo: 'تراجع' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: 'حفظ المسودة' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'العناصر' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'تراجع' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Redo semantic edit' })).toBeTruthy();
  expect(directionOf('workflow-authoring')).toBe('rtl');
});

const touchHistory = (x: number, y: number) => ({
  numberActiveTouches: 1,
  indexOfSingleActiveTouch: 0,
  mostRecentTimeStamp: 2,
  touchBank: [
    {
      touchActive: true,
      startPageX: 0,
      startPageY: 0,
      startTimeStamp: 0,
      currentPageX: x,
      currentPageY: y,
      currentTimeStamp: 2,
      previousPageX: 0,
      previousPageY: 0,
      previousTimeStamp: 1,
    },
  ],
});
const touch = (x: number, y: number, count = 1) => ({
  nativeEvent: { touches: Array.from({ length: count }, (_v, i) => ({ pageX: x + i * 50, pageY: y })), changedTouches: [], identifier: 0, pageX: x, pageY: y, timestamp: 2 },
  touchHistory: touchHistory(x, y),
});

test('canvas gestures claim the touch in pan or move mode, report ownership and end cleanly', async () => {
  const editor = make();
  const ownership = jest.fn();
  await render(<WorkflowAuthoring editor={editor} onGestureOwnership={ownership} />);
  await press('Canvas');
  const canvas = screen.getByTestId('authoring-native-canvas');
  expect(canvas.props.onStartShouldSetResponder(touch(5, 5, 2))).toBe(true);
  expect(canvas.props.onStartShouldSetResponder(touch(5, 5))).toBe(false);
  expect(canvas.props.onMoveShouldSetResponder(touch(30, 30))).toBe(false);
  await choose('Gesture purpose', 'Pan the canvas');
  const panning = screen.getByTestId('authoring-native-canvas');
  await act(async () => {
    panning.props.onResponderGrant(touch(0, 0));
    panning.props.onResponderMove(touch(20, 10));
    panning.props.onResponderRelease(touch(20, 10));
  });
  expect(ownership.mock.calls.map(([active]) => active)).toEqual([true, false]);
  await act(async () => {
    panning.props.onResponderGrant(touch(0, 0));
    panning.props.onResponderTerminate(touch(0, 0));
  });
  expect(panning.props.onResponderTerminationRequest(touch(0, 0))).toBe(true);
  await act(async () => panning.props.onLayout({ nativeEvent: { layout: { width: 400, height: 420, x: 0, y: 0 } } }));
  expect(editor.snapshot().semanticHash).toBeTruthy();
});
