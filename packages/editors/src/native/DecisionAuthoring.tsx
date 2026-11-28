import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import type { DecisionAuthoringLabels, DecisionAuthoringProps } from '@moabualruz/rice-ui-editors/contracts';
import { Button, columnHelper, DataTable, Select, TextField, useTheme } from '@moabualruz/rice-ui-native';
import { type ReactNode, useEffect, useMemo, useSyncExternalStore } from 'react';
import { BackHandler, Keyboard, Text, useWindowDimensions, View } from 'react-native';

import {
  changeText,
  type DecisionEditorApi,
  DecisionPanes,
  type DecisionSectionId,
  type DecisionTable,
  decisionArrayEntry,
  decisionDiffChanges,
  decisionRuleActions,
  decisionSections,
  displayedTables,
  governanceActions,
  governanceRequest,
  moveTable,
  prepareImport,
  proposalPath,
  ruleCells,
  runSimulation,
  traceLines,
} from '../decision/index.js';
import { nativeDeviceClass } from '../shared/device-class.js';
import { DecisionFields } from './DecisionFields.js';

// DecisionAuthoring on iOS and Android: the same six sections, actions and forms as the web renderer over one
// DecisionEditor. On a phone (shortest side under 600) one section shows at a time behind a section picker; opening a
// form moves to the inspector and a reveal moves back to the order section (DecisionPanes). The hardware Back closes the
// keyboard, then returns to the order section, then clears a rule selection. Tablets show every section. The rules of the
// selected table are in the kit DataTable inside a bounded viewport; while a touch is inside it the host's scroll view
// may yield (onGestureOwnership). The root takes its direction from the I18nProvider.

type Labels = DecisionAuthoringLabels;

