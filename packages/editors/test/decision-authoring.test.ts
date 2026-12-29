// The headless view model of the decision renderers (src/decision/authoring.ts), plus the expression form and phone
// pane cases moved from the core port (AirFVR decision-authoring-wave1).

import { type DecisionModel, validateDecisionModel } from '@moabualruz/rice-flow-model';
import { defaultDecisionAuthoringLabels as en, formatMessage } from '@moabualruz/rice-ui-core/i18n';
import { describe, expect, test } from 'vitest';

import {
  changeText,
  choiceLabel,
  DecisionPanes,
  decisionDiffChanges,
  decisionRuleActions,
  decisionSections,
  describeFields,
  displayedTables,
  fieldLabel,
  formatDecisionValue,
  governanceRequest,
  moveEntry,
  moveTable,
  prepareImport,
  proposalPath,
  ruleCells,
  runSimulation,
  setField,
  traceLines,
} from '../src/decision/authoring.ts';
import { applyDecisionIntents, semanticIds } from '../src/decision/commands.ts';
import { decisionDiscriminator, decisionScalar, decisionTests } from '../src/decision/values.ts';
import { nativeDeviceClass } from '../src/shared/device-class.ts';
import { decisionContext, decisionEditor } from './decisionFixture.ts';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe('expression forms', () => {
  test('exact values, supported tests, defaults and explicit dependency repairs', () => {
    expect(decisionScalar('-', true)).toBe('-');
    expect(decisionScalar('-7', true)).toBe(-7);
    expect(decisionScalar('9007199254740993', true)).toBe('9007199254740993');
    expect(decisionDiscriminator({ type: 'integer', value: 3 }, 'type', 'null')).toEqual({ type: 'null' });
    expect(decisionDiscriminator({ type: 'string', value: 'x' }, 'type', 'fact')).toEqual({ type: 'fact', input: '' });
    expect(decisionDiscriminator({ kind: 'hold' }, 'kind', 'default')).toEqual({ kind: 'default', then: [{ output: '', value: { type: 'null' } }] });
    for (const op of decisionTests) expect((decisionDiscriminator({ op: 'any' }, 'op', op) as { op: string }).op).toBe(op);
    const seed = clone(decisionContext().model) as DecisionModel;
    const base = seed.decisions.find((table) => !seed.decisions.some((other) => other.requires.includes(table.id))) as DecisionModel['decisions'][number];
    const dependent = {
      id: 'dependent.synthetic',
      name: 'Dependent synthetic',
      hitPolicy: 'FIRST' as const,
      inputs: [{ name: 'previousPermit', decision: base.id, output: base.outputs[0]?.id as string }],
      outputs: [{ id: 'result', type: 'boolean' as const }],
      rules: [
        {
          id: 'rule.synthetic',
          when: [{ input: 'previousPermit', test: { op: 'any' as const } }],
          then: [{ output: 'result', value: { type: 'boolean' as const, value: false } }],
        },
      ],
      noMatch: { kind: 'hold' as const },
      requires: [base.id],
    };
    seed.decisions.push(dependent as never);
    expect(validateDecisionModel(seed).status).toBe('valid');
    const used = semanticIds(seed);
    expect(applyDecisionIntents(seed, [{ kind: 'table.delete', id: base.id }], used, seed.revision).status).toBe('invalid');
    const fixed = { ...dependent, inputs: ['riskBand'], requires: [], rules: [{ ...dependent.rules[0], when: [{ input: 'riskBand', test: { op: 'any' } }] }] };
    expect(
      applyDecisionIntents(
        seed,
        [
          { kind: 'table.replace', id: dependent.id, table: fixed as never },
          { kind: 'table.delete', id: base.id },
        ],
        used,
        seed.revision,
      ).status,
    ).toBe('valid');
  });
});

