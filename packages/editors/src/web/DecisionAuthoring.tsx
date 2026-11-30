import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { decision } from '@moabualruz/rice-ui-editors';
import type { DecisionAuthoringLabels, DecisionAuthoringProps } from '@moabualruz/rice-ui-editors/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { ActionButton, columnHelper, DataTable, Select, TextArea, TextField } from '@moabualruz/rice-ui-web';
import * as stylex from '@stylexjs/stylex';
import { type KeyboardEvent, type ReactNode, useRef, useSyncExternalStore } from 'react';
import type { DecisionEditorApi, DecisionRule, DecisionSectionId, DecisionTable } from '../decision/index.js';
import { CompactSectionNav } from './CompactSectionNav.js';
import { DecisionFields } from './DecisionFields.js';

// The headless helpers come from the package root, which the web bundle keeps external (one copy for every renderer).
const {
  changeText,
  decisionArrayEntry,
  decisionDiffChanges,
  decisionRuleActions,
  displayedTables,
  governanceActions,
  governanceRequest: governanceRequestOf,
  moveTable,
  prepareImport,
  proposalPath,
  ruleCells,
  runSimulation,
  traceLines,
} = decision;

// DecisionAuthoring on the web: the decision editor's six sections (order, inspector, recovery, simulation, governance,
// inspection) over one DecisionEditor, with the rules of the selected table in the kit DataTable. Every action is a
// button with its own name; reordering is explicit (no drag). Ctrl or Cmd+Z undoes and Shift adds redo inside the
// editor, outside text fields; Escape cancels the observed request. Words come from useLabels('decisionAuthoring').