export function DecisionAuthoring({ editor, density = 'comfortable', onExport, onGestureOwnership, labels }: DecisionAuthoringProps) {
  const t = useTheme();
  const l = useLabels('decisionAuthoring', labels);
  const direction = useI18n().direction ?? 'inherit';
  const dimensions = useWindowDimensions();
  const phone = nativeDeviceClass(dimensions) === 'phone';
  const state = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const panes = useMemo(() => new DecisionPanes(editor), [editor]);
  const view = useSyncExternalStore(panes.subscribe, panes.snapshot, panes.snapshot);
  useEffect(() => () => panes.dispose(), [panes]);
  useEffect(() => () => onGestureOwnership?.(false), [onGestureOwnership]);
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (Keyboard.isVisible()) {
        Keyboard.dismiss();
        return true;
      }
      if (phone && panes.back()) return true;
      const s = editor.snapshot();
      if (s.selectedRule) {
        editor.select(s.selectedTable);
        return true;
      }
      return false;
    });
    return () => handler.remove();
  }, [editor, panes, phone]);

  const gap = density === 'compact' ? t.sp3 : t.sp5;
  const text = { color: t.fg2, fontSize: t.fs1 } as const;
  const status = { color: t.fg, fontSize: t.fs1 } as const;
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: t.sp3 } as const;
  const model = state.model;
  if (!model) {
    return (
      <Text role="status" style={[status, { direction }]}>
        {l.unavailable}
      </Text>
    );
  }
  const editable = editor.allowed('edit');
  const raw = state.raw;
  const table = model.decisions.find((entry) => entry.id === state.selectedTable);
  const proposal = state.proposal;
  const mint = (kind: 'table' | 'rule' | 'output') => editor.mintId(kind);
  const field = (key: string, label: string, multiline = false) => (
    <TextField key={key} label={label} value={raw[key] ?? ''} multiline={multiline} onChangeText={(value) => editor.raw(key, value)} />
  );
  const button = (label: string, onPress: () => void, disabled = false, variant: 'default' | 'primary' | 'danger' = 'default') => (
    <Button key={label} variant={variant} disabled={disabled} onPress={onPress}>
      {label}
    </Button>
  );
  const shown = (id: DecisionSectionId) => !phone || view.pane === id;
  const section = (id: DecisionSectionId, content: ReactNode) => (
    <View
      key={id}
      testID={`decision-section-${id}`}
      style={{ display: shown(id) ? 'flex' : 'none', gap: t.sp4, paddingVertical: t.sp4, borderTopWidth: 1, borderColor: t.border }}
      accessibilityElementsHidden={!shown(id)}
      importantForAccessibility={shown(id) ? 'auto' : 'no-hide-descendants'}
    >
      <Text role="heading" style={{ color: t.fg, fontSize: t.fs3, fontWeight: '600' }}>
        {l[id]}
      </Text>
      {content}
    </View>
  );
  const own = (active: boolean) => onGestureOwnership?.(active);
  const viewport = Math.round(Math.min(720, Math.max(320, dimensions.height * 0.6)));

  return (
    <View
      testID="decision-authoring"
      style={{ direction, gap, width: '100%', maxWidth: dimensions.width >= 1000 && dimensions.fontScale <= 1.3 ? 1160 : undefined, alignSelf: 'center' }}
    >
      <Text role="heading" style={{ color: t.fg, fontSize: t.fs4, fontWeight: '700' }}>
        {l.title}
      </Text>
      <Text style={text}>
        {formatMessage(l.modelLine, {
          model: model.modelId,
          revision: model.revision,
          configuration: state.context?.configurationRevision ?? '',
          status: state.context?.capability.status ?? '',
          storage: state.storage,
        })}
      </Text>
      <Text style={text}>
        {model.profile.id} / {model.evaluator.id} {model.evaluator.version} / {state.semanticHash}
      </Text>
      <View style={row}>
        {button(l.undo, () => editor.undo(), !editable || !state.canUndo)}
        {button(l.redo, () => editor.redo(), !editable || !state.canRedo)}
        {button(l.undoDisplay, () => editor.undoLayout(), !editable)}
        {button(l.redoDisplay, () => editor.redoLayout(), !editable)}
        {button(l.save, () => void editor.save(), !editor.allowed('save'), 'primary')}
        {button(l.lookup, () => void editor.lookup(), !state.operation || !['pending', 'unknown'].includes(state.operation.status))}
        {button(l.cancel, () => editor.cancel())}
      </View>
      {state.busy ? (
        <Text role="status" accessibilityLiveRegion="polite" style={status}>
          {formatMessage(l.pending, { action: state.busy })}
        </Text>
      ) : null}
      {state.error ? (
        <Text role="alert" style={status}>
          {l.held} / {state.error}
        </Text>
      ) : null}
      {state.operation ? (
        <Text role="status" style={status}>
          {formatMessage(l.operation, { status: state.operation.status, id: state.operation.operationId, revision: state.operation.binding.modelRevision })}
        </Text>
      ) : null}
      {phone ? (
        <Select
          label={l.sectionPicker}
          items={decisionSections.map((id) => ({ id, label: l[id] }))}
          selectedKey={view.pane}
          onSelectionChange={(next) => {
            Keyboard.dismiss();
            panes.pane(next as DecisionSectionId);
          }}
        />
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
            <View key={item.id} style={{ gap: t.sp3, padding: t.sp4, borderRadius: t.rMd, backgroundColor: t.surface2 }}>
              <Text role="heading" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
                {item.name}
              </Text>
              <Text style={text}>
                {formatMessage(l.tableLine, {
                  id: item.id,
                  policy: (l as Record<string, string>)[`choice.${item.hitPolicy}`] ?? item.hitPolicy,
                  position: model.decisions.findIndex((entry) => entry.id === item.id) + 1,
                  requires: item.requires.join(', '),
                })}
              </Text>
              <View style={row}>
                {button(l.selectRules, () => editor.select(item.id))}
                {button(
                  l.configureTable,
                  () => {
                    editor.select(item.id);
                    editor.propose({ kind: 'table', tableId: item.id, value: item });
                  },
                  !editable,
                )}
                {button(l.moveEarlier, () => moveTable(editor, model, item.id, -1), !editable || model.decisions[0]?.id === item.id)}
                {button(l.moveLater, () => moveTable(editor, model, item.id, 1), !editable || model.decisions.at(-1)?.id === item.id)}
                {button(l.removeTable, () => editor.apply('Remove table', [{ kind: 'table.delete', id: item.id }]), !editable, 'danger')}
              </View>
            </View>
          ))}
          {button(l.newTable, () => editor.propose({ kind: 'table', value: decisionArrayEntry(['decisions'], mint) }), !editable)}
          {table ? (
            <>
              <Text role="heading" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
                {table.name}
              </Text>
              {table.hitPolicy === 'FIRST' ? <Text style={text}>{l.firstPolicy}</Text> : null}
              <View style={{ height: viewport, width: '100%' }} onTouchStart={() => own(true)} onTouchEnd={() => own(false)} onTouchCancel={() => own(false)}>
                <RuleTable table={table} l={l} />
              </View>
              <RuleActions editor={editor} table={table} l={l} />
              {button(l.newRule, () => editor.propose({ kind: 'rule', tableId: table.id, value: decisionArrayEntry(['rules'], mint) }), !editable)}
            </>
          ) : null}
        </>,
      )}
      {section(
        'inspector',
        <>
          <View style={row}>
            {button(l.editInputs, () => editor.propose({ kind: 'inputs', value: model.inputs }), !editable)}
            {button(l.editContext, () => editor.propose({ kind: 'context', value: model.context }), !editable)}
            {button(l.repairModel, () => editor.propose({ kind: 'model', value: model }), !editable)}
          </View>
          {proposal ? (
            <>
              <Text style={text}>{formatMessage(l.formRevision, { revision: proposal.revision, kind: proposal.kind })}</Text>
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
              {button(l.applyProposal, () => editor.applyProposal(), !editable, 'primary')}
            </>
          ) : (
            <Text style={text}>{l.chooseForm}</Text>
          )}
          {state.diagnostics.map((item, index) => (
            <View key={`${item.code}-${item.path.join('.')}-${item.ruleId ?? item.decisionId ?? ''}`} style={{ gap: t.sp2 }}>
              <Text role="alert" style={status}>
                {item.path.join(' / ')} / {item.code} / {item.message}
              </Text>
              {button(`${l.reveal} ${index + 1}`, () => editor.select(item.decisionId ?? null, item.ruleId ?? null))}
            </View>
          ))}
        </>,
      )}
      {section(
        'recovery',
        <>
          <View style={row}>
            {button(l.readDraft, () => void editor.recover())}
            {button(l.restoreDraft, () => editor.restoreRecovery(), !state.recovery || state.storage === 'conflict' || !editable)}
            {button(l.readCurrent, () => void editor.refreshCurrent())}
          </View>
          {state.current ? (
            <>
              {decisionDiffChanges(editor.diff(state.current.model), l).map((change) => (
                <Text key={`${change.kind}-${change.field}`} style={text}>
                  {changeText(change, l)}
                </Text>
              ))}
              <View style={row}>
                {button(l.keepLocal, () => editor.resolveCurrent(true), state.current.capability.status !== 'current')}
                {button(l.useCurrent, () => editor.resolveCurrent(false), state.current.capability.status !== 'current')}
              </View>
            </>
          ) : null}
          {field('import', l.importText, true)}
          <View style={row}>
            {button(l.prepareImport, () => prepareImport(editor, raw.import ?? ''), !editable || !raw.import)}
            {button(l.exportModel, () => {
              const exported = editor.exportModel();
              editor.raw('export', exported);
              onExport?.(exported);
            })}
          </View>
          {raw.export ? <TextField label={l.exportText} value={raw.export} multiline isDisabled /> : null}
          <Text style={text}>
            {l.sources}: {state.sources.map((source) => `${source.resource} ${source.revision}`).join('; ')}
          </Text>
        </>,
      )}
      {section(
        'simulation',
        <>
          {button(l.validate, () => void editor.validate(), !editor.allowed('validate'))}
          {state.validation ? (
            <Text role="status" style={status}>
              {formatMessage(l.validation, { reference: state.validation.reference, valid: String(state.validation.valid), hash: state.validation.binding.semanticHash })}
            </Text>
          ) : null}
          {field('scenarioId', l.scenarioId)}
          {field('scenarioVersion', l.scenarioVersion)}
          {field('scenarioHash', l.scenarioHash)}
          {field('facts', l.facts, true)}
          {button(l.simulate, () => runSimulation(editor, raw), !editor.allowed('simulate'))}
          {state.simulation ? (
            <>
              <Text role="status" style={status}>
                {formatMessage(l.simulated, { reference: state.simulation.reference, status: state.simulation.status, hash: state.simulation.binding.semanticHash })}
              </Text>
              {traceLines(state.simulation.trace, l).map((line, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: trace lines are positional and never reorder
                <Text key={index} style={text}>
                  {line}
                </Text>
              ))}
              <View style={row}>
                {state.simulation.trace.map((event) =>
                  button(formatMessage(l.revealSimulated, { rule: event.ruleId ?? event.decisionId }), () => editor.select(event.decisionId, event.ruleId ?? null)),
                )}
              </View>
            </>
          ) : null}
        </>,
      )}
      {section(
        'governance',
        <>
          <Text style={text}>{l.governanceNote}</Text>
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
            onSelectionChange={(key) => editor.raw('verdict', key)}
          />
          <View style={row}>
            {governanceActions.map((action) => button(l[`prepare.${action}`], () => void editor.prepareGovernance(governanceRequest(raw, action)), !editor.allowed(action)))}
          </View>
          {state.preparation ? (
            <>
              <Text role="status" style={status}>
                {formatMessage(l.preparation, {
                  action: state.preparation.action,
                  reference: state.preparation.reference,
                  hash: state.preparation.binding.semanticHash,
                  independence: state.preparation.independence.reference,
                })}
                {state.preparation.impact ? ` / ${state.preparation.impact.summary}` : ''}
              </Text>
              {button(l.commit, () => void editor.commitGovernance(), !!state.busy, 'primary')}
            </>
          ) : null}
        </>,
      )}
      {section(
        'inspection',
        <>
          {field('execution', l.executionRef)}
          {button(l.inspect, () => void editor.inspect(raw.execution ?? ''), !editor.allowed('inspect'))}
          {state.inspection ? (
            <>
              <Text role="status" style={status}>
                {formatMessage(l.inspected, {
                  execution: state.inspection.executionRef,
                  release: state.inspection.releaseRef,
                  revision: state.inspection.model.revision,
                  hash: state.inspection.semanticHash,
                  observed: state.inspection.observedAt,
                  source: state.inspection.source,
                })}
              </Text>
              {traceLines(state.inspection.trace, l).map((line, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: trace lines are positional and never reorder
                <Text key={index} style={text}>
                  {line}
                </Text>
              ))}
            </>
          ) : null}
        </>,
      )}
    </View>
  );
}