describe('phone panes', () => {
  test('device classes and the section order', () => {
    expect(
      [
        { width: 375, height: 667 },
        { width: 932, height: 430 },
        { width: 412, height: 915 },
      ].map(nativeDeviceClass),
    ).toEqual(['phone', 'phone', 'phone']);
    expect(
      [
        { width: 744, height: 1133 },
        { width: 1133, height: 744 },
        { width: 800, height: 1280 },
        { width: 600, height: 960 },
      ].map(nativeDeviceClass),
    ).toEqual(['tablet', 'tablet', 'tablet', 'tablet']);
    expect(decisionSections).toEqual(['order', 'inspector', 'recovery', 'simulation', 'governance', 'inspection']);
  });

  test('panes follow opened forms and reveals without changing model, selection or draft state', () => {
    const editor = decisionEditor();
    const panes = new DecisionPanes(editor);
    const table = editor.snapshot().model?.decisions[0] as DecisionModel['decisions'][number];
    const seen: string[] = [];
    panes.subscribe(() => seen.push(panes.snapshot().pane));
    expect(panes.snapshot().pane).toBe('order');
    expect(panes.back()).toBe(false);
    const hash = editor.snapshot().semanticHash;
    editor.select(table.id);
    editor.propose({ kind: 'table', tableId: table.id, value: table });
    expect(panes.snapshot().pane).toBe('inspector');
    editor.patchProposal({ ...table, name: 'entered' });
    expect(panes.snapshot().pane).toBe('inspector');
    editor.select(table.id, table.rules[0]?.id ?? null);
    expect(panes.snapshot().pane).toBe('order');
    panes.pane('governance');
    panes.pane('governance');
    expect(panes.back()).toBe(true);
    expect(panes.snapshot().pane).toBe('order');
    expect(editor.snapshot().semanticHash).toBe(hash);
    expect((editor.snapshot().proposal!.value as { name: string }).name).toBe('entered');
    expect(seen).toEqual(['inspector', 'order', 'governance', 'order']);
    const unsubscribe = panes.subscribe(() => {});
    unsubscribe();
    panes.dispose();
    editor.propose({ kind: 'inputs', value: editor.snapshot().model?.inputs });
    expect(panes.snapshot().pane).toBe('order');
  });
});

describe('readouts', () => {
  test('the comparison names every structural change in English or the given words', () => {
    const editor = decisionEditor();
    const base = editor.snapshot().model as DecisionModel;
    const zone = editor.diff({ ...clone(base), context: { ...base.context, zone: 'Asia/Amman' } });
    expect(decisionDiffChanges(zone, en).map((change) => change.field)).toEqual(['Decision context', 'Decision semantic hash']);
    const arabic = { ...en, diffContext: 'سياق القرار' };
    expect(decisionDiffChanges(zone, arabic).map((change) => change.kind)).toEqual(['changed', 'changed']);
    expect(decisionDiffChanges(zone, arabic)[0]?.field).toBe('سياق القرار');
    expect(decisionDiffChanges(null, en)).toEqual([]);
    const all = {
      beforeHash: 'a',
      afterHash: 'a',
      added: ['t1'],
      removed: ['t2'],
      changed: ['t3'],
      semanticOrder: true,
      profileChanged: true,
      evaluatorChanged: true,
      inputsChanged: true,
      contextChanged: false,
    };
    const changes = decisionDiffChanges(all, en);
    expect(changes.map((change) => changeText(change, en))).toEqual([
      'Added: Decision table t1',
      'Removed: Decision table t2',
      'Changed: Decision table t3',
      'Changed: Decision table order',
      'Changed: Decision profile',
      'Changed: Decision evaluator',
      'Changed: Decision inputs',
    ]);
    expect(changeText({ field: 'h', kind: 'changed', before: 'a', after: 'b' }, en)).toBe('Changed: h (a / b)');
  });

  test('values keep their type in the words', () => {
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    expect(formatDecisionValue(undefined, en)).toBe('Not set');
    expect(formatDecisionValue(null, en)).toBe('Null');
    expect(formatDecisionValue('x', en)).toBe('Text: x');
    expect(formatDecisionValue(2, en)).toBe('Number: 2');
    expect(formatDecisionValue(true, en)).toBe('Boolean: true');
    expect(formatDecisionValue(Symbol.for('s'), en)).toBe('Symbol(s)');
    expect(formatDecisionValue([1, 'a'], en)).toBe('List (2): Number: 1; Text: a');
    expect(formatDecisionValue(circular, en)).toBe('Object (2): a: Number: 1; self: Circular reference');
    expect(traceLines([{ decisionId: 'd', state: 's', matchedRuleIds: [], reasons: [] }], en)).toEqual(['1. Decision d / s']);
  });

  test('rule cells read each input and result column', () => {
    const table = decisionContext().model.decisions[2] as DecisionModel['decisions'][number];
    const cells = ruleCells(table, table.rules[0] as never, en);
    expect(cells.inputHeaders).toEqual(['rerouteAllowed', 'riskBand', 'handoverAt', 'serviceDate']);
    expect(cells.outputHeaders[0]).toBe('outcome / Listed choice');
    expect(cells.inputs[0]).toBe('Object (2): op: Text: eq; value: Object (2): type: Text: boolean; value: Boolean: true');
  });
});

