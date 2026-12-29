import type { DecisionAuthoringProps } from '@moabualruz/rice-ui-editors/contracts';
import { I18nProvider } from '@moabualruz/rice-ui-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { type ComponentProps, StrictMode } from 'react';
import { BackHandler, Keyboard, StyleSheet } from 'react-native';

import { arabicDecisionMessages, decisionContext, decisionEditor, newIds } from '../../test/decisionFixture';
import { DecisionEditor } from '../decision/controller';
import { decisionIdentity } from '../decision/validation';
import { DecisionAuthoring } from './DecisionAuthoring';

// Compile-time: the renderer takes exactly the shared contract props (tsc fails on drift).
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: Equal<ComponentProps<typeof DecisionAuthoring>, DecisionAuthoringProps> = true;

const dims = { width: 375, height: 667, scale: 2, fontScale: 1 };
const tablet = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
const setWindow = (value: typeof dims) => jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue(value);
const press = (name: string | RegExp) => act(() => fireEvent.press(screen.getByRole('button', { name })));
const shownSection = (id: string) => StyleSheet.flatten(screen.getByTestId(`decision-section-${id}`, { includeHiddenElements: true }).props.style).display;
const flush = () => act(() => new Promise<void>((resolve) => setTimeout(() => resolve(), 0)));

afterEach(() => jest.restoreAllMocks());

test('the renderer takes exactly the shared contract props', () => {
  expect(sameProps).toBe(true);
});

test('without a model it says the content is unavailable', async () => {
  setWindow(tablet);
  await render(<DecisionAuthoring editor={new DecisionEditor(null, newIds())} />);
  expect(screen.getByText('Current authorized decision content is unavailable.')).toBeOnTheScreen();
});

test('a tablet shows every section; rules, actions, undo and redo work', async () => {
  setWindow(tablet);
  const editor = decisionEditor();
  await render(<DecisionAuthoring editor={editor} density="compact" />);
  for (const id of ['order', 'inspector', 'recovery', 'simulation', 'governance', 'inspection']) expect(shownSection(id)).toBe('flex');
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Select rules' })[0]));
  expect(screen.getByLabelText('Decision rules in semantic priority: Reroute allowed')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Move rule earlier: r1' })).toBeDisabled();
  await press('Move rule later: r1');
  const rules = () => editor.snapshot().model?.decisions[0]?.rules.map((rule) => rule.id);
  expect(rules()).toEqual(['r2', 'r1']);
  await press('Undo edit');
  expect(rules()).toEqual(['r1', 'r2']);
  await press('Redo edit');
  await press('Remove rule: r1');
  expect(rules()).toEqual(['r2']);
  await press('Duplicate rule with a fresh identity: r2');
  expect(editor.snapshot().proposal?.kind).toBe('rule');
  await press('Prepare new rule');
  await press('Edit every rule field: r2');
  expect(screen.getByText(/Entered form revision/)).toBeOnTheScreen();
  await press('Apply complete validated edit');
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Move later' })[0]));
  expect(editor.snapshot().model?.decisions[0]?.id).toBe('service-window');
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Move earlier' })[1]));
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Configure complete table' })[0]));
  await press('Prepare new table');
  await press('Edit global input declarations');
  await press('Edit explicit recorded-time zone');
  await press('Prepare complete model repair');
  await press('Undo display change');
  await press('Redo display change');
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Remove with dependency validation' })[2]));
  await press('Cancel observation');
});

test('a phone under Strict Mode opens the rule inspector and releases all editor listeners on unmount', async () => {
  setWindow(dims);
  const editor = decisionEditor();
  const subscribe = editor.subscribe;
  const active = new Set<() => void>();
  jest.spyOn(editor, 'subscribe').mockImplementation((listener) => {
    const stop = subscribe(listener);
    active.add(listener);
    return () => {
      active.delete(listener);
      stop();
    };
  });
  const view = await render(
    <StrictMode>
      <DecisionAuthoring editor={editor} />
    </StrictMode>,
  );
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Select rules' })[0]));
  await press('Edit every rule field: r1');
  expect(shownSection('inspector')).toBe('flex');
  expect(active.size).toBe(2); // The renderer and its pane model.
  await view.unmount();
  expect(active.size).toBe(0);
});

test('a phone shows one section; forms move to the inspector, a reveal and Back return to the order section', async () => {
  setWindow(dims);
  const handlers: (() => boolean)[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    handlers.push(handler as () => boolean);
    return { remove: () => {} };
  });
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  const editor = decisionEditor();
  const ownership: boolean[] = [];
  await render(<DecisionAuthoring editor={editor} onGestureOwnership={(active) => ownership.push(active)} />);
  expect(shownSection('order')).toBe('flex');
  expect(shownSection('inspector')).toBe('none');
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Select rules' })[0]));
  await press('Edit every rule field: r1');
  expect(shownSection('inspector')).toBe('flex');
  const back = handlers.at(-1) as () => boolean;
  let handled = false;
  await act(() => {
    handled = back();
  });
  expect(handled).toBe(true);
  expect(shownSection('order')).toBe('flex');
  await act(() => {
    handled = back();
  });
  expect(handled).toBe(true);
  expect(editor.snapshot().selectedRule).toBeNull();
  await act(() => {
    handled = back();
  });
  expect(handled).toBe(false);
  await act(() => fireEvent.press(screen.getByRole('button', { name: /Workspace section/ })));
  await act(() => fireEvent.press(screen.getByRole('radio', { name: 'Pinned execution inspection' })));
  expect(shownSection('inspection')).toBe('flex');
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
  await act(() => {
    handled = back();
  });
  expect(handled).toBe(true);
});

