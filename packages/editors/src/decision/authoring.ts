// Headless view model of the decision authoring renderers: the sections, the phone pane state, the rule actions, the
// field form descriptors and the readout text. Both the web and the native DecisionAuthoring read it, so the two
// platforms offer the same actions with the same rules. Words come from DecisionAuthoringLabels (English defaults in
// @moabualruz/rice-ui-core/i18n); nothing here renders.
import { type DecisionAuthoringLabels, formatMessage } from '@moabualruz/rice-ui-core/i18n';
import type { DecisionEditor } from './controller.js';
import type { DecisionContext, DecisionModel, DecisionSnapshot, DecisionTable, GovernanceAction, GovernanceInput } from './types.js';
import { decisionChoices, decisionNumeric } from './values.js';

/** The editor's sections in render order. Native phones show one at a time; the id is also its heading word. */
export const decisionSections = ['order', 'inspector', 'recovery', 'simulation', 'governance', 'inspection'] as const;
export type DecisionSectionId = (typeof decisionSections)[number];
export const governanceActions = ['request-review', 'review', 'publish', 'activate', 'rollback'] as const satisfies readonly GovernanceAction[];

type Labels = DecisionAuthoringLabels;
/** The public surface of a DecisionEditor: what a renderer drives (structural, so a copy of the class from another build fits). */
export type DecisionEditorApi = Pick<DecisionEditor, keyof DecisionEditor>;
type Path = readonly (string | number)[];
const selection = (s: Pick<DecisionSnapshot, 'selectedTable' | 'selectedRule'>) => JSON.stringify([s.selectedTable, s.selectedRule]);

/**
 * DecisionPanes is the one-section-at-a-time state of a phone: it never edits, saves or authorizes. A newly opened form
 * (table, rule, inputs, context, repair or restored draft) moves to the inspector that holds it; a selection change from
 * a reveal moves to the order section that shows it. Back returns to the order section before the host handles it.
 */
