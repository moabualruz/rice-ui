import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { Button, Select, TextField, useTheme } from '@moabualruz/rice-ui-native';
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { BackHandler, Keyboard, Text, useWindowDimensions, View } from 'react-native';

import type { WorkflowAuthoringLabels, WorkflowAuthoringProps } from '../contracts/index.js';
import { nativeDeviceClass } from '../shared/device-class.js';
import { useImportPreview } from '../shared/useImportPreview.js';
import { constructForm, constructKinds } from '../workflow/forms.js';
import { type GestureMode, type NativePane, NativeWorkflowInteraction } from '../workflow/interaction.js';
import { constructName } from '../workflow/names.js';
import { type StructuralDiffChange, workflowDiffChanges, workflowInspectionRows, workflowTraceRows } from '../workflow/readouts.js';
import type { WorkflowModel, WorkflowNode } from '../workflow/types.js';
import { routeKey, routesFor } from '../workflow/validation.js';
import { PropertyFields } from './PropertyFields.js';
import { WorkflowCanvas } from './WorkflowCanvas.js';

const defaultTools = { constructKinds, constructForm, routesFor };
const PANES: readonly NativePane[] = ['canvas', 'outline', 'inspector', 'recovery', 'results'];
const paneWord = { canvas: 'paneCanvas', outline: 'paneOutline', inspector: 'paneInspector', recovery: 'paneRecovery', results: 'paneResults' } as const;
const orderIds = (node: WorkflowNode): readonly string[] | null =>
  node.kind === 'sequence'
    ? node.steps
    : node.kind === 'parallel'
      ? node.branches
      : node.kind === 'error-scope'
        ? node.contains
        : node.kind === 'exclusive-choice'
          ? node.branches.map((branch) => branch.id)
          : null;

/** The words of an interaction error code; an editor error code is shown as recorded. */
export function nativeErrorText(code: string, words: WorkflowAuthoringLabels) {
  return code === 'native.stale-proposal'
    ? words.staleProposal
    : code === 'native.storage-unavailable'
      ? words.storageUnavailable
      : code === 'native.authority-unavailable'
        ? words.draftUnavailable
        : words.actionFailed;
}

/** Whether the canvas, outline and inspector show together: a tablet at an ordinary text size. A phone shows one pane. */
export function sideBySide(window: { width: number; height: number; fontScale: number }) {
  return nativeDeviceClass(window) === 'tablet' && window.fontScale <= 1.3;
}