const s = stylex.create({
  root: { display: 'grid', gap: t.sp6, color: t.fg, fontFamily: t.fontBody, minWidth: 0 },
  compact: { gap: t.sp4 },
  title: { margin: 0, fontSize: t.fs4, lineHeight: t.lhTight },
  heading: { margin: 0, fontSize: t.fs3, lineHeight: t.lhSnug },
  subheading: { margin: 0, fontSize: t.fs2, lineHeight: t.lhSnug },
  text: { margin: 0, color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
  status: { margin: 0, color: t.fg, fontSize: t.fs1, overflowWrap: 'anywhere' },
  section: { display: 'grid', gap: t.sp4, paddingBlock: t.sp4, borderBlockStartWidth: 1, borderBlockStartStyle: 'solid', borderBlockStartColor: t.border, minWidth: 0 },
  record: { display: 'grid', gap: t.sp3, padding: t.sp4, borderRadius: t.rMd, backgroundColor: t.surface2, minWidth: 0 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: t.sp3, alignItems: 'center' },
  list: { margin: 0, paddingInlineStart: t.sp5, display: 'grid', gap: t.sp2, color: t.fg2, fontSize: t.fs1 },
  rulesScroll: { overflowX: 'auto', minInlineSize: 0 },
});

type Labels = DecisionAuthoringLabels;

export function DecisionAuthoring({ editor, density = 'comfortable', onExport, labels }: DecisionAuthoringProps) {
  const l = useLabels('decisionAuthoring', labels);
  const state = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const scope = useRef<HTMLDivElement>(null);
  const model = state.model;
  if (!model) {
    return (
      <p role="status" {...stylex.props(s.status)}>
        {l.unavailable}
      </p>
    );
  }
  const editable = editor.allowed('edit');
  const raw = state.raw;
  const table = model.decisions.find((entry) => entry.id === state.selectedTable);
  const proposal = state.proposal;
  const mint = (kind: 'table' | 'rule' | 'output') => editor.mintId(kind);
  const field = (key: string, label: string, multiline = false) =>
    multiline ? (
      <TextArea label={label} value={raw[key] ?? ''} onChange={(value) => editor.raw(key, value)} />
    ) : (
      <TextField label={label} value={raw[key] ?? ''} onChange={(value) => editor.raw(key, value)} />
    );
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (event.defaultPrevented || event.nativeEvent.isComposing || target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) editor.redo();
      else editor.undo();
    } else if (event.key === 'Escape') editor.cancel();
  };
  const section = (id: DecisionSectionId, content: ReactNode, region?: string) => (
    <section key={id} aria-label={region ?? l[id]} data-section={id} {...stylex.props(s.section)}>
      <h2 {...stylex.props(s.heading)}>{l[id]}</h2>
      {content}
    </section>
  );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the editor scope owns undo and redo keys for its controls; every action is also a button
    <div ref={scope} onKeyDown={keys} {...stylex.props(s.root, density === 'compact' && s.compact)}>
      <CompactSectionNav scope={scope} label={l.sections} />
      <h1 {...stylex.props(s.title)}>{l.title}</h1>
      <p {...stylex.props(s.text)}>
        {formatMessage(l.modelLine, {
          model: model.modelId,
          revision: model.revision,
          configuration: state.context?.configurationRevision ?? '',
          status: state.context?.capability.status ?? '',
          storage: state.storage,
        })}
      </p>
      <p {...stylex.props(s.text)}>
        {model.profile.id} / {model.evaluator.id} {model.evaluator.version} / {state.semanticHash}
      </p>
      <div {...stylex.props(s.actions)}>
        <ActionButton isDisabled={!editable || !state.canUndo} onPress={() => editor.undo()}>
          {l.undo}
        </ActionButton>
        <ActionButton isDisabled={!editable || !state.canRedo} onPress={() => editor.redo()}>
          {l.redo}
        </ActionButton>
        <ActionButton isDisabled={!editable} onPress={() => editor.undoLayout()}>
          {l.undoDisplay}
        </ActionButton>
        <ActionButton isDisabled={!editable} onPress={() => editor.redoLayout()}>
          {l.redoDisplay}
        </ActionButton>
        <ActionButton variant="primary" isDisabled={!editor.allowed('save')} onPress={() => void editor.save()}>
          {l.save}
        </ActionButton>
        <ActionButton isDisabled={!state.operation || !['pending', 'unknown'].includes(state.operation.status)} onPress={() => void editor.lookup()}>
          {l.lookup}
        </ActionButton>
        <ActionButton onPress={() => editor.cancel()}>{l.cancel}</ActionButton>
      </div>
      {state.busy ? (
        <p role="status" {...stylex.props(s.status)}>
          {formatMessage(l.pending, { action: state.busy })}
        </p>
      ) : null}
      {state.error ? (
        <p role="alert" {...stylex.props(s.status)}>
          {l.held} / {state.error}
        </p>
      ) : null}
      {state.operation ? (
        <p role="status" {...stylex.props(s.status)}>
          {formatMessage(l.operation, { status: state.operation.status, id: state.operation.operationId, revision: state.operation.binding.modelRevision })}
        </p>
      ) : null}
      {section(
        'order',
        <>
          <Select
            label={l.displaySort}
            items={[
              { id: 'semantic', label: l.sortSemantic },
              { id: 'name', label: l.sortName },
            ]}
            selectedKey={state.presentation.displaySort}
            isDisabled={!editable}
            onSelectionChange={(key) => editor.layout({ ...state.presentation, displaySort: key === 'name' ? 'name' : 'semantic' })}
          />
          {displayedTables(model, state.presentation.displaySort).map((item) => (
            <div key={item.id} {...stylex.props(s.record)}>
              <h3 {...stylex.props(s.subheading)}>{item.name}</h3>
              <p {...stylex.props(s.text)}>
                {formatMessage(l.tableLine, {
                  id: item.id,
                  policy: (l as Record<string, string>)[`choice.${item.hitPolicy}`] ?? item.hitPolicy,
                  position: model.decisions.findIndex((entry) => entry.id === item.id) + 1,
                  requires: item.requires.join(', '),
                })}
              </p>
              <div {...stylex.props(s.actions)}>
                <ActionButton onPress={() => editor.select(item.id)}>{l.selectRules}</ActionButton>
                <ActionButton
                  isDisabled={!editable}
                  onPress={() => {
                    editor.select(item.id);
                    editor.propose({ kind: 'table', tableId: item.id, value: item });
                  }}
                >
                  {l.configureTable}
                </ActionButton>
                <ActionButton isDisabled={!editable || model.decisions[0]?.id === item.id} onPress={() => moveTable(editor, model, item.id, -1)}>
                  {l.moveEarlier}
                </ActionButton>
                <ActionButton isDisabled={!editable || model.decisions.at(-1)?.id === item.id} onPress={() => moveTable(editor, model, item.id, 1)}>
                  {l.moveLater}
                </ActionButton>
                <ActionButton variant="danger" isDisabled={!editable} onPress={() => editor.apply('Remove table', [{ kind: 'table.delete', id: item.id }])}>
                  {l.removeTable}
                </ActionButton>
              </div>
            </div>
          ))}
          <ActionButton isDisabled={!editable} onPress={() => editor.propose({ kind: 'table', value: decisionArrayEntry(['decisions'], mint) })}>
            {l.newTable}
          </ActionButton>
          {table ? (
            <>
              <h3 {...stylex.props(s.subheading)}>{table.name}</h3>
              {table.hitPolicy === 'FIRST' ? <p {...stylex.props(s.text)}>{l.firstPolicy}</p> : null}
              <RuleTable editor={editor} table={table} l={l} />
              <ActionButton isDisabled={!editable} onPress={() => editor.propose({ kind: 'rule', tableId: table.id, value: decisionArrayEntry(['rules'], mint) })}>
                {l.newRule}
              </ActionButton>
            </>
          ) : null}
        </>,
        l.orderRegion,
      )}
      {section(
        'inspector',
        <>
          <div {...stylex.props(s.actions)}>
            <ActionButton isDisabled={!editable} onPress={() => editor.propose({ kind: 'inputs', value: model.inputs })}>
              {l.editInputs}
            </ActionButton>
            <ActionButton isDisabled={!editable} onPress={() => editor.propose({ kind: 'context', value: model.context })}>
              {l.editContext}
            </ActionButton>
            <ActionButton isDisabled={!editable} onPress={() => editor.propose({ kind: 'model', value: model })}>
              {l.repairModel}
            </ActionButton>
          </div>
          {proposal ? (
            <>
              <p {...stylex.props(s.text)}>{formatMessage(l.formRevision, { revision: proposal.revision, kind: proposal.kind })}</p>
              <DecisionFields
                value={proposal.value}
                onChange={(value) => editor.patchProposal(value)}
                mint={mint}
                path={proposalPath(state)}
                readonly={!editable}
                variables={model.inputs.map((input) => input.name)}
                catalogue={state.context?.catalogue}
                l={l}
              />
              <ActionButton variant="primary" isDisabled={!editable} onPress={() => editor.applyProposal()}>
                {l.applyProposal}
              </ActionButton>
            </>
          ) : (
            <p {...stylex.props(s.text)}>{l.chooseForm}</p>
          )}
          {state.diagnostics.map((item) => (
            <div key={`${item.code}-${item.path.join('.')}-${item.ruleId ?? item.decisionId ?? ''}`} {...stylex.props(s.actions)}>
              <p role="alert" {...stylex.props(s.status)}>
                {item.path.join(' / ')} / {item.code} / {item.message}
              </p>
              <ActionButton onPress={() => editor.select(item.decisionId ?? null, item.ruleId ?? null)}>{l.reveal}</ActionButton>
            </div>
          ))}
        </>,
        l.inspectorRegion,
      )}
      {section(
        'recovery',
        <>
          <div {...stylex.props(s.actions)}>
            <ActionButton onPress={() => void editor.recover()}>{l.readDraft}</ActionButton>
            <ActionButton isDisabled={!state.recovery || state.storage === 'conflict' || !editable} onPress={() => editor.restoreRecovery()}>
              {l.restoreDraft}
            </ActionButton>
            <ActionButton onPress={() => void editor.refreshCurrent()}>{l.readCurrent}</ActionButton>
          </div>
          {state.current ? (
            <>
              <ul {...stylex.props(s.list)}>
                {decisionDiffChanges(editor.diff(state.current.model), l).map((change) => (
                  <li key={`${change.kind}-${change.field}`}>{changeText(change, l)}</li>
                ))}
              </ul>
              <div {...stylex.props(s.actions)}>
                <ActionButton isDisabled={state.current.capability.status !== 'current'} onPress={() => editor.resolveCurrent(true)}>
                  {l.keepLocal}
                </ActionButton>
                <ActionButton isDisabled={state.current.capability.status !== 'current'} onPress={() => editor.resolveCurrent(false)}>
                  {l.useCurrent}
                </ActionButton>
              </div>
            </>
          ) : null}
          {field('import', l.importText, true)}
          <div {...stylex.props(s.actions)}>
            <ActionButton isDisabled={!editable || !raw.import} onPress={() => prepareImport(editor, raw.import ?? '')}>
              {l.prepareImport}
            </ActionButton>
            <ActionButton
              onPress={() => {
                const text = editor.exportModel();
                editor.raw('export', text);
                onExport?.(text);
              }}
            >
              {l.exportModel}
            </ActionButton>
          </div>
          {raw.export ? <TextArea label={l.exportText} value={raw.export} isReadOnly /> : null}
          <p {...stylex.props(s.text)}>
            {l.sources}: {state.sources.map((source) => `${source.resource} ${source.revision}`).join('; ')}
          </p>
        </>,
      )}
      {section(
        'simulation',
        <>
          <ActionButton isDisabled={!editor.allowed('validate')} onPress={() => void editor.validate()}>
            {l.validate}
          </ActionButton>
          {state.validation ? (
            <p role="status" {...stylex.props(s.status)}>
              {formatMessage(l.validation, { reference: state.validation.reference, valid: String(state.validation.valid), hash: state.validation.binding.semanticHash })}
            </p>
          ) : null}
          {field('scenarioId', l.scenarioId)}
          {field('scenarioVersion', l.scenarioVersion)}
          {field('scenarioHash', l.scenarioHash)}
          {field('facts', l.facts, true)}
          <ActionButton isDisabled={!editor.allowed('simulate')} onPress={() => runSimulation(editor, raw)}>
            {l.simulate}
          </ActionButton>
          {state.simulation ? (
            <>
              <p role="status" {...stylex.props(s.status)}>
                {formatMessage(l.simulated, { reference: state.simulation.reference, status: state.simulation.status, hash: state.simulation.binding.semanticHash })}
              </p>
              <ol {...stylex.props(s.list)}>
                {traceLines(state.simulation.trace, l).map((line, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: trace lines are positional and never reorder
                  <li key={index}>{line}</li>
                ))}
              </ol>
              <div {...stylex.props(s.actions)}>
                {state.simulation.trace.map((event, index) => (
                  <ActionButton key={`${event.decisionId}-${event.ruleId ?? index}`} onPress={() => editor.select(event.decisionId, event.ruleId ?? null)}>
                    {formatMessage(l.revealSimulated, { rule: event.ruleId ?? event.decisionId })}
                  </ActionButton>
                ))}
              </div>
            </>
          ) : null}
        </>,
      )}
      {section(
        'governance',
        <>
          <p {...stylex.props(s.text)}>{l.governanceNote}</p>
          {field('releaseRef', l.releaseRef)}
          {field('reviewRef', l.reviewRef)}
          {field('impactRef', l.impactRef)}
          {field('effectivityFrom', l.effectivityFrom)}
          {field('effectivityUntil', l.effectivityUntil)}
          {field('reason', l.reason)}
          <Select
            label={l.verdict}
            items={[
              { id: 'approve', label: l.approve },
              { id: 'reject', label: l.reject },
            ]}
            selectedKey={raw.verdict || null}
            onSelectionChange={(key) => editor.raw('verdict', String(key))}
          />
          <div {...stylex.props(s.actions)}>
            {governanceActions.map((action) => (
              <ActionButton key={action} isDisabled={!editor.allowed(action)} onPress={() => void editor.prepareGovernance(governanceRequestOf(raw, action))}>
                {l[`prepare.${action}`]}
              </ActionButton>
            ))}
          </div>
          {state.preparation ? (
            <>
              <p role="status" {...stylex.props(s.status)}>
                {formatMessage(l.preparation, {
                  action: state.preparation.action,
                  reference: state.preparation.reference,
                  hash: state.preparation.binding.semanticHash,
                  independence: state.preparation.independence.reference,
                })}
                {state.preparation.impact ? ` / ${state.preparation.impact.summary}` : ''}
              </p>
              <ActionButton variant="primary" isDisabled={!!state.busy} onPress={() => void editor.commitGovernance()}>
                {l.commit}
              </ActionButton>
            </>
          ) : null}
        </>,
      )}
      {section(
        'inspection',
        <>
          {field('execution', l.executionRef)}
          <ActionButton isDisabled={!editor.allowed('inspect')} onPress={() => void editor.inspect(raw.execution ?? '')}>
            {l.inspect}
          </ActionButton>
          {state.inspection ? (
            <>
              <p role="status" {...stylex.props(s.status)}>
                {formatMessage(l.inspected, {
                  execution: state.inspection.executionRef,
                  release: state.inspection.releaseRef,
                  revision: state.inspection.model.revision,
                  hash: state.inspection.semanticHash,
                  observed: state.inspection.observedAt,
                  source: state.inspection.source,
                })}
              </p>
              <ol {...stylex.props(s.list)}>
                {traceLines(state.inspection.trace, l).map((line, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: trace lines are positional and never reorder
                  <li key={index}>{line}</li>
                ))}
              </ol>
            </>
          ) : null}
        </>,
      )}
    </div>
  );
}