describe('actions and forms', () => {
  test('rule actions reorder, duplicate, remove and explain why they are unavailable', () => {
    const editor = decisionEditor();
    const table = () => editor.snapshot().model?.decisions[0] as DecisionModel['decisions'][number];
    expect(decisionRuleActions(editor, table(), 9, en)).toEqual([]);
    const first = decisionRuleActions(editor, table(), 0, en);
    expect(first.map((action) => [action.id, action.disabledReason])).toEqual([
      ['edit', null],
      ['earlier', en.ruleFirst],
      ['later', null],
      ['duplicate', null],
      ['remove', null],
    ]);
    first[1]?.run();
    first[2]?.run();
    expect(table().rules.map((rule) => rule.id)).toEqual(['r2', 'r1']);
    expect(decisionRuleActions(editor, table(), 1, en)[2]?.disabledReason).toBe(en.ruleLast);
    decisionRuleActions(editor, table(), 1, en)[3]?.run();
    expect(editor.snapshot().proposal?.kind).toBe('rule');
    decisionRuleActions(editor, table(), 1, en)[0]?.run();
    expect(editor.snapshot().selectedRule).toBe('r1');
    const locked = decisionEditor({}, ['inspect']);
    expect(decisionRuleActions(locked, locked.snapshot().model?.decisions[0] as never, 0, en)[3]?.disabledReason).toBe(en.editLocked);
  });

  test('table order, display order and form paths', () => {
    const editor = decisionEditor();
    const model = () => editor.snapshot().model as DecisionModel;
    expect(displayedTables(model(), 'name').map((table) => table.name)).toEqual(['Recovery route', 'Reroute allowed', 'Service date window']);
    moveTable(editor, model(), 'reroute-allowed', -1);
    moveTable(editor, model(), 'missing', 1);
    moveTable(editor, model(), 'reroute-allowed', 1);
    expect(model().decisions[0]?.id).toBe('service-window');
    expect(proposalPath(editor.snapshot())).toEqual([]);
    const table = model().decisions[1] as DecisionModel['decisions'][number];
    editor.propose({ kind: 'table', tableId: table.id, value: table });
    expect(proposalPath(editor.snapshot())).toEqual(['decisions', 1]);
    editor.propose({ kind: 'rule', tableId: table.id, ruleId: table.rules[1]?.id, value: table.rules[1] });
    expect(proposalPath(editor.snapshot())).toEqual(['decisions', 1, 'rules', 1]);
    editor.propose({ kind: 'inputs', value: model().inputs });
    expect(proposalPath(editor.snapshot())).toEqual(['inputs']);
    editor.propose({ kind: 'context', value: model().context });
    expect(proposalPath(editor.snapshot())).toEqual(['context']);
    editor.propose({ kind: 'model', value: model() });
    expect(proposalPath(editor.snapshot())).toEqual([]);
  });

  test('field descriptors filter by the catalogue and keep identity fixed', () => {
    const catalogue = { hitPolicies: ['UNIQUE' as const], tests: ['any', 'eq'], types: ['string' as const] };
    const table = describeFields({ id: 't', hitPolicy: 'FIRST', name: 'n' }, ['decisions', 0], en, catalogue);
    expect(table[0]).toMatchObject({ kind: 'nested', key: 'id', fixed: true });
    expect(table[1]).toMatchObject({ kind: 'choice', key: 'hitPolicy', fixed: false });
    expect(table[1]?.kind === 'choice' && table[1].options.map((option) => option.label)).toEqual([
      'Single matching rule',
      'First matching rule (unsupported by current catalogue)',
    ]);
    const value = describeFields({ type: 'string', value: 'x' }, ['then', 0, 'value'], en, catalogue);
    expect(value[0]?.kind === 'choice' && value[0].options.map((option) => option.value)).toEqual(['string', 'null']);
    expect(describeFields({ type: 'string', value: 'x' }, ['v'], en, undefined, true)[0]?.kind === 'choice').toBe(true);
    const output = describeFields({ output: 'o', value: { type: 'null' } }, ['then', 0], en);
    expect(output[1]).toMatchObject({ kind: 'nested', allowFact: true });
    expect(fieldLabel(['decisions', 0, 'hitPolicy', 'unknownKey'], en)).toBe('Decisions / 1 / Match policy / unknownKey');
    expect(choiceLabel('UNIQUE', en)).toBe('Single matching rule');
    expect(choiceLabel('other', en)).toBe('other');
  });

  test('setField keeps the unknown-value outcome with required, moveEntry stays in range', () => {
    expect(setField({ factPath: 'p', required: false }, 'required', true)).toEqual({ factPath: 'p', required: true, unknown: 'hold' });
    expect(setField({ factPath: 'p', required: true, unknown: 'deny' }, 'required', false)).toEqual({ factPath: 'p', required: false });
    expect(setField({ a: 1 }, 'a', 2)).toEqual({ a: 2 });
    expect(moveEntry([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveEntry([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });

  test('governance requests, imports and simulation input', () => {
    expect(governanceRequest({ verdict: 'approve', releaseRef: 'r', effectivityFrom: 'f' }, 'publish')).toEqual({
      action: 'publish',
      verdict: 'approve',
      releaseRef: 'r',
      reviewRef: null,
      impactRef: null,
      effectivity: { from: 'f', until: null },
      reason: '',
    });
    expect(governanceRequest({ verdict: 'maybe', effectivityUntil: 'u' }, 'review')).toMatchObject({ verdict: null, effectivity: null });
    const editor = decisionEditor();
    prepareImport(editor, '{');
    expect(editor.snapshot().raw.import).toBe('{');
    prepareImport(editor, editor.exportModel());
    expect(editor.snapshot().proposal?.kind).toBe('model');
    let cancelled = 0;
    let simulated: unknown;
    const fake = {
      cancel: () => cancelled++,
      simulate: async (facts: unknown) => {
        simulated = facts;
      },
    } as never;
    runSimulation(fake, { facts: '{' });
    runSimulation(fake, {});
    expect(cancelled).toBe(1);
    expect(simulated).toEqual({});
    expect(formatMessage(en.addEntry, { field: 'Rules' })).toBe('Add Rules');
  });
});

test('panes follow a form opened between cleanup and resubscription', () => {
  const editor = decisionEditor();
  const panes = new DecisionPanes(editor);
  const stop = panes.subscribe(() => {});
  stop();
  panes.dispose();
  editor.propose({ kind: 'inputs', value: editor.snapshot().model?.inputs });
  expect(panes.snapshot().pane).toBe('order');
  const reconnect = panes.subscribe(() => {});
  expect(panes.snapshot().pane).toBe('inspector');
  reconnect();
});