interface RuleRow {
  readonly id: string;
  readonly rule: string;
  readonly cells: readonly string[];
}

/** The rules of one table in semantic priority in the kit DataTable (FlashList rows). */
function RuleTable({ table, l }: { table: DecisionTable; l: Labels }) {
  const h = columnHelper<RuleRow>();
  const headers = ruleCells(table, table.rules[0] ?? { id: '', when: [], then: [] }, l);
  const rows: RuleRow[] = table.rules.map((rule, index) => {
    const cells = ruleCells(table, rule, l);
    return { id: rule.id, rule: `${index + 1} / ${rule.id}`, cells: [...cells.inputs, ...cells.outputs] };
  });
  const columns = h.columns([
    h.accessor('rule', { header: l.rulePriority }),
    ...[...headers.inputHeaders, ...headers.outputHeaders].map((header, index) => h.accessor((row) => row.cells[index] ?? '', { id: `cell-${index}`, header })),
  ]);
  return <DataTable<RuleRow> accessibilityLabel={`${l.rules}: ${table.name}`} emptyLabel={l.noRules} data={rows} columns={columns} getRowId={(row) => row.id} />;
}

/** Each rule's explicit actions, named with the rule so a screen reader hears which rule they act on. */
function RuleActions({ editor, table, l }: { editor: DecisionEditorApi; table: DecisionTable; l: Labels }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.sp3 }}>
      {table.rules.map((rule, index) => (
        <View key={rule.id} accessibilityLabel={`${index + 1} / ${rule.id}`} style={{ gap: t.sp2 }}>
          <Text style={{ color: t.fg, fontSize: t.fs1 }}>
            {index + 1} / {rule.id}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>
            {decisionRuleActions(editor, table, index, l).map((action) => (
              <Button
                key={action.id}
                variant={action.id === 'remove' ? 'danger' : 'default'}
                disabled={action.disabledReason !== null}
                accessibilityLabel={`${action.label}: ${rule.id}`}
                accessibilityHint={action.disabledReason ?? undefined}
                onPress={action.run}
              >
                {action.label}
              </Button>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
