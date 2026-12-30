// @vitest-environment jsdom
import { I18nProvider } from '@moabualruz/rice-ui-web';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, test, vi } from 'vitest';

import { memoryStorage, sequentialIds, workflowContext } from '../../test/fixtures/workflow-context.mjs';
import { WorkflowEditor } from '../workflow/controller.js';
import type { WorkflowPorts } from '../workflow/types.js';
import { WorkflowAuthoring } from './WorkflowAuthoring.js';

let phone = false;
beforeAll(() => {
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
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 600 });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 900 });
  HTMLElement.prototype.scrollIntoView = () => {};
});

const make = (ports: WorkflowPorts = {}, context = workflowContext()) => new WorkflowEditor(context as never, sequentialIds(), ports);
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function choose(label: string, option: string | RegExp) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: new RegExp(`${label}$`) }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('WorkflowAuthoring (web)', () => {
  test('without a draft it says the draft is unavailable', () => {
    render(<WorkflowAuthoring editor={new WorkflowEditor(null, sequentialIds())} />);
    expect(screen.getByText('The authorized workflow draft is unavailable.')).toBeInTheDocument();
  });

  test('the outline selects a node, the inspector opens its complete form, and presentation edits stay layout only', async () => {
    const editor = make();
    render(<WorkflowAuthoring editor={editor} />);
    expect(screen.getByRole('heading', { level: 1, name: 'recovery.missed-flight' })).toBeInTheDocument();
    expect(screen.getByTestId('workflow-status')).toHaveTextContent('Revision 4 / base 4 / current / unavailable');
    const hash = editor.snapshot().semanticHash;
    fireEvent.click(screen.getByTestId('authoring-outline-reroute'));
    expect(editor.snapshot().selected).toBe('reroute');
    expect(screen.getByTestId('authoring-outline-reroute')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('authoring-form-recovery.missed-flight:reroute')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Display label (presentation only)'), { target: { value: 'Rebook' } });
    expect(editor.snapshot().presentation.labels.reroute).toBe('Rebook');
    fireEvent.change(screen.getByLabelText('x coordinate (presentation only)'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('y coordinate (presentation only)'), { target: { value: 'not a number' } });
    expect(editor.snapshot().presentation.positions.reroute).toEqual({ x: 120, y: 40 });
    expect(editor.snapshot().semanticHash).toBe(hash);
    fireEvent.click(button('Undo layout'));
    expect(editor.snapshot().presentation.positions.reroute).toEqual({ x: 80, y: 40 });
    fireEvent.click(button('Redo layout'));
    expect(editor.snapshot().presentation.positions.reroute).toEqual({ x: 120, y: 40 });
  });

  test('a property edit applies as one transaction and semantic undo and redo follow it', () => {
    const editor = make();
    render(<WorkflowAuthoring editor={editor} />);
    const zone = () => (editor.snapshot().model!.nodes.find((item) => item.id === 'await-handover') as { deadline: { sourceZone: string } }).deadline.sourceZone;
    fireEvent.click(screen.getByTestId('authoring-outline-await-handover'));
    const field = () => screen.getByLabelText('Deadline / Source time zone');
    fireEvent.change(field(), { target: { value: 'Asia/Amman' } });
    fireEvent.change(screen.getByLabelText('Display label (presentation only)'), { target: { value: 'Wait' } });
    expect(field()).toHaveValue('Asia/Amman');
    fireEvent.click(button('Apply complete property and route transaction'));
    expect(editor.snapshot().error).toBeNull();
    expect(zone()).toBe('Asia/Amman');
    expect(button('Undo semantic edit')).toBeEnabled();
    fireEvent.click(button('Undo semantic edit'));
    expect(zone()).toBe('America/Toronto');
    expect(field()).toHaveValue('America/Toronto');
    fireEvent.click(button('Redo semantic edit'));
    expect(field()).toHaveValue('Asia/Amman');
    expect(zone()).toBe('Asia/Amman');
  });

  test('prepare, duplicate, list editing, reorder and replace go through the editor', async () => {
    const editor = make();
    const proposeNode = vi.spyOn(editor, 'proposeNode');
    const proposeGroup = vi.spyOn(editor, 'proposeGroup');
    render(<WorkflowAuthoring editor={editor} />);
    fireEvent.click(button('Prepare construct'));
    expect(screen.getByTestId(/authoring-form-recovery.missed-flight:node\.minted-/)).toBeInTheDocument();
    fireEvent.click(button('Apply complete property and route transaction'));
    expect(proposeNode).toHaveBeenCalledTimes(1);
    await choose('Construct', 'Parallel branches');
    fireEvent.click(button('Prepare construct'));
    expect(screen.getByRole('heading', { name: 'All-branch join' })).toBeInTheDocument();
    fireEvent.click(button('Apply complete property and route transaction'));
    expect(proposeGroup).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('authoring-outline-eligibility'));
    const facts = screen.getByTestId('fields-recovery.missed-flight:eligibility:facts');
    const before = within(facts).getAllByRole('button', { name: 'Remove entry' }).length;
    fireEvent.click(within(facts).getByRole('button', { name: 'Add Facts' }));
    expect(within(facts).getAllByRole('button', { name: 'Remove entry' })).toHaveLength(before + 1);
    fireEvent.click(within(facts).getAllByRole('button', { name: 'Move down' })[0]);
    fireEvent.click(within(facts).getAllByRole('button', { name: 'Move up' })[1]);
    fireEvent.click(within(facts).getAllByRole('button', { name: 'Remove entry' })[before]);
    expect(within(facts).getAllByRole('button', { name: 'Remove entry' })).toHaveLength(before);
    const replace = vi.spyOn(editor, 'replace');
    fireEvent.click(button('Replace operation using a fresh identity'));
    expect(replace).toHaveBeenCalledWith('eligibility', expect.objectContaining({ kind: 'decision' }));
    const duplicate = vi.spyOn(editor, 'duplicate');
    fireEvent.click(screen.getByTestId('authoring-outline-reroute'));
    fireEvent.click(button('Duplicate subtree with fresh IDs'));
    expect(duplicate).toHaveBeenCalledWith('reroute');
  });

  test('a sequence shows its semantic order with move controls', () => {
    const context = workflowContext();
    const model = context.model as { nodes: { id: string; kind: string; steps?: string[] }[] };
    const editor = make({}, context);
    const reorder = vi.spyOn(editor, 'reorder').mockReturnValue(true);
    const original = editor.snapshot;
    const cache = new WeakMap<object, ReturnType<typeof original>>();
    vi.spyOn(editor, 'snapshot').mockImplementation(() => {
      const state = original();
      if (!state.model) return state;
      const known = cache.get(state);
      if (known) return known;
      const nodes = [...state.model.nodes, { id: 'seq', kind: 'sequence', steps: ['reroute', 'held'] }] as typeof state.model.nodes;
      const next = { ...state, selected: 'seq', model: { ...state.model, nodes } };
      cache.set(state, next);
      return next;
    });
    expect(model.nodes.length).toBeGreaterThan(0);
    render(<WorkflowAuthoring editor={editor} />);
    expect(screen.getByRole('heading', { name: 'Semantic order' })).toBeInTheDocument();
    expect(button('Move reroute earlier')).toBeDisabled();
    fireEvent.click(button('Move reroute later'));
    expect(reorder).toHaveBeenCalledWith('seq', 'steps', ['held', 'reroute']);
    fireEvent.click(button('Move held earlier'));
    expect(reorder).toHaveBeenLastCalledWith('seq', 'steps', ['held', 'reroute']);
  });

  test('a selected route can be reconnected and removed; diagnostics reveal their element', async () => {
    const editor = make();
    render(<WorkflowAuthoring editor={editor} />);
    fireEvent.click(screen.getByTestId('authoring-route-e7'));
    expect(screen.getByText('Required routes must be repaired in the same complete edit transaction.')).toBeInTheDocument();
    const apply = vi.spyOn(editor, 'apply');
    await choose('Reconnect target', /^held \//);
    fireEvent.click(button('Reconnect the selected route'));
    expect(apply).toHaveBeenCalledWith('Reconnect selected route', [expect.objectContaining({ kind: 'edge.reconnect' })]);
    const remove = vi.spyOn(editor, 'remove');
    fireEvent.click(button('Remove selected route'));
    expect(remove).toHaveBeenCalledWith('e7');
    expect(screen.getAllByText(/^The current document satisfies|: /).length).toBeGreaterThan(0);
  });

  test('remove and redirect needs a replacement', async () => {
    const editor = make();
    render(<WorkflowAuthoring editor={editor} />);
    fireEvent.click(screen.getByTestId('authoring-outline-await-handover'));
    expect(button('Remove and redirect reviewed references')).toBeDisabled();
    await choose('Replacement target for dependent references', /^done \//);
    const redirect = vi.spyOn(editor, 'removeAndRedirect');
    fireEvent.click(button('Remove and redirect reviewed references'));
    expect(redirect).toHaveBeenCalledWith('await-handover', 'done');
  });

  test('save, lookup, export and cancel reach the editor and its ports', async () => {
    const save = vi.fn(async (input: { operationId: string }) => ({ status: 'unknown' as const, operationId: input.operationId }));
    const lookupSave = vi.fn(async (_scope: string, operationId: string) => ({ status: 'pending' as const, operationId }));
    const editor = make({ storage: memoryStorage().port, save, lookupSave });
    const onExport = vi.fn();
    render(<WorkflowAuthoring editor={editor} onExport={onExport} density="compact" />);
    fireEvent.click(button('Export supported JSON'));
    expect(JSON.parse(onExport.mock.calls[0][0]).format).toBe('rice-ui.workflow-authoring/1');
    await act(async () => {
      fireEvent.click(button('Save draft'));
    });
    await waitFor(() => expect(save).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/^Save unknown \//)).toBeInTheDocument());
    await act(async () => {
      fireEvent.click(button('Check original save'));
    });
    await waitFor(() => expect(lookupSave).toHaveBeenCalled());
    fireEvent.click(button('Cancel observation'));
  });

  test('changing or clearing the import removes its preview', () => {
    const editor = make();
    render(<WorkflowAuthoring editor={editor} />);
    const input = screen.getByLabelText('Canonical workflow JSON');
    const json = editor.exportModel();
    for (const value of [json.replace('America/Toronto', 'Europe/Paris'), '']) {
      fireEvent.change(input, { target: { value: json } });
      fireEvent.click(button('Preview import'));
      expect(screen.getByText('No semantic differences')).toBeInTheDocument();
      fireEvent.change(input, { target: { value } });
      expect(screen.queryByText('No semantic differences')).toBeNull();
    }
  });

  test('the import preview calls a removal a removal and an addition an addition', () => {
    const smaller = make();
    smaller.removeAndRedirect('await-handover', 'done');
    const editor = make();
    render(<WorkflowAuthoring editor={editor} />);
    const input = screen.getByLabelText('Canonical workflow JSON');
    fireEvent.change(input, { target: { value: smaller.exportModel() } });
    fireEvent.click(button('Preview import'));
    expect(screen.getByText('Removed: Node await-handover')).toBeInTheDocument();
    expect(screen.queryByText('Added: Node await-handover')).toBeNull();
    fireEvent.click(button('Import reviewed supported model'));
    expect(editor.snapshot().model?.nodes.map((node) => node.id)).not.toContain('await-handover');
  });

  test('import preview, protected draft recovery and the current base are reviewed before they apply', async () => {
    const storage = memoryStorage();
    const current = vi.fn(async () => workflowContext({ serverRevision: 4 }) as never);
    const editor = make({ storage: storage.port, current });
    render(<WorkflowAuthoring editor={editor} />);
    const exported = editor.exportModel();
    fireEvent.change(screen.getByLabelText('Canonical workflow JSON'), { target: { value: exported } });
    fireEvent.click(button('Preview import'));
    expect(screen.getAllByText('No semantic differences').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Canonical workflow JSON'), { target: { value: '{' } });
    fireEvent.click(button('Preview import'));
    expect(editor.snapshot().error).toBe('authoring.unsupported-import');
    fireEvent.click(button('Import reviewed supported model'));
    await act(async () => {
      fireEvent.click(button('Find protected draft'));
    });
    expect(button('Restore matching draft')).toBeDisabled();
    await act(async () => {
      fireEvent.click(button('Read current base and rights'));
    });
    await waitFor(() => expect(current).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/^Current base 4 \/ current/)).toBeInTheDocument());
    fireEvent.click(button('Keep local changes against reviewed current base'));
  });

  test('simulation refuses facts that are not JSON and shows the trace; inspection shows its events', async () => {
    const simulate = vi.fn(async (input: { semanticHash: string; scenarioRef: string }) => ({
      semanticHash: input.semanticHash,
      scenarioRef: input.scenarioRef,
      provenance: 'SIMULATED' as const,
      trace: [{ nodeId: 'start', state: 'completed' }],
    }));
    let editor = make();
    const inspect = vi.fn(async (_scope: string, executionRef: string) => {
      const state = editor.snapshot();
      return {
        model: state.model!,
        semanticHash: state.semanticHash!,
        modelRevision: 4,
        executionRef,
        observedAt: '2026-11-28T00:00:00Z',
        source: 'synthetic',
        events: [{ nodeId: 'reroute', state: 'running', operationRef: 'op-1' }],
      };
    });
    editor = make({ simulate, inspect });
    render(<WorkflowAuthoring editor={editor} />);
    expect(button('Run registered simulation')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Actual scenario reference'), { target: { value: 'scenario-1' } });
    fireEvent.change(screen.getByLabelText(/^Typed simulation facts JSON/), { target: { value: '{' } });
    fireEvent.click(button('Run registered simulation'));
    expect(screen.getByText('Simulation facts must be valid JSON. The draft and any pending save are unchanged.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Typed simulation facts JSON/), { target: { value: '{}' } });
    await act(async () => {
      fireEvent.click(button('Run registered simulation'));
    });
    await waitFor(() => expect(screen.getByText('Workflow node start: completed')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Actual execution reference'), { target: { value: 'run-1' } });
    await act(async () => {
      fireEvent.click(button('Inspect pinned execution'));
    });
    await waitFor(() => expect(screen.getByText('Workflow node reroute: running / Operation reference: op-1')).toBeInTheDocument());
  });

  test('sources and model metadata apply through the editor', () => {
    const editor = make();
    const sources = vi.spyOn(editor, 'sources');
    const metadata = vi.spyOn(editor, 'proposeMetadata');
    render(<WorkflowAuthoring editor={editor} />);
    fireEvent.click(button('Apply source bindings'));
    expect(sources).toHaveBeenCalledWith([expect.objectContaining({ resource: 'synthetic/a13' })]);
    fireEvent.click(button('Apply typed model metadata'));
    expect(metadata).toHaveBeenCalledWith(expect.objectContaining({ inputs: expect.any(Array) }));
  });

  test('a read-only draft disables every edit', () => {
    const editor = make({}, workflowContext({ capability: { status: 'current', allowed: [], offlineEditing: false } }));
    render(<WorkflowAuthoring editor={editor} />);
    expect(button('Prepare construct')).toBeDisabled();
    expect(button('Save draft')).toBeDisabled();
    expect(button('Apply source bindings')).toBeDisabled();
  });

  test('on a phone the section list moves to a section without changing selection', () => {
    phone = true;
    try {
      const editor = make();
      render(<WorkflowAuthoring editor={editor} />);
      const nav = screen.getByRole('navigation', { name: 'Editor sections' });
      fireEvent.click(within(nav).getByRole('button', { name: 'Inspector' }));
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Workflow inspector');
      expect(editor.snapshot().selected).toBeNull();
    } finally {
      phone = false;
    }
  });

  test('Arabic: catalog words, a labels override, English fallback and right-to-left direction', () => {
    const editor = make();
    render(
      <I18nProvider locale="ar" messages={{ 'workflowAuthoring.save': 'حفظ المسودة', 'workflowAuthoring.outline': 'العناصر' }}>
        <WorkflowAuthoring editor={editor} labels={{ undo: 'تراجع' }} />
      </I18nProvider>,
    );
    expect(button('حفظ المسودة')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'العناصر' })).toBeInTheDocument();
    expect(button('تراجع')).toBeInTheDocument();
    expect(button('Redo semantic edit')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 }).closest('[dir]')).toHaveAttribute('dir', 'rtl');
  });
});

test('diagnostic buttons include the visible explanation when codes repeat', () => {
  const editor = make();
  const diagnostics = ['Missing target', 'Missing source'].map((message) => ({ path: [], code: 'E1', message }));
  vi.spyOn(editor, 'snapshot').mockReturnValue({ ...editor.snapshot(), diagnostics });
  render(<WorkflowAuthoring editor={editor} />);
  for (const { message } of diagnostics) {
    const text = `E1: ${message}`;
    expect(screen.getByText(text)).toHaveAccessibleName(text);
  }
});