export class DecisionPanes {
  #pane: DecisionSectionId = 'order';
  #snapshot = Object.freeze({ pane: this.#pane });
  readonly #listeners = new Set<() => void>();
  readonly #unsubscribe: () => void;
  #proposal: unknown;
  #selection: string;
  constructor(readonly editor: Pick<DecisionEditorApi, 'snapshot' | 'subscribe'>) {
    const s = editor.snapshot();
    this.#proposal = s.proposal;
    this.#selection = selection(s);
    this.#unsubscribe = editor.subscribe(() => this.#follow());
  }
  snapshot = () => this.#snapshot;
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  pane(pane: DecisionSectionId) {
    if (pane === this.#pane) return;
    this.#pane = pane;
    this.#snapshot = Object.freeze({ pane });
    for (const listener of this.#listeners) listener();
  }
  back() {
    if (this.#pane === 'order') return false;
    this.pane('order');
    return true;
  }
  #follow() {
    const s = this.editor.snapshot();
    const next = selection(s);
    const opened = !!s.proposal && s.proposal !== this.#proposal;
    const moved = next !== this.#selection;
    this.#proposal = s.proposal;
    this.#selection = next;
    if (opened) this.pane('inspector');
    else if (moved) this.pane('order');
  }
  dispose() {
    this.#unsubscribe();
    this.#listeners.clear();
  }
}

export type DecisionRule = DecisionTable['rules'][number];
export interface DecisionRuleAction {
  readonly id: 'edit' | 'earlier' | 'later' | 'duplicate' | 'remove';
  readonly label: string;
  /** Why the action is unavailable; null when it is available. */
  readonly disabledReason: string | null;
  readonly run: () => void;
}

/** One rule's explicit, non-drag actions in semantic priority, shared by the web and native rule tables. */
export function decisionRuleActions(editor: DecisionEditorApi, table: DecisionTable, index: number, l: Labels): readonly DecisionRuleAction[] {
  const rule = table.rules[index];
  if (!rule) return [];
  const editable = editor.allowed('edit');
  const locked = editable ? null : l.editLocked;
  const move = (delta: number) => {
    const ids = table.rules.map((entry) => entry.id);
    const at = index + delta;
    if (at < 0 || at >= ids.length) return;
    [ids[index], ids[at]] = [ids[at] as string, ids[index] as string];
    editor.apply('Explicit rule priority', [{ kind: 'order', tableId: table.id, field: 'rules', ids }]);
  };
  return [
    {
      id: 'edit',
      label: l.editRule,
      disabledReason: null,
      run: () => {
        editor.select(table.id, rule.id);
        editor.propose({ kind: 'rule', tableId: table.id, ruleId: rule.id, value: rule });
      },
    },
    { id: 'earlier', label: l.moveRuleEarlier, disabledReason: locked ?? (index === 0 ? l.ruleFirst : null), run: () => move(-1) },
    { id: 'later', label: l.moveRuleLater, disabledReason: locked ?? (index === table.rules.length - 1 ? l.ruleLast : null), run: () => move(1) },
    {
      id: 'duplicate',
      label: l.duplicateRule,
      disabledReason: locked,
      run: () => editor.propose({ kind: 'rule', tableId: table.id, value: { ...rule, id: editor.mintId('rule') } }),
    },
    { id: 'remove', label: l.removeRule, disabledReason: locked, run: () => editor.apply('Remove rule', [{ kind: 'rule.delete', tableId: table.id, id: rule.id }]) },
  ];
}

/** The decisions in display order: the display sort never changes semantic order. */
export function displayedTables(model: DecisionModel, sort: 'semantic' | 'name'): readonly DecisionTable[] {
  return sort === 'name' ? [...model.decisions].sort((left, right) => left.name.localeCompare(right.name)) : model.decisions;
}

/** Swap a table with its neighbour in semantic order. */
export function moveTable(editor: DecisionEditorApi, model: DecisionModel, id: string, delta: number) {
  const ids = model.decisions.map((table) => table.id);
  const index = ids.indexOf(id);
  const at = index + delta;
  if (index < 0 || at < 0 || at >= ids.length) return;
  [ids[index], ids[at]] = [ids[at] as string, ids[index] as string];
  editor.apply('Explicit decision order', [{ kind: 'order', field: 'decisions', ids }]);
}

/** The form path of the open proposal, so field labels and new entries match the model location. */
export function proposalPath(s: Pick<DecisionSnapshot, 'model' | 'proposal'>): Path {
  const { model, proposal } = s;
  if (!model || !proposal) return [];
  const tableIndex = model.decisions.findIndex((table) => table.id === proposal.tableId);
  if (proposal.kind === 'table') return ['decisions', tableIndex];
  if (proposal.kind === 'rule') return ['decisions', tableIndex, 'rules', Math.max(0, model.decisions[tableIndex]?.rules.findIndex((rule) => rule.id === proposal.ruleId) ?? 0)];
  if (proposal.kind === 'inputs') return ['inputs'];
  if (proposal.kind === 'context') return ['context'];
  return [];
}

/** The governance request from the raw form fields. */
export function governanceRequest(raw: Readonly<Record<string, string>>, action: GovernanceAction): GovernanceInput {
  return {
    action,
    verdict: raw.verdict === 'approve' || raw.verdict === 'reject' ? raw.verdict : null,
    releaseRef: raw.releaseRef || null,
    reviewRef: raw.reviewRef || null,
    impactRef: raw.impactRef || null,
    effectivity: raw.effectivityFrom ? { from: raw.effectivityFrom, until: raw.effectivityUntil || null } : null,
    reason: raw.reason ?? '',
  };
}

/** Parse the facts field and run the registered simulation; malformed facts cancel instead of guessing. */
export function runSimulation(editor: DecisionEditorApi, raw: Readonly<Record<string, string>>) {
  let facts: unknown;
  try {
    facts = JSON.parse(raw.facts ?? '{}');
  } catch {
    editor.cancel();
    return;
  }
  void editor.simulate(facts, { id: raw.scenarioId ?? '', version: raw.scenarioVersion ?? '', sha256: raw.scenarioHash ?? '' });
}

/** Prepare an import from the raw text; text that is not JSON stays in the field for the person to fix. */
export function prepareImport(editor: DecisionEditorApi, text: string) {
  try {
    editor.propose({ kind: 'model', value: JSON.parse(text) });
  } catch {
    editor.raw('import', text);
  }
}

const word = (l: Labels, key: string): string | undefined => (l as Record<string, string>)[key];
/** A field's words: its path with list positions counted from one, joined by " / ". */
export function fieldLabel(path: Path, l: Labels): string {
  return path.map((part) => (typeof part === 'number' ? String(part + 1) : (word(l, `field.${part}`) ?? part))).join(' / ');
}
/** A finite choice's words, or its canonical value. */
export function choiceLabel(value: string, l: Labels): string {
  return word(l, `choice.${value}`) ?? value;
}

const FIXED = ['schema', 'modelId', 'revision', 'baseRevision', 'semanticHash', 'profile', 'evaluator', 'clock'];
export type Catalogue = Pick<DecisionContext['catalogue'], 'hitPolicies' | 'tests' | 'types'>;
export type FieldDescriptor =
  | { readonly kind: 'choice'; readonly key: string; readonly path: Path; readonly fixed: boolean; readonly options: readonly { readonly value: string; readonly label: string }[] }
  | { readonly kind: 'nested'; readonly key: string; readonly path: Path; readonly fixed: boolean; readonly numeric: boolean; readonly allowFact: boolean };

/**
 * describeFields lists the fields of one object of a form: a finite choice (filtered by the current catalogue, with
 * unsupported current values kept and marked) or a nested value. Identity and pinned fields are fixed.
 */
export function describeFields(parent: Record<string, unknown>, path: Path, l: Labels, catalogue?: Catalogue, allowFactType = false): readonly FieldDescriptor[] {
  return Object.entries(parent).map(([key, entry]): FieldDescriptor => {
    const route = [...path, key];
    const fixed = key === 'id' || FIXED.includes(key);
    const all = decisionChoices(key, parent, route)?.filter((value) => key !== 'type' || value !== 'fact' || allowFactType) ?? null;
    if (all) {
      const supported: readonly string[] | undefined =
        key === 'op' ? catalogue?.tests : key === 'hitPolicy' ? catalogue?.hitPolicies : key === 'type' ? catalogue?.types : undefined;
      const known = (value: string) => !supported || value === 'null' || value === 'fact' || supported.includes(value);
      const options = all
        .filter((value) => known(value) || value === String(entry))
        .map((value) => ({ value, label: known(value) ? choiceLabel(value, l) : formatMessage(l.unsupported, { choice: choiceLabel(value, l) }) }));
      return { kind: 'choice', key, path: route, fixed, options };
    }
    const allowFact = key === 'value' && ('output' in parent || parent.op === 'eq' || parent.op === 'ne');
    return { kind: 'nested', key, path: route, fixed, numeric: decisionNumeric(key, parent), allowFact };
  });
}

/** Set one field of an object; a required declaration keeps an unknown-value outcome, an optional one drops it. */
export function setField(parent: Record<string, unknown>, key: string, value: unknown): Record<string, unknown> {
  const next = { ...parent, [key]: value };
  if (key === 'required' && 'factPath' in parent) {
    if (value) next.unknown = parent.unknown ?? 'hold';
    else delete next.unknown;
  }
  return next;
}

/** Move a list entry by one place; out of range returns the list unchanged. */
export function moveEntry<T>(list: readonly T[], index: number, delta: number): T[] {
  const next = [...list];
  const at = index + delta;
  if (at < 0 || at >= next.length) return next;
  [next[index], next[at]] = [next[at] as T, next[index] as T];
  return next;
}

export interface StructuralChange {
  readonly field: string;
  readonly kind: 'added' | 'removed' | 'changed';
  readonly before?: string;
  readonly after?: string;
}

/** The decision comparison as named structural changes. */
export function decisionDiffChanges(diff: ReturnType<DecisionEditorApi['diff']> | null, l: Labels): readonly StructuralChange[] {
  if (!diff) return [];
  const table = (id: string) => formatMessage(l.diffTable, { id });
  return [
    ...diff.added.map((id) => ({ field: table(id), kind: 'added' as const })),
    ...diff.removed.map((id) => ({ field: table(id), kind: 'removed' as const })),
    ...diff.changed.map((id) => ({ field: table(id), kind: 'changed' as const })),
    ...(diff.semanticOrder ? [{ field: l.diffOrder, kind: 'changed' as const }] : []),
    ...(diff.profileChanged ? [{ field: l.diffProfile, kind: 'changed' as const }] : []),
    ...(diff.evaluatorChanged ? [{ field: l.diffEvaluator, kind: 'changed' as const }] : []),
    ...(diff.inputsChanged ? [{ field: l.diffInputs, kind: 'changed' as const }] : []),
    ...(diff.contextChanged ? [{ field: l.diffContext, kind: 'changed' as const }] : []),
    ...(diff.beforeHash !== diff.afterHash ? [{ field: l.diffHash, kind: 'changed' as const, before: diff.beforeHash, after: diff.afterHash }] : []),
  ];
}

/** The words of one change. */
export function changeText(change: StructuralChange, l: Labels): string {
  const kind = change.kind === 'added' ? l.diffAdded : change.kind === 'removed' ? l.diffRemoved : l.diffChanged;
  return `${kind}: ${change.field}${change.before !== undefined ? ` (${change.before} / ${change.after})` : ''}`;
}

/** A type-preserving value summary for a rule cell or a readout. */
export function formatDecisionValue(value: unknown, l: Labels, seen = new WeakSet<object>()): string {
  if (value === undefined) return l.valueUnset;
  if (value === null) return l.valueNull;
  if (typeof value === 'string') return formatMessage(l.valueText, { value });
  if (typeof value === 'number' || typeof value === 'bigint') return formatMessage(l.valueNumber, { value: String(value) });
  if (typeof value === 'boolean') return formatMessage(l.valueBoolean, { value: String(value) });
  if (typeof value !== 'object') return String(value);
  if (seen.has(value)) return l.valueCircular;
  seen.add(value);
  const text = Array.isArray(value)
    ? formatMessage(l.valueList, { count: value.length, items: value.map((item) => formatDecisionValue(item, l, seen)).join('; ') })
    : formatMessage(l.valueObject, {
        count: Object.keys(value).length,
        items: Object.entries(value)
          .map(([key, item]) => `${key}: ${formatDecisionValue(item, l, seen)}`)
          .join('; '),
      });
  seen.delete(value);
  return text;
}

/** The lines of a simulation or inspection trace, in recorded order. */
export function traceLines(trace: NonNullable<DecisionSnapshot['simulation']>['trace'], l: Labels): readonly string[] {
  return trace.map(
    (step, index) =>
      formatMessage(l.traceStep, { position: index + 1, decision: step.decisionId, state: step.state }) +
      (step.matchedRuleIds.length ? ` / ${formatMessage(l.traceMatched, { rules: step.matchedRuleIds.join(', ') })}` : ''),
  );
}

/** The table and rule cells of the selected table: one text per input column and result column. */
export function ruleCells(table: DecisionTable, rule: DecisionRule, l: Labels) {
  const inputName = (column: DecisionTable['inputs'][number]) => (typeof column === 'string' ? column : column.name);
  return {
    inputs: table.inputs.map((column) => formatDecisionValue(rule.when.find((entry) => entry.input === inputName(column))?.test, l)),
    outputs: table.outputs.map((column) => formatDecisionValue(rule.then.find((entry) => entry.output === column.id)?.value, l)),
    inputHeaders: table.inputs.map(inputName),
    outputHeaders: table.outputs.map((column) => `${column.id} / ${choiceLabel(column.type, l)}`),
  };
}