interface RuleRow {
  readonly rule: DecisionRule;
  readonly priority: number;
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
}

/** The rules of one table in semantic priority, each row with its explicit actions. Display sort never changes it. */
function RuleTable({ editor, table, l }: { editor: DecisionEditorApi; table: DecisionTable; l: Labels }) {
  const h = columnHelper<RuleRow>();
  const headers = ruleCells(table, table.rules[0] ?? { id: '', when: [], then: [] }, l);
  const rows: RuleRow[] = table.rules.map((rule, index) => ({ rule, priority: index + 1, ...ruleCells(table, rule, l) }));
  const columns = h.columns([
    h.accessor((row) => `${row.priority} / ${row.rule.id}`, { id: 'rule', header: l.rulePriority }),
    ...headers.inputHeaders.map((header, index) => h.accessor((row) => row.inputs[index] ?? '', { id: `input-${index}`, header })),
    ...headers.outputHeaders.map((header, index) => h.accessor((row) => row.outputs[index] ?? '', { id: `output-${index}`, header })),
    h.display({
      id: 'actions',
      header: l.ruleActions,
      enableSorting: false,
      cell: ({ row }) => (
        <span {...stylex.props(s.actions)}>
          {decisionRuleActions(editor, table, row.original.priority - 1, l).map((action) => (
            <ActionButton
              key={action.id}
              small
              variant={action.id === 'remove' ? 'danger' : 'default'}
              isDisabled={action.disabledReason !== null}
              aria-label={`${action.label}: ${row.original.rule.id}`}
              onPress={action.run}
            >
              {action.label}
            </ActionButton>
          ))}
        </span>
      ),
    }),
  ]);
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: the named region needs a keyboard stop for horizontal scrolling
    <section {...stylex.props(s.rulesScroll)} aria-label={l.rules} tabIndex={0}>
      <DataTable<RuleRow> aria-label={`${l.rules}: ${table.name}`} data={rows} columns={columns} getRowId={(row) => row.rule.id} empty={l.noRules} />
    </section>
  );
}