test('typed fields, imports and exports, simulation, governance and inspection', async () => {
  setWindow(tablet);
  const calls: string[] = [];
  const editor = decisionEditor({
    validate: async (input: { binding: unknown }) => {
      calls.push('validate');
      return { binding: input.binding, reference: 'validation.synthetic', valid: true, diagnostics: [] };
    },
    simulate: async (input: { binding: unknown; scenario: unknown; factsHash: string }) => ({
      binding: input.binding,
      scenario: input.scenario,
      factsHash: input.factsHash,
      reference: 'simulation.synthetic',
      provenance: 'SIMULATED',
      status: 'passed',
      trace: [{ decisionId: 'reroute-allowed', ruleId: 'r2', state: 'matched', matchedRuleIds: ['r2'], reasons: [] }],
    }),
    inspect: async (_scope: string, executionRef: string) => {
      const model = decisionContext().model;
      return {
        model,
        semanticHash: decisionIdentity(model),
        executionRef,
        releaseRef: 'release.synthetic',
        observedAt: '2026-11-28T10:00:00Z',
        source: 'synthetic',
        projectionRevision: 1,
        trace: [{ decisionId: 'service-window', state: 'decided', matchedRuleIds: [], reasons: [] }],
      };
    },
    prepareGovernance: async (input: { binding: { semanticHash: string }; request: { action: string } }) => ({
      action: input.request.action,
      binding: input.binding,
      reference: 'prepared.synthetic.1',
      policyReference: 'policy',
      allowed: true,
      reason: 'synthetic',
      authorPrincipalId: 'synthetic.author',
      actorPrincipalId: 'synthetic.reviewer',
      independence: { status: 'current', reference: 'independent.synthetic', reviewerPrincipalId: 'synthetic.reviewer', required: true },
      validationReference: 'v',
      simulationReferences: ['simulation.synthetic'],
      candidate: { reference: 'candidate', semanticHash: input.binding.semanticHash, frozen: true },
      release: { reference: 'release', semanticHash: input.binding.semanticHash, eligible: true },
      impact: { reference: 'impact', status: 'current', summary: 'Synthetic impact' },
      expectedActiveGeneration: 3,
    }),
    commitGovernance: async () => new Promise(() => {}),
  } as never);
  const onExport = jest.fn();
  await render(<DecisionAuthoring editor={editor} onExport={onExport} />);
  await press('Export exact canonical model');
  expect(onExport).toHaveBeenCalledWith(editor.exportModel());
  await act(() => fireEvent.changeText(screen.getByLabelText('Complete supported canonical JSON'), 'not json'));
  await press('Prepare supported import, without activation');
  expect(editor.snapshot().raw.import).toBe('not json');
  await press('Validate this exact target with the owning service');
  await flush();
  expect(calls).toEqual(['validate']);
  expect(screen.getByText(/Validation validation.synthetic/)).toBeOnTheScreen();
  await act(() => {
    editor.raw('scenarioId', 's');
    editor.raw('scenarioVersion', '1');
    editor.raw('scenarioHash', 'a'.repeat(64));
    editor.raw('facts', '{}');
  });
  await press('Run this registered simulation');
  await flush();
  expect(screen.getByText('1. Decision reroute-allowed / matched / Matched rules r2')).toBeOnTheScreen();
  await press('Reveal simulated rule r2');
  expect(editor.snapshot().selectedRule).toBe('r2');
  await act(() => fireEvent.press(screen.getByRole('button', { name: /Explicit independent review verdict/ })));
  await act(() => fireEvent.press(screen.getByRole('radio', { name: 'Approve exact target' })));
  expect(editor.snapshot().raw.verdict).toBe('approve');
  await press('Prepare review');
  await flush();
  expect(screen.getByText(/review \/ prepared.synthetic.1/)).toBeOnTheScreen();
  await act(() => editor.raw('execution', 'execution.synthetic'));
  await press('Read original authorized execution');
  await flush();
  expect(screen.getByText(/execution.synthetic \/ release.synthetic/)).toBeOnTheScreen();
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Select rules' })[0]));
  await press('Edit every rule field: r1');
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Add Decisions / 1 / Rules / 1 / Conditions' })[0]));
  expect((editor.snapshot().proposal!.value as { when: unknown[] }).when).toHaveLength(3);
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Move later' }).at(-1) as never));
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Remove entry with reference validation' })[0]));
});

test('read-only rights disable edits and a refused save shows the held error', async () => {
  setWindow(tablet);
  const editor = decisionEditor({}, ['inspect']);
  await render(<DecisionAuthoring editor={editor} />);
  expect(screen.getByRole('button', { name: 'Prepare new table' })).toBeDisabled();
  await act(() => editor.save());
  expect(screen.getByText(/The action remains held/)).toBeOnTheScreen();
});

test('Arabic: the catalog words, a labels override, the English fallback and right to left', async () => {
  setWindow(tablet);
  await render(
    <I18nProvider locale="ar" messages={arabicDecisionMessages}>
      <DecisionAuthoring editor={decisionEditor()} labels={{ save: 'حفظ' }} />
    </I18nProvider>,
  );
  expect(screen.getByText('تأليف القرارات')).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: 'اختيار القواعد' }).length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: 'حفظ' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Undo edit' })).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByTestId('decision-authoring').props.style).direction).toBe('rtl');
});