/** The complete native workflow authoring surface on phone and tablet, on the same editor document as the web. */
export function WorkflowAuthoring({
  editor,
  tools = defaultTools,
  onExport,
  density = 'comfortable',
  labels,
  fieldNames,
  choiceNames,
  constructNames,
  onGestureOwnership,
}: WorkflowAuthoringProps) {
  const t = useTheme();
  const words = useLabels('workflowAuthoring', labels);
  const direction = useI18n().direction ?? 'inherit';
  const window = useWindowDimensions();
  const interaction = useMemo(() => new NativeWorkflowInteraction(editor), [editor]);
  const snapshot = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const view = useSyncExternalStore(interaction.subscribe, interaction.snapshot, interaction.snapshot);
  const model = snapshot.model;
  const selected = model?.nodes.find((node) => node.id === snapshot.selected);
  const [kind, setKind] = useState<WorkflowNode['kind']>(tools.constructKinds.includes('action') ? 'action' : (tools.constructKinds[0] ?? 'action'));
  const [from, setFrom] = useState('');
  const [route, setRoute] = useState('');
  const [to, setTo] = useState('');
  const [repair, setRepair] = useState('');
  const [moveX, setMoveX] = useState('0');
  const [moveY, setMoveY] = useState('0');
  const [metadata, setMetadata] = useState<unknown>(null);
  const [sources, setSources] = useState<unknown>(snapshot.sources);
  const { importText, setImportText, preview, setPreview } = useImportPreview();
  const [scenario, setScenario] = useState('');
  const [facts, setFacts] = useState('{}');
  const [factsError, setFactsError] = useState(false);
  const [execution, setExecution] = useState('');
  const scope = snapshot.context?.scopeKey;
  useEffect(() => {
    void interaction.recoverInput();
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (Keyboard.isVisible()) {
        Keyboard.dismiss();
        return true;
      }
      return interaction.back();
    });
    return () => {
      back.remove();
      interaction.dispose();
    };
  }, [interaction]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: inputs reset only when the authored scope changes
  useEffect(() => {
    setMetadata(model ? { inputs: model.inputs, dependencies: model.dependencies } : null);
    setSources(snapshot.sources);
    setImportText('');
    setScenario('');
    setFacts('{}');
    setFactsError(false);
    setExecution('');
    setFrom('');
    setRoute('');
    setTo('');
    setRepair('');
  }, [scope]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the coordinates follow a new selection
  useEffect(() => {
    if (selected) {
      setMoveX(String(snapshot.presentation.positions[selected.id]?.x ?? 0));
      setMoveY(String(snapshot.presentation.positions[selected.id]?.y ?? 0));
    }
  }, [selected?.id]);
  // Input retained by the interaction (protected storage) comes back after the app was closed.
  useEffect(() => {
    const input = view.inputs;
    try {
      if (input.metadata !== undefined) setMetadata(JSON.parse(input.metadata));
      if (input.sources !== undefined) setSources(JSON.parse(input.sources));
    } catch {}
    if (input.import !== undefined) setImportText(input.import);
    if (input.scenario !== undefined) setScenario(input.scenario);
    if (input.facts !== undefined) setFacts(input.facts);
    if (input.execution !== undefined) setExecution(input.execution);
  }, [view.inputs, setImportText]);
  const gap = density === 'compact' ? t.sp3 : t.sp5;
  const text = { color: t.fg2, fontSize: t.fs1 } as const;
  const heading = (level: 1 | 2 | 3, children: ReactNode) => (
    <Text role="heading" aria-level={level} style={{ color: t.fg, fontSize: level === 1 ? t.fs4 : level === 2 ? t.fs3 : t.fs2, fontWeight: '600' }}>
      {children}
    </Text>
  );
  const changes = (list: readonly StructuralDiffChange[]) => {
    if (!list.length) return <Text style={text}>{words.noChanges}</Text>;
    const name = { added: words.changeAdded, removed: words.changeRemoved, changed: words.changeChanged };
    return list.map((change) => (
      <Text key={`${change.kind}:${change.field}`} style={text}>
        {name[change.kind]}: {change.field}
      </Text>
    ));
  };
  if (!model)
    return (
      <View style={{ direction, padding: gap }} testID="workflow-authoring">
        <Text role="alert" style={{ color: t.fg, fontSize: t.fs2 }}>
          {words.draftUnavailable}
        </Text>
      </View>
    );
  const editable = editor.allowed('edit');
  const x = moveX.trim() ? Number(moveX) : Number.NaN;
  const y = moveY.trim() ? Number(moveY) : Number.NaN;
  const wide = sideBySide(window);
  const options = model.nodes.map((node) => ({ id: node.id, label: `${snapshot.presentation.labels[node.id] ?? node.id} / ${constructName(node.kind, constructNames)}` }));
  const source = model.nodes.find((node) => node.id === from);
  const proposal = view.proposal;
  const proposalId = proposal?.node && typeof proposal.node === 'object' ? String(Reflect.get(proposal.node, 'id')) : '';
  const routesOf = (value: unknown) => {
    if (!value || typeof value !== 'object') return [];
    try {
      return tools.routesFor(value as WorkflowNode);
    } catch {
      return [];
    }
  };
  const fields = { words, fieldNames, choiceNames, readonly: !editable };
  const diff = (other: WorkflowModel) => changes(workflowDiffChanges(editor.diff(other), words));
  const diffTo = (other: WorkflowModel) => changes(workflowDiffChanges(editor.diffTo(other), words));
  const shown = (pane: NativePane) => (wide && (pane === 'canvas' || pane === 'outline' || pane === 'inspector')) || view.pane === pane;
  const section = (pane: NativePane, label: string, children: ReactNode) =>
    shown(pane) ? (
      <View
        key={pane}
        accessibilityLabel={label}
        testID={`workflow-pane-${pane}`}
        style={{ gap, padding: gap, backgroundColor: t.surface, borderRadius: t.rMd, borderWidth: 1, borderColor: t.border, flex: wide && window.width >= 1100 ? 1 : undefined }}
      >
        {children}
      </View>
    ) : null;
  const row = (children: ReactNode) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>{children}</View>;
  const order = selected ? orderIds(selected) : null;
  return (
    <View style={{ direction, gap }} testID="workflow-authoring">
      {heading(1, model.modelId)}
      <Text style={text}>{words.draftNote}</Text>
      {row(
        <>
          <Button disabled={!editable || !snapshot.canUndo} onPress={() => editor.undo()}>
            {words.undo}
          </Button>
          <Button disabled={!editable || !snapshot.canRedo} onPress={() => editor.redo()}>
            {words.redo}
          </Button>
          <Button disabled={!editable} onPress={() => editor.undoLayout()}>
            {words.undoLayout}
          </Button>
          <Button disabled={!editable} onPress={() => editor.redoLayout()}>
            {words.redoLayout}
          </Button>
          <Button variant="primary" disabled={!editor.allowed('save')} onPress={() => void editor.save()}>
            {words.save}
          </Button>
          <Button disabled={!snapshot.save || !['pending', 'unknown'].includes(snapshot.save.status)} onPress={() => void editor.lookupSave()}>
            {words.lookupSave}
          </Button>
          <Button disabled={!onExport} onPress={() => onExport?.(editor.exportPackage())}>
            {words.export}
          </Button>
          <Button variant="ghost" onPress={() => editor.cancel()}>
            {words.cancel}
          </Button>
        </>,
      )}
      <Text style={{ color: t.fg, fontSize: t.fs1 }} testID="workflow-status">
        {formatMessage(words.status, {
          revision: model.revision,
          base: snapshot.context?.serverRevision ?? '',
          capability: snapshot.context?.capability.status ?? '',
          draft: snapshot.draftStatus,
        })}
      </Text>
      {snapshot.error ? (
        <Text role="alert" style={{ color: t.danger, fontSize: t.fs1 }}>
          {snapshot.error}
        </Text>
      ) : null}
      {view.error ? (
        <Text role="alert" style={{ color: t.danger, fontSize: t.fs1 }}>
          {nativeErrorText(view.error, words)}
        </Text>
      ) : null}
      {snapshot.save ? (
        <Text role="status" style={{ color: t.fg, fontSize: t.fs1 }}>
          {snapshot.save.status === 'held' ? words.heldSave : formatMessage(words.saveStatus, { status: snapshot.save.status, operation: snapshot.save.operationId })}
        </Text>
      ) : null}
      <View accessibilityRole="tablist" accessibilityLabel={words.sections} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>
        {PANES.filter((pane) => !wide || pane === 'recovery' || pane === 'results' || pane === 'outline').map((pane) => (
          <Button
            key={pane}
            variant={view.pane === pane ? 'primary' : 'default'}
            accessibilityState={{ selected: view.pane === pane }}
            testID={`workflow-pane-button-${pane}`}
            onPress={() => {
              Keyboard.dismiss();
              interaction.pane(pane);
            }}
          >
            {words[paneWord[pane]]}
          </Button>
        ))}
      </View>
      <View style={{ flexDirection: wide && window.width >= 1100 ? 'row' : 'column', gap }}>
        {section(
          'canvas',
          words.graphRegion,
          <>
            {heading(2, words.paneCanvas)}
            <Select
              label={words.gesture}
              items={[
                { id: 'select', label: words.gestureSelect },
                { id: 'pan', label: words.gesturePan },
                { id: 'move', label: words.gestureMove, isDisabled: !editable },
              ]}
              selectedKey={view.mode}
              onSelectionChange={(mode) => interaction.mode(mode as GestureMode)}
            />
            <WorkflowCanvas editor={editor} interaction={interaction} words={words} constructNames={constructNames} onGestureOwnership={onGestureOwnership} />
            {row(
              <>
                <Button onPress={() => interaction.zoom(1.25, { x: 160, y: 210 })}>{words.zoomIn}</Button>
                <Button onPress={() => interaction.zoom(0.8, { x: 160, y: 210 })}>{words.zoomOut}</Button>
              </>,
            )}
          </>,
        )}
        {section(
          'outline',
          words.outlineRegion,
          <>
            {heading(2, words.outline)}
            {model.nodes.map((node) => (
              <View key={node.id} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>
                <Button
                  testID={`authoring-outline-${node.id}`}
                  variant={node.id === snapshot.selected ? 'primary' : 'default'}
                  accessibilityState={{ selected: node.id === snapshot.selected }}
                  onPress={() => interaction.select(node.id)}
                >
                  {options.find((option) => option.id === node.id)?.label}
                </Button>
                <Button
                  testID={`authoring-configure-${node.id}`}
                  onPress={() => {
                    Keyboard.dismiss();
                    interaction.inspect(node.id);
                  }}
                >
                  {formatMessage(words.configure, { id: node.id })}
                </Button>
              </View>
            ))}
            <Select
              label={words.construct}
              items={tools.constructKinds.map((value) => ({ id: value, label: constructName(value, constructNames) }))}
              selectedKey={kind}
              onSelectionChange={(value) => setKind(value as WorkflowNode['kind'])}
            />
            {row(
              <>
                <Button disabled={!editable} onPress={() => interaction.prepare(kind)}>
                  {words.prepare}
                </Button>
                <Button disabled={!editable || !selected} onPress={() => selected && editor.duplicate(selected.id)}>
                  {words.duplicate}
                </Button>
              </>,
            )}
            {heading(3, words.connectHeading)}
            <Select
              label={words.connectFrom}
              items={options}
              selectedKey={from || null}
              onSelectionChange={(value) => {
                setFrom(value);
                setRoute('');
              }}
            />
            <Select
              label={words.connectRoute}
              items={(source ? tools.routesFor(source) : []).map((value) => ({ id: value, label: value }))}
              selectedKey={route || null}
              onSelectionChange={setRoute}
            />
            <Select label={words.connectTo} items={options} selectedKey={to || null} onSelectionChange={setTo} />
            <Button disabled={!editable || !from || !route || !to} onPress={() => interaction.connect(from, route, to)}>
              {words.connect}
            </Button>
            {heading(3, words.routes)}
            {model.edges.map((edge) => (
              <View key={edge.id} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>
                <Button
                  testID={`authoring-route-${edge.id}`}
                  variant={edge.id === snapshot.selected ? 'primary' : 'default'}
                  accessibilityState={{ selected: edge.id === snapshot.selected }}
                  onPress={() => interaction.select(edge.id)}
                >
                  {`${edge.id} / ${edge.from} / ${routeKey(edge)} / ${edge.to}`}
                </Button>
                <Button variant="danger" disabled={!editable} onPress={() => interaction.remove(edge.id)}>
                  {words.removeRoute}
                </Button>
              </View>
            ))}
            {selected ? (
              <>
                {heading(3, words.moveNode)}
                <TextField label={formatMessage(words.coordinate, { axis: 'x' })} value={moveX} onChange={setMoveX} />
                <TextField label={formatMessage(words.coordinate, { axis: 'y' })} value={moveY} onChange={setMoveY} />
                <Button disabled={!editable || !Number.isFinite(x) || !Number.isFinite(y)} onPress={() => interaction.move(selected.id, { x, y })}>
                  {words.moveNode}
                </Button>
                <Select label={words.replacementTarget} items={options.filter((option) => option.id !== selected.id)} selectedKey={repair || null} onSelectionChange={setRepair} />
                <Button variant="danger" disabled={!editable || !repair} onPress={() => interaction.remove(selected.id, repair)}>
                  {words.removeRedirect}
                </Button>
              </>
            ) : null}
          </>,
        )}
        {section(
          'inspector',
          words.inspectorRegion,
          <>
            {heading(2, words.inspector)}
            {proposal ? (
              <>
                <PropertyFields {...fields} value={proposal.node} onChange={(node) => interaction.proposal({ node })} />
                {routesOf(proposal.node).map((required, index, list) => (
                  <Select
                    key={list.indexOf(required) === list.lastIndexOf(required) ? required : `draft/${index}/${required}`}
                    label={formatMessage(words.routeTarget, { route: required })}
                    items={options}
                    selectedKey={proposal.targets[required] ?? model.edges.find((edge) => edge.from === proposalId && routeKey(edge) === required)?.to ?? null}
                    onSelectionChange={(target) => interaction.proposal({ targets: { ...proposal.targets, [required]: target } })}
                  />
                ))}
                {proposal.companion ? (
                  <>
                    {heading(3, words.join)}
                    <PropertyFields {...fields} value={proposal.companion} onChange={(companion) => interaction.proposal({ companion })} />
                    {routesOf(proposal.companion).map((required, index, list) => (
                      <Select
                        key={list.indexOf(required) === list.lastIndexOf(required) ? required : `join/${index}/${required}`}
                        label={formatMessage(words.routeTarget, { route: required })}
                        items={options}
                        selectedKey={proposal.companionTargets[required] ?? null}
                        onSelectionChange={(target) => interaction.proposal({ companionTargets: { ...proposal.companionTargets, [required]: target } })}
                      />
                    ))}
                  </>
                ) : null}
                <Button variant="primary" disabled={!editable} onPress={() => interaction.applyProposal()}>
                  {words.apply}
                </Button>
                {selected ? (
                  <Button disabled={!editable} onPress={() => interaction.replaceProposal(selected.id)}>
                    {words.replaceFresh}
                  </Button>
                ) : null}
              </>
            ) : (
              <Text style={text}>{words.selectHint}</Text>
            )}
            {selected ? (
              <TextField
                label={words.displayLabel}
                value={snapshot.presentation.labels[selected.id] ?? ''}
                isDisabled={!editable}
                onChange={(label) => editor.layout({ ...snapshot.presentation, labels: { ...snapshot.presentation.labels, [selected.id]: label } })}
              />
            ) : null}
            {selected && order ? (
              <>
                {heading(3, words.semanticOrder)}
                {order.map((id, index) => (
                  <View key={id} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2, alignItems: 'center' }}>
                    <Text style={text}>{id}</Text>
                    <Button
                      disabled={!editable || index === 0}
                      onPress={() => {
                        const ids = [...order];
                        [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
                        interaction.reorder(selected.id, selected.kind === 'sequence' ? 'steps' : selected.kind === 'error-scope' ? 'contains' : 'branches', ids);
                      }}
                    >
                      {formatMessage(words.moveEarlier, { id })}
                    </Button>
                    <Button
                      disabled={!editable || index === order.length - 1}
                      onPress={() => {
                        const ids = [...order];
                        [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
                        interaction.reorder(selected.id, selected.kind === 'sequence' ? 'steps' : selected.kind === 'error-scope' ? 'contains' : 'branches', ids);
                      }}
                    >
                      {formatMessage(words.moveLater, { id })}
                    </Button>
                  </View>
                ))}
              </>
            ) : null}
            {heading(3, words.metadata)}
            {metadata !== null ? (
              <PropertyFields
                {...fields}
                value={metadata}
                group="model"
                onChange={(value) => {
                  setMetadata(value);
                  interaction.input('metadata', JSON.stringify(value));
                }}
              />
            ) : null}
            <Button disabled={!editable} onPress={() => interaction.applyMetadata(metadata)}>
              {words.applyMetadata}
            </Button>
            {heading(3, words.sources)}
            <Text style={text}>{words.sourcesNote}</Text>
            <PropertyFields
              {...fields}
              value={sources}
              path={['sources']}
              onChange={(value) => {
                setSources(value);
                interaction.input('sources', JSON.stringify(value));
              }}
            />
            <Button disabled={!editable} onPress={() => interaction.applySources(sources)}>
              {words.applySources}
            </Button>
          </>,
        )}
      </View>
      {section(
        'recovery',
        words.importHeading,
        <>
          {heading(2, words.importHeading)}
          <TextField
            label={words.importText}
            value={importText}
            multiline
            onChange={(value) => {
              setImportText(value);
              interaction.input('import', value);
            }}
          />
          {row(
            <>
              <Button onPress={() => setPreview(editor.previewImport(importText))}>{words.previewImport}</Button>
              <Button disabled={!editable || !importText} onPress={() => interaction.importModel(importText)}>
                {words.importModel}
              </Button>
              <Button onPress={() => void editor.recover()}>{words.findDraft}</Button>
              <Button disabled={!snapshot.recovery || snapshot.draftStatus === 'conflict'} onPress={() => editor.restoreRecovery()}>
                {words.restoreDraft}
              </Button>
              <Button onPress={() => void editor.refreshCurrent()}>{words.readCurrent}</Button>
            </>,
          )}
          {preview ? diffTo(preview) : null}
          {snapshot.recovery ? diffTo(snapshot.recovery) : null}
          {snapshot.current ? (
            <>
              <Text style={text}>{formatMessage(words.currentBase, { revision: snapshot.current.serverRevision, status: snapshot.current.capability.status })}</Text>
              {diff(snapshot.current.model)}
              {row(
                <>
                  <Button disabled={snapshot.current.capability.status !== 'current'} onPress={() => editor.resolveCurrent(true)}>
                    {words.keepLocal}
                  </Button>
                  <Button disabled={snapshot.current.capability.status !== 'current'} onPress={() => editor.resolveCurrent(false)}>
                    {words.useCurrent}
                  </Button>
                </>,
              )}
            </>
          ) : null}
          {snapshot.save?.status === 'conflict' ? (
            <>
              {diff(snapshot.save.current)}
              <Text style={text}>{words.localInput}</Text>
            </>
          ) : null}
        </>,
      )}
      {section(
        'results',
        words.diagnostics,
        <>
          {heading(2, words.diagnostics)}
          {snapshot.diagnostics.length ? (
            snapshot.diagnostics.map((diagnostic, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two diagnostics can share a code and path; order is their identity
              <View key={index} style={{ gap: t.sp2 }}>
                <Text style={text}>
                  {diagnostic.path.join(' / ')} / {diagnostic.code} / {diagnostic.message}
                </Text>
                <Button
                  onPress={() => {
                    const id = diagnostic.nodeId ?? diagnostic.edgeId;
                    if (id) editor.select(id);
                    interaction.pane('outline');
                  }}
                >
                  {words.reveal}
                </Button>
              </View>
            ))
          ) : (
            <Text style={text}>{words.diagnosticsClear}</Text>
          )}
          {heading(2, words.simulationHeading)}
          <TextField
            label={words.scenario}
            value={scenario}
            onChange={(value) => {
              setScenario(value);
              interaction.input('scenario', value);
            }}
          />
          <TextField
            label={words.facts}
            value={facts}
            multiline
            error={factsError ? words.factsInvalid : undefined}
            onChange={(value) => {
              setFacts(value);
              setFactsError(false);
              interaction.input('facts', value);
            }}
          />
          <Button
            disabled={!editor.allowed('simulate') || !scenario}
            onPress={() => {
              let parsed: unknown;
              try {
                parsed = JSON.parse(facts);
              } catch {
                setFactsError(true);
                return;
              }
              void editor.simulate(parsed, scenario);
            }}
          >
            {words.simulate}
          </Button>
          <TextField
            label={words.execution}
            value={execution}
            onChange={(value) => {
              setExecution(value);
              interaction.input('execution', value);
            }}
          />
          <Button disabled={!editor.allowed('inspect') || !execution} onPress={() => void editor.inspect(execution)}>
            {words.inspect}
          </Button>
          {snapshot.simulation ? (
            <>
              <Text style={{ color: t.fg, fontSize: t.fs1 }}>
                {formatMessage(words.simulated, { scenario: snapshot.simulation.scenarioRef, hash: snapshot.simulation.semanticHash })}
              </Text>
              {workflowTraceRows(snapshot.simulation.trace, words).map((item) => (
                <Text key={item.key} style={text}>
                  {item.position}. {item.subject}: {item.state}
                </Text>
              ))}
            </>
          ) : null}
          {snapshot.inspection ? (
            <>
              <Text style={{ color: t.fg, fontSize: t.fs1 }}>
                {formatMessage(words.inspection, {
                  execution: snapshot.inspection.executionRef,
                  revision: snapshot.inspection.modelRevision,
                  hash: snapshot.inspection.semanticHash,
                  source: snapshot.inspection.source,
                  observed: snapshot.inspection.observedAt,
                })}
              </Text>
              {workflowInspectionRows(snapshot.inspection.events, words).map((item) => (
                <Text key={item.key} style={text}>
                  {item.position}. {item.subject}: {item.state}
                  {item.detail ? ` / ${item.detail}` : ''}
                </Text>
              ))}
            </>
          ) : null}
        </>,
      )}
    </View>
  );
}
