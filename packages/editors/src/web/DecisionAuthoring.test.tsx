// @vitest-environment jsdom
import { I18nProvider } from '@moabualruz/rice-ui-web';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, test, vi } from 'vitest';

import { arabicDecisionMessages, decisionContext, decisionEditor, newIds } from '../../test/decisionFixture.ts';
import { DecisionEditor } from '../decision/controller.ts';
import { decisionIdentity } from '../decision/validation.ts';
import { DecisionAuthoring } from './DecisionAuthoring.tsx';

const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
const button = (name: string | RegExp) => screen.getByRole('button', { name });

function ports() {
  const calls: string[] = [];
  return {
    calls,
    ports: {
      validate: async (input: { binding: { semanticHash: string } }) => {
        calls.push('validate');
        return { binding: input.binding, reference: 'validation.synthetic', valid: true, diagnostics: [] };
      },
      simulate: async (input: { binding: unknown; scenario: unknown; factsHash: string }) => {
        calls.push('simulate');
        return {
          binding: input.binding,
          scenario: input.scenario,
          factsHash: input.factsHash,
          reference: 'simulation.synthetic',
          provenance: 'SIMULATED' as const,
          status: 'passed' as const,
          trace: [{ decisionId: 'reroute-allowed', ruleId: 'r2', state: 'matched', matchedRuleIds: ['r2'], reasons: [] }],
        };
      },
      inspect: async (_scope: string, executionRef: string) => {
        calls.push('inspect');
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
      prepareGovernance: async (input: { binding: { semanticHash: string }; request: { action: string } }) => {
        calls.push(`prepare:${input.request.action}`);
        return {
          action: input.request.action,
          binding: input.binding,
          reference: 'prepared.synthetic.1',
          policyReference: 'policy.synthetic.exact',
          allowed: true,
          reason: 'synthetic unit port',
          authorPrincipalId: 'synthetic.author',
          actorPrincipalId: 'synthetic.reviewer',
          independence: { status: 'current', reference: 'independent.synthetic', reviewerPrincipalId: 'synthetic.reviewer', required: true },
          validationReference: 'validation.synthetic',
          simulationReferences: ['simulation.synthetic'],
          candidate: { reference: 'candidate.synthetic', semanticHash: input.binding.semanticHash, frozen: true },
          release: { reference: 'release.synthetic', semanticHash: input.binding.semanticHash, eligible: true },
          impact: { reference: 'impact.synthetic', status: 'current', summary: 'Synthetic impact' },
          expectedActiveGeneration: 3,
        };
      },
      commitGovernance: async () => new Promise(() => {}),
    } as never,
  };
}

// jsdom has no matchMedia; the compact section list reads it. A test turns the phone width on.
let phone = false;
beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: phone && query.includes('max-width'), media: query, addEventListener() {}, removeEventListener() {} }));
});

describe('DecisionAuthoring (web)', () => {
  test('on a phone the section list moves to a section without changing selection or the model', async () => {
    phone = true;
    const scroll = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = () => {};
    try {
      const editor = decisionEditor();
      const hash = editor.snapshot().semanticHash;
      render(<DecisionAuthoring editor={editor} />);
      const nav = screen.getByRole('navigation', { name: 'Decision sections' });
      act(() => within(nav).getByRole('button', { name: 'Independent review and authorized version' }).click());
      expect(document.activeElement?.getAttribute('data-section')).toBe('governance');
      expect(editor.snapshot().semanticHash).toBe(hash);
      expect(editor.snapshot().selectedTable).toBeNull();
    } finally {
      phone = false;
      HTMLElement.prototype.scrollIntoView = scroll;
    }
  });

  test('without a model it says the content is unavailable', () => {
    render(<DecisionAuthoring editor={new DecisionEditor(null, newIds())} />);
    expect(screen.getByRole('status')).toHaveTextContent('Current authorized decision content is unavailable.');
  });

  test('renders every section and the rules of a selected table with their explicit actions', async () => {
    const user = userEvent.setup();
    const editor = decisionEditor();
    render(<DecisionAuthoring editor={editor} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Decision authoring' })).toBeInTheDocument();
    for (const name of [
      'Decisions and semantic priority',
      'Typed table, column and expression inspector',
      'Draft recovery, source and comparison',
      'Exact validation and registered simulation',
      'Independent review and authorized version',
      'Pinned execution inspection',
    ])
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Select rules' })[0] as HTMLElement);
    const grid = screen.getByRole('grid', { name: 'Decision rules in semantic priority: Reroute allowed' });
    expect(within(grid).getByText('1 / r1')).toBeInTheDocument();
    expect(within(grid).getByText('2 / r2')).toBeInTheDocument();
    expect(button('Move rule earlier: r1')).toBeDisabled();
    await user.click(button('Move rule later: r1'));
    expect(editor.snapshot().model?.decisions[0]?.rules.map((rule) => rule.id)).toEqual(['r2', 'r1']);
    await user.click(button('Undo edit'));
    expect(editor.snapshot().model?.decisions[0]?.rules.map((rule) => rule.id)).toEqual(['r1', 'r2']);
    await user.click(button('Redo edit'));
    expect(editor.snapshot().model?.decisions[0]?.rules.map((rule) => rule.id)).toEqual(['r2', 'r1']);
    await user.click(button('Remove rule: r1'));
    expect(editor.snapshot().model?.decisions[0]?.rules.map((rule) => rule.id)).toEqual(['r2']);
  });

  test('a rule form opens in the inspector, edits a typed field and applies the validated edit', async () => {
    const user = userEvent.setup();
    const editor = decisionEditor();
    render(<DecisionAuthoring editor={editor} />);
    await user.click(screen.getAllByRole('button', { name: 'Select rules' })[0] as HTMLElement);
    await user.click(button('Edit every rule field: r1'));
    expect(editor.snapshot().proposal?.kind).toBe('rule');
    expect(screen.getByText(/Entered form revision/)).toBeInTheDocument();
    const id = screen.getByRole('textbox', { name: 'Decisions / 1 / Rules / 1 / ID' });
    expect(id).toHaveAttribute('readonly');
    await user.click(button('Apply complete validated edit'));
    expect(editor.snapshot().proposal).toBeNull();
    await user.click(button('Duplicate rule with a fresh identity: r1'));
    expect((editor.snapshot().proposal!.value as { id: string }).id).not.toBe('r1');
    await user.click(screen.getAllByRole('button', { name: 'Add Decisions / 1 / Rules / 1 / Conditions' })[0] as HTMLElement);
    expect((editor.snapshot().proposal!.value as { when: unknown[] }).when).toHaveLength(3);
  });

  test('table order, display sort, new table and new rule forms, inputs, context and repair', async () => {
    const user = userEvent.setup();
    const editor = decisionEditor();
    render(<DecisionAuthoring editor={editor} density="compact" />);
    const ids = () => editor.snapshot().model?.decisions.map((table) => table.id);
    expect(ids()).toEqual(['reroute-allowed', 'service-window', 'recovery-route']);
    // The order section holds the table actions. Querying inside it keeps accessible-name work to its buttons: jsdom
    // resolves every button's labels by scanning the whole document, which costs seconds once the model repair form is open.
    const order = () => screen.getByRole('heading', { level: 2, name: 'Decisions and semantic priority' }).closest('section') as HTMLElement;
    expect(within(order()).getAllByRole('button', { name: 'Move earlier' })[0]).toBeDisabled();
    await user.click(within(order()).getAllByRole('button', { name: 'Move later' })[0] as HTMLElement);
    expect(ids()?.[0]).toBe('service-window');
    await user.click(within(order()).getAllByRole('button', { name: 'Configure complete table' })[0] as HTMLElement);
    expect(editor.snapshot().proposal?.kind).toBe('table');
    await user.click(button('Prepare new table'));
    expect(editor.snapshot().proposal?.value).toMatchObject({ hitPolicy: 'UNIQUE', rules: [] });
    await user.click(button('Prepare new rule'));
    expect(editor.snapshot().proposal?.kind).toBe('rule');
    await user.click(button('Edit global input declarations'));
    expect(editor.snapshot().proposal?.kind).toBe('inputs');
    await user.click(button('Edit explicit recorded-time zone'));
    expect(editor.snapshot().proposal?.kind).toBe('context');
    await user.click(button('Prepare complete model repair'));
    expect(editor.snapshot().proposal?.kind).toBe('model');
    act(() => editor.layout({ ...editor.snapshot().presentation, displaySort: 'name' }));
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Recovery route',
      'Reroute allowed',
      'Service date window',
      'Service date window',
    ]);
    await user.click(within(order()).getAllByRole('button', { name: 'Remove with dependency validation' })[0] as HTMLElement);
  });

  test('keyboard undo and redo stay outside text fields; Escape cancels', async () => {
    const user = userEvent.setup();
    const editor = decisionEditor();
    const cancel = vi.spyOn(editor, 'cancel');
    render(<DecisionAuthoring editor={editor} />);
    await user.click(screen.getAllByRole('button', { name: 'Move later' })[0] as HTMLElement);
    await user.keyboard('{Control>}z{/Control}');
    expect(editor.snapshot().model?.decisions[0]?.id).toBe('reroute-allowed');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(editor.snapshot().model?.decisions[0]?.id).toBe('service-window');
    await user.click(screen.getByRole('textbox', { name: 'Registered scenario ID' }));
    await user.keyboard('{Control>}z{/Control}');
    expect(editor.snapshot().model?.decisions[0]?.id).toBe('service-window');
    await user.click(screen.getAllByRole('button', { name: 'Move later' })[0] as HTMLElement);
    await user.keyboard('{Escape}');
    expect(cancel).toHaveBeenCalled();
  });

  test('export hands the exact text to the host; an import that is not JSON stays in the field', async () => {
    const user = userEvent.setup();
    const editor = decisionEditor();
    const onExport = vi.fn();
    render(<DecisionAuthoring editor={editor} onExport={onExport} />);
    await user.click(button('Export exact canonical model'));
    expect(onExport).toHaveBeenCalledWith(editor.exportModel());
    expect(screen.getByRole('textbox', { name: 'Exact export, use the system text menu' })).toHaveAttribute('readonly');
    await user.type(screen.getByRole('textbox', { name: 'Complete supported canonical JSON' }), 'not json');
    await user.click(button('Prepare supported import, without activation'));
    expect(editor.snapshot().raw.import).toBe('not json');
    expect(editor.snapshot().proposal).toBeNull();
    act(() => editor.raw('import', editor.exportModel()));
    await user.click(button('Prepare supported import, without activation'));
    expect(editor.snapshot().proposal?.kind).toBe('model');
  });

  test('validation, simulation, governance and inspection go through the host ports and show their receipts', async () => {
    const user = userEvent.setup();
    const { ports: p, calls } = ports();
    const editor = decisionEditor(p);
    render(<DecisionAuthoring editor={editor} />);
    await user.click(button('Validate this exact target with the owning service'));
    await tick();
    expect(screen.getByText(/Validation validation.synthetic \/ valid true/)).toBeInTheDocument();
    act(() => {
      editor.raw('scenarioId', 'scenario.synthetic');
      editor.raw('scenarioVersion', '1');
      editor.raw('scenarioHash', 'a'.repeat(64));
      editor.raw('facts', '{"declaredValue":1}');
    });
    await user.click(button('Run this registered simulation'));
    await tick();
    expect(screen.getByText(/SIMULATED \/ simulation.synthetic \/ passed/)).toBeInTheDocument();
    expect(screen.getByText('1. Decision reroute-allowed / matched / Matched rules r2')).toBeInTheDocument();
    await user.click(button('Reveal simulated rule r2'));
    expect(editor.snapshot().selectedRule).toBe('r2');
    act(() => editor.raw('facts', '{broken'));
    await user.click(button('Run this registered simulation'));
    await user.click(screen.getByRole('button', { name: /Explicit independent review verdict/ }));
    await user.click(screen.getByRole('option', { name: 'Approve exact target' }));
    expect(editor.snapshot().raw.verdict).toBe('approve');
    await user.click(button('Prepare review'));
    await tick();
    expect(calls).toContain('prepare:review');
    expect(screen.getByText(/review \/ prepared.synthetic.1/)).toBeInTheDocument();
    expect(button('Revalidate and submit this exact prepared action')).toBeEnabled();
    await user.click(button('Revalidate and submit this exact prepared action'));
    act(() => editor.cancel());
    act(() => editor.raw('execution', 'execution.synthetic'));
    await user.click(button('Read original authorized execution'));
    await tick();
    expect(screen.getByText(/execution.synthetic \/ release.synthetic/)).toBeInTheDocument();
    expect(calls).toEqual(expect.arrayContaining(['validate', 'simulate', 'inspect']));
  });

  test('status lines name a pending request, a held error and an operation', async () => {
    const rows = new Map<string, string>();
    const editor = decisionEditor({
      storage: {
        getItem: async (key: string) => rows.get(key) ?? null,
        setItem: async (key: string, value: string) => void rows.set(key, value),
        removeItem: async (key: string) => void rows.delete(key),
      },
      save: async (input: { operationId: string; binding: unknown }) => ({ status: 'unknown', operationId: input.operationId, binding: input.binding }) as never,
      lookup: async () => new Promise(() => {}),
    } as never);
    render(<DecisionAuthoring editor={editor} />);
    act(() => editor.apply('order', [{ kind: 'order', field: 'decisions', ids: ['service-window', 'reroute-allowed', 'recovery-route'] }]));
    await act(() => editor.save());
    expect(screen.getByText(/Operation unknown/)).toBeInTheDocument();
    act(() => void editor.lookup());
    expect(screen.getByText('Request pending: lookup')).toBeInTheDocument();
  });

  test('a refused action shows the held error and diagnostics reveal their table', async () => {
    const user = userEvent.setup();
    const editor = decisionEditor();
    render(<DecisionAuthoring editor={editor} />);
    act(() => void editor.importModel('{"schema":"x"}'));
    await user.click(screen.getAllByRole('button', { name: 'Reveal the owning rule or table' })[0] as HTMLElement);
    await act(() => editor.save());
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('The action remains held.');
  });

  test('draft recovery and the current server model: read, compare, keep local or use current', async () => {
    const user = userEvent.setup();
    const rows = new Map<string, string>();
    const storage = {
      getItem: async (key: string) => rows.get(key) ?? null,
      setItem: async (key: string, value: string) => void rows.set(key, value),
      removeItem: async (key: string) => void rows.delete(key),
    };
    const base = decisionContext();
    const model = { ...base.model, context: { ...base.model.context, zone: 'Asia/Amman' }, revision: base.model.revision + 1 };
    const newer = { ...base, model, serverRevision: model.revision };
    const editor = decisionEditor({ storage, current: async () => newer } as never);
    render(<DecisionAuthoring editor={editor} />);
    act(() => editor.raw('facts', '{"entered":1}'));
    await tick();
    const resumed = decisionEditor({ storage, current: async () => newer } as never);
    const view = render(<DecisionAuthoring editor={resumed} />);
    await user.click(within(view.container).getByRole('button', { name: 'Read protected draft' }));
    await tick();
    await user.click(within(view.container).getByRole('button', { name: 'Restore matching draft and entered form' }));
    expect(resumed.snapshot().raw.facts).toBe('{"entered":1}');
    await user.click(within(view.container).getByRole('button', { name: 'Read current content and rights' }));
    await tick();
    expect(within(view.container).getByText('Changed: Decision context')).toBeInTheDocument();
    await user.click(within(view.container).getByRole('button', { name: 'Use reviewed current model' }));
    expect(resumed.snapshot().model?.context.zone).toBe('Asia/Amman');
  });

  test('read-only rights disable every edit', () => {
    render(<DecisionAuthoring editor={decisionEditor({}, ['inspect'])} />);
    expect(screen.getAllByRole('button', { name: 'Move later' })[0]).toBeDisabled();
    expect(button('Prepare new table')).toBeDisabled();
    expect(button('Save draft')).toBeDisabled();
  });

  test('Arabic: the catalog words, a labels override, the English fallback and right to left', () => {
    const { container } = render(
      <I18nProvider locale="ar" messages={arabicDecisionMessages}>
        <DecisionAuthoring editor={decisionEditor()} labels={{ save: 'حفظ' }} />
      </I18nProvider>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('تأليف القرارات');
    expect(screen.getByRole('heading', { level: 2, name: 'القرارات والأولوية الدلالية' })).toBeInTheDocument();
    expect(button('حفظ')).toBeInTheDocument();
    expect(button('Undo edit')).toBeInTheDocument();
    expect(container.querySelector('[dir="rtl"]')).not.toBeNull();
  });
});
