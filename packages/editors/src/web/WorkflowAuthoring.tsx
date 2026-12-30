import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { constructForm, constructKinds, constructName, routeKey, routesFor, workflowDiffChanges, workflowInspectionRows, workflowTraceRows } from '@moabualruz/rice-ui-editors';
import { ActionButton, Notice, Select, TextArea, TextField } from '@moabualruz/rice-ui-web';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { WorkflowAuthoringLabels, WorkflowAuthoringProps } from '../contracts/index.js';
import { useImportPreview } from '../shared/useImportPreview.js';
import type { StructuralDiffChange } from '../workflow/readouts.js';
import type { SourceMapping, WorkflowModel, WorkflowNode } from '../workflow/types.js';
import { CompactSectionNav } from './CompactSectionNav.js';
import { PropertyFields } from './PropertyFields.js';
import { a } from './styles.js';
import { WorkflowGraph } from './WorkflowGraph.js';

const defaultTools = { constructKinds, constructForm, routesFor };
const orderField = (kind: WorkflowNode['kind']) => (kind === 'sequence' ? 'steps' : kind === 'error-scope' ? 'contains' : 'branches');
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

function Changes({ changes, words }: { changes: readonly StructuralDiffChange[]; words: WorkflowAuthoringLabels }) {
  if (!changes.length) return <p {...stylex.props(a.text)}>{words.noChanges}</p>;
  const kind = { added: words.changeAdded, removed: words.changeRemoved, changed: words.changeChanged };
  return (
    <ul {...stylex.props(a.changes)}>
      {changes.map((change) => (
        <li key={`${change.kind}:${change.field}`}>
          {kind[change.kind]}: {change.field}
        </li>
      ))}
    </ul>
  );
}

/** The complete workflow authoring surface: outline, editable graph, inspector, routes, sources, model metadata,
 * diagnostics, import and draft recovery, simulation and pinned inspection, all on one editor document. */
export function WorkflowAuthoring({ editor, tools = defaultTools, onExport, density = 'comfortable', labels, fieldNames, choiceNames, constructNames }: WorkflowAuthoringProps) {
  const words = useLabels('workflowAuthoring', labels);
  const snapshot = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const model = snapshot.model;
  const selected = model?.nodes.find((node) => node.id === snapshot.selected);
  const selectedEdge = model?.edges.find((edge) => edge.id === snapshot.selected);
  const [restoredRevision, setRestoredRevision] = useState<number>();
  const [form, setForm] = useState<unknown>(null);
  const [kind, setKind] = useState<WorkflowNode['kind']>(tools.constructKinds.includes('action') ? 'action' : (tools.constructKinds[0] ?? 'action'));
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [replacement, setReplacement] = useState('');
  const { importText, setImportText, preview, setPreview } = useImportPreview();
  const [executionRef, setExecutionRef] = useState('');
  const [scenarioRef, setScenarioRef] = useState('');
  const [facts, setFacts] = useState('{}');
  const [factsError, setFactsError] = useState(false);
  const [metadata, setMetadata] = useState<unknown>(null);
  const [companion, setCompanion] = useState<unknown>(null);
  const [companionTargets, setCompanionTargets] = useState<Record<string, string>>({});
  const [sourceForm, setSourceForm] = useState<unknown>(snapshot.sources);
  const [edgeTarget, setEdgeTarget] = useState('');
  const sections = useRef<HTMLDivElement | null>(null);
  const scope = snapshot.context?.scopeKey;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload only on selection, scope or semantic history changes to preserve typing
  useEffect(() => {
    setForm(selected ? structuredClone(selected) : null);
    setTargets({});
    setReplacement('');
    setCompanion(null);
    setCompanionTargets({});
    setEdgeTarget('');
  }, [selected?.id, scope, restoredRevision]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: inputs reset only when the authored scope changes
  useEffect(() => {
    setImportText('');
    setFacts('{}');
    setFactsError(false);
    setScenarioRef('');
    setExecutionRef('');
    setSourceForm(snapshot.sources);
  }, [scope]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: metadata reloads for a new model or scope, not on each edit
  useEffect(() => {
    if (model) setMetadata({ inputs: model.inputs, dependencies: model.dependencies });
  }, [model?.modelId, scope]);
  if (!model)
    return (
      <Notice title={words.draftUnavailable} tone="warn">
        {snapshot.error ?? undefined}
      </Notice>
    );
  const editable = editor.allowed('edit');
  const compact = density === 'compact';
  const pane = stylex.props(a.pane, compact && a.panePadCompact);
  const nodeOptions = model.nodes.map((node) => ({ id: node.id, label: `${snapshot.presentation.labels[node.id] ?? node.id} / ${constructName(node.kind, constructNames)}` }));
  const routesOf = (value: unknown) => {
    if (!value || typeof value !== 'object') return [];
    try {
      return tools.routesFor(value as WorkflowNode);
    } catch {
      return [];
    }
  };
  const formId = form && typeof form === 'object' ? String(Reflect.get(form, 'id')) : '';
  const draftRoutes = routesOf(form);
  const companionRoutes = routesOf(companion);
  const fields = { words, fieldNames, choiceNames, readonly: !editable };
  const diff = (other: WorkflowModel) => workflowDiffChanges(editor.diff(other), words);
  const diffTo = (other: WorkflowModel) => workflowDiffChanges(editor.diffTo(other), words);
  const order = selected ? orderIds(selected) : null;
  const position = selected ? (snapshot.presentation.positions[selected.id] ?? { x: 0, y: 0 }) : null;
  const restore = (action: 'undo' | 'redo') => {
    editor[action]();
    const restored = editor.snapshot().model;
    if (restored && restored !== model) setRestoredRevision(restored.revision);
  };
  const apply = () => {
    if (companion && typeof companion === 'object' && form && typeof form === 'object') {
      const other = String(Reflect.get(companion, 'id'));
      editor.proposeGroup(
        [form, companion],
        [...Object.entries(targets).map(([route, to]) => ({ from: formId, route, to })), ...Object.entries(companionTargets).map(([route, to]) => ({ from: other, route, to }))],
      );
    } else
      editor.proposeNode(
        form,
        Object.entries(targets).map(([route, to]) => ({ route, to })),
      );
  };
  const reorder = (index: number, delta: number) => {
    if (!selected || !order) return;
    const ids = [...order];
    [ids[index + delta], ids[index]] = [ids[index], ids[index + delta]];
    editor.reorder(selected.id, orderField(selected.kind), ids);
  };
  return (
    <div {...stylex.props(a.root, compact && a.compact)} data-density={density}>
      <CompactSectionNav scope={sections} label={words.sections} />
      <div ref={sections} {...stylex.props(a.root, compact && a.compact)}>
        <h1 {...stylex.props(a.heading)}>{model.modelId}</h1>
        <p {...stylex.props(a.text)}>{words.draftNote}</p>
        <div {...stylex.props(a.actions)}>
          <ActionButton isDisabled={!editable || !snapshot.canUndo} onPress={() => restore('undo')}>
            {words.undo}
          </ActionButton>
          <ActionButton isDisabled={!editable || !snapshot.canRedo} onPress={() => restore('redo')}>
            {words.redo}
          </ActionButton>
          <ActionButton isDisabled={!editable} onPress={() => editor.undoLayout()}>
            {words.undoLayout}
          </ActionButton>
          <ActionButton isDisabled={!editable} onPress={() => editor.redoLayout()}>
            {words.redoLayout}
          </ActionButton>
          <ActionButton variant="primary" isDisabled={!editor.allowed('save')} onPress={() => void editor.save()}>
            {words.save}
          </ActionButton>
          <ActionButton isDisabled={!snapshot.save || !['pending', 'unknown'].includes(snapshot.save.status)} onPress={() => void editor.lookupSave()}>
            {words.lookupSave}
          </ActionButton>
          <ActionButton isDisabled={!onExport} onPress={() => onExport?.(editor.exportPackage())}>
            {words.export}
          </ActionButton>
          <ActionButton variant="ghost" onPress={() => editor.cancel()}>
            {words.cancel}
          </ActionButton>
        </div>
        <p {...stylex.props(a.status)} data-testid="workflow-status">
          {formatMessage(words.status, {
            revision: model.revision,
            base: snapshot.context?.serverRevision ?? '',
            capability: snapshot.context?.capability.status ?? '',
            draft: snapshot.draftStatus,
          })}{' '}
          / {snapshot.semanticHash}
        </p>
        {snapshot.error ? <Notice title={snapshot.error} tone="danger" /> : null}
        {snapshot.save ? (
          <Notice
            title={snapshot.save.status === 'held' ? words.heldSave : formatMessage(words.saveStatus, { status: snapshot.save.status, operation: snapshot.save.operationId })}
            tone={snapshot.save.status === 'saved' ? 'success' : 'warn'}
          />
        ) : null}

        <div {...stylex.props(a.body)}>
          <section aria-label={words.outlineRegion} {...pane}>
            <h2 {...stylex.props(a.subheading)}>{words.outline}</h2>
            <ul {...stylex.props(a.list)}>
              {model.nodes.map((node) => (
                <li key={node.id}>
                  <button
                    type="button"
                    aria-pressed={node.id === snapshot.selected}
                    data-testid={`authoring-outline-${node.id}`}
                    onClick={() => editor.select(node.id)}
                    {...stylex.props(a.outlineItem, node.id === snapshot.selected && a.selected)}
                  >
                    {snapshot.presentation.labels[node.id] ?? node.id} / {constructName(node.kind, constructNames)}
                  </button>
                </li>
              ))}
            </ul>
            <Select
              label={words.construct}
              items={tools.constructKinds.map((value) => ({ id: value, label: constructName(value, constructNames) }))}
              selectedKey={kind}
              onSelectionChange={(value) => setKind(String(value) as WorkflowNode['kind'])}
            />
            <ActionButton
              isDisabled={!editable}
              onPress={() => {
                editor.select(null);
                const id = editor.mintId();
                setForm(tools.constructForm(kind, id));
                setTargets({});
                setCompanion(kind === 'parallel' ? { id: editor.mintId(), kind: 'join', parallel: id } : null);
                setCompanionTargets({});
              }}
            >
              {words.prepare}
            </ActionButton>
            <ActionButton isDisabled={!editable || !selected} onPress={() => selected && editor.duplicate(selected.id)}>
              {words.duplicate}
            </ActionButton>
            {selected ? (
              <>
                <Select
                  label={words.replacementTarget}
                  items={nodeOptions.filter((option) => option.id !== selected.id)}
                  selectedKey={replacement || null}
                  onSelectionChange={(value) => setReplacement(String(value))}
                />
                <ActionButton variant="danger" isDisabled={!editable || !replacement} onPress={() => editor.removeAndRedirect(selected.id, replacement)}>
                  {words.removeRedirect}
                </ActionButton>
              </>
            ) : null}
          </section>

          <section aria-label={words.graphRegion} {...stylex.props(a.stack)}>
            <WorkflowGraph editor={editor} words={words} constructNames={constructNames} routesFor={tools.routesFor} />
          </section>

          <section aria-label={words.inspectorRegion} {...pane}>
            <h2 {...stylex.props(a.subheading)}>{words.inspector}</h2>
            {selectedEdge ? (
              <>
                <p {...stylex.props(a.text)}>
                  {selectedEdge.id} / {selectedEdge.from} / {selectedEdge.kind}
                </p>
                <Select label={words.reconnectTarget} items={nodeOptions} selectedKey={edgeTarget || selectedEdge.to} onSelectionChange={(value) => setEdgeTarget(String(value))} />
                <ActionButton
                  isDisabled={!editable || !edgeTarget}
                  onPress={() => editor.apply('Reconnect selected route', [{ kind: 'edge.reconnect', edge: { ...selectedEdge, to: edgeTarget } }])}
                >
                  {words.reconnect}
                </ActionButton>
                <ActionButton variant="danger" isDisabled={!editable} onPress={() => editor.remove(selectedEdge.id)}>
                  {words.removeRoute}
                </ActionButton>
                <p {...stylex.props(a.text)}>{words.routeRepairNote}</p>
              </>
            ) : null}
            {form ? (
              <>
                <div {...stylex.props(a.stack)} data-testid={`authoring-form-${model.modelId}:${formId}`}>
                  <PropertyFields {...fields} entity={`${model.modelId}:${formId}`} value={form} onChange={setForm} />
                </div>
                {draftRoutes.map((route, index) => {
                  const identity = draftRoutes.indexOf(route) === draftRoutes.lastIndexOf(route) ? route : `draft/${index}/${route}`;
                  const current = model.edges.find((edge) => edge.from === formId && routeKey(edge) === route)?.to ?? null;
                  return (
                    <Select
                      key={identity}
                      label={formatMessage(words.routeTarget, { route })}
                      items={nodeOptions}
                      selectedKey={targets[route] ?? current}
                      onSelectionChange={(value) => setTargets({ ...targets, [route]: String(value) })}
                    />
                  );
                })}
                {companion ? (
                  <>
                    <h3 {...stylex.props(a.minor)}>{words.join}</h3>
                    <PropertyFields {...fields} entity={`${model.modelId}:join`} value={companion} onChange={setCompanion} />
                    {companionRoutes.map((route, index) => (
                      <Select
                        key={companionRoutes.indexOf(route) === companionRoutes.lastIndexOf(route) ? route : `join/${index}/${route}`}
                        label={formatMessage(words.routeTarget, { route })}
                        items={nodeOptions}
                        selectedKey={companionTargets[route] ?? null}
                        onSelectionChange={(value) => setCompanionTargets({ ...companionTargets, [route]: String(value) })}
                      />
                    ))}
                  </>
                ) : null}
                <ActionButton variant="primary" isDisabled={!editable} onPress={apply}>
                  {words.apply}
                </ActionButton>
                {selected ? (
                  <ActionButton isDisabled={!editable} onPress={() => editor.replace(selected.id, { ...(form as object), id: editor.mintId() })}>
                    {words.replaceFresh}
                  </ActionButton>
                ) : null}
                {selected ? (
                  <TextField
                    label={words.displayLabel}
                    value={snapshot.presentation.labels[selected.id] ?? ''}
                    isReadOnly={!editable}
                    onChange={(label) => editor.layout({ ...snapshot.presentation, labels: { ...snapshot.presentation.labels, [selected.id]: label } })}
                  />
                ) : null}
                {selected && order ? (
                  <div {...stylex.props(a.stack)}>
                    <h3 {...stylex.props(a.minor)}>{words.semanticOrder}</h3>
                    {order.map((id, index) => (
                      <div key={id} {...stylex.props(a.actions)}>
                        <span {...stylex.props(a.text)}>{id}</span>
                        <ActionButton small isDisabled={!editable || index === 0} onPress={() => reorder(index, -1)}>
                          {formatMessage(words.moveEarlier, { id })}
                        </ActionButton>
                        <ActionButton small isDisabled={!editable || index === order.length - 1} onPress={() => reorder(index, 1)}>
                          {formatMessage(words.moveLater, { id })}
                        </ActionButton>
                      </div>
                    ))}
                  </div>
                ) : null}
                {selected && position
                  ? (['x', 'y'] as const).map((axis) => (
                      <TextField
                        key={axis}
                        label={formatMessage(words.coordinate, { axis })}
                        value={String(position[axis])}
                        isReadOnly={!editable}
                        onChange={(value) => {
                          if (!/^-?\d+(?:\.\d+)?$/.test(value)) return;
                          editor.layout({
                            ...snapshot.presentation,
                            positions: { ...snapshot.presentation.positions, [selected.id]: { ...position, [axis]: Number(value) } },
                          });
                        }}
                      />
                    ))
                  : null}
              </>
            ) : (
              <p {...stylex.props(a.text)}>{words.selectHint}</p>
            )}
          </section>
        </div>

        <section aria-label={words.routesRegion} {...pane}>
          <h2 {...stylex.props(a.subheading)}>{words.routes}</h2>
          <ul {...stylex.props(a.list)}>
            {model.edges.map((edge) => (
              <li key={edge.id}>
                <button
                  type="button"
                  aria-pressed={edge.id === snapshot.selected}
                  data-testid={`authoring-route-${edge.id}`}
                  onClick={() => editor.select(edge.id)}
                  {...stylex.props(a.outlineItem, edge.id === snapshot.selected && a.selected)}
                >
                  {edge.id} / {edge.from} / {edge.kind} / {edge.to}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label={words.sourcesRegion} {...pane}>
          <h2 {...stylex.props(a.subheading)}>{words.sources}</h2>
          <p {...stylex.props(a.text)}>{words.sourcesNote}</p>
          <PropertyFields {...fields} entity={model.modelId} value={sourceForm} path={['sources']} onChange={setSourceForm} />
          <ActionButton isDisabled={!editable} onPress={() => editor.sources(sourceForm as readonly SourceMapping[])}>
            {words.applySources}
          </ActionButton>
        </section>

        <section aria-label={words.metadataRegion} {...pane}>
          <h2 {...stylex.props(a.subheading)}>{words.metadata}</h2>
          {metadata ? (
            <>
              <PropertyFields {...fields} entity={model.modelId} value={metadata} group="model" onChange={setMetadata} />
              <ActionButton isDisabled={!editable} onPress={() => editor.proposeMetadata(metadata)}>
                {words.applyMetadata}
              </ActionButton>
            </>
          ) : null}
        </section>

        <section aria-label={words.diagnostics} {...pane}>
          <h2 {...stylex.props(a.subheading)}>{words.diagnostics}</h2>
          {snapshot.diagnostics.length ? (
            <ul {...stylex.props(a.list)}>
              {snapshot.diagnostics.map((diagnostic, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two diagnostics can share a code and path; order is their identity
                <li key={index}>
                  <button
                    type="button"
                    {...stylex.props(a.outlineItem)}
                    onClick={() => editor.select(diagnostic.nodeId ?? diagnostic.edgeId ?? null)}
                    aria-description={words.reveal}
                  >
                    {diagnostic.code}: {diagnostic.message}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p {...stylex.props(a.text)}>{words.diagnosticsClear}</p>
          )}
        </section>

        <section aria-label={words.importHeading} {...pane}>
          <h2 {...stylex.props(a.subheading)}>{words.importHeading}</h2>
          <TextArea label={words.importText} value={importText} onChange={setImportText} />
          <div {...stylex.props(a.actions)}>
            <ActionButton onPress={() => setPreview(editor.previewImport(importText))}>{words.previewImport}</ActionButton>
            <ActionButton isDisabled={!editable || !importText} onPress={() => editor.importModel(importText)}>
              {words.importModel}
            </ActionButton>
            <ActionButton onPress={() => void editor.recover()}>{words.findDraft}</ActionButton>
            <ActionButton isDisabled={!snapshot.recovery || snapshot.draftStatus === 'conflict'} onPress={() => editor.restoreRecovery()}>
              {words.restoreDraft}
            </ActionButton>
          </div>
          {preview ? <Changes changes={diffTo(preview)} words={words} /> : null}
          {snapshot.recovery ? <Changes changes={diffTo(snapshot.recovery)} words={words} /> : null}
          <ActionButton onPress={() => void editor.refreshCurrent()}>{words.readCurrent}</ActionButton>
          {snapshot.current ? (
            <>
              <p {...stylex.props(a.text)}>{formatMessage(words.currentBase, { revision: snapshot.current.serverRevision, status: snapshot.current.capability.status })}</p>
              <Changes changes={diff(snapshot.current.model)} words={words} />
              <div {...stylex.props(a.actions)}>
                <ActionButton isDisabled={snapshot.current.capability.status !== 'current'} onPress={() => editor.resolveCurrent(true)}>
                  {words.keepLocal}
                </ActionButton>
                <ActionButton isDisabled={snapshot.current.capability.status !== 'current'} onPress={() => editor.resolveCurrent(false)}>
                  {words.useCurrent}
                </ActionButton>
              </div>
            </>
          ) : null}
          {snapshot.save?.status === 'conflict' ? (
            <>
              <Changes changes={diff(snapshot.save.current)} words={words} />
              <p {...stylex.props(a.text)}>{words.localInput}</p>
            </>
          ) : null}
        </section>

        <section aria-label={words.simulationHeading} {...pane}>
          <h2 {...stylex.props(a.subheading)}>{words.simulationHeading}</h2>
          <TextField label={words.scenario} value={scenarioRef} onChange={setScenarioRef} />
          <TextArea
            label={words.facts}
            value={facts}
            error={factsError ? words.factsInvalid : undefined}
            isInvalid={factsError}
            onChange={(value) => {
              setFacts(value);
              setFactsError(false);
            }}
          />
          <ActionButton
            isDisabled={!editor.allowed('simulate') || !scenarioRef}
            onPress={() => {
              let parsed: unknown;
              try {
                parsed = JSON.parse(facts);
              } catch {
                setFactsError(true);
                return;
              }
              setFactsError(false);
              void editor.simulate(parsed, scenarioRef);
            }}
          >
            {words.simulate}
          </ActionButton>
          <TextField label={words.execution} value={executionRef} onChange={setExecutionRef} />
          <ActionButton isDisabled={!editor.allowed('inspect') || !executionRef} onPress={() => void editor.inspect(executionRef)}>
            {words.inspect}
          </ActionButton>
          {snapshot.simulation ? (
            <>
              <p {...stylex.props(a.status)}>{formatMessage(words.simulated, { scenario: snapshot.simulation.scenarioRef, hash: snapshot.simulation.semanticHash })}</p>
              <ol {...stylex.props(a.changes)}>
                {workflowTraceRows(snapshot.simulation.trace, words).map((row) => (
                  <li key={row.key}>
                    {row.subject}: {row.state}
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          {snapshot.inspection ? (
            <>
              <p {...stylex.props(a.status)}>
                {formatMessage(words.inspection, {
                  execution: snapshot.inspection.executionRef,
                  revision: snapshot.inspection.modelRevision,
                  hash: snapshot.inspection.semanticHash,
                  source: snapshot.inspection.source,
                  observed: snapshot.inspection.observedAt,
                })}
              </p>
              <ol {...stylex.props(a.changes)}>
                {workflowInspectionRows(snapshot.inspection.events, words).map((row) => (
                  <li key={row.key}>
                    {row.subject}: {row.state}
                    {row.detail ? ` / ${row.detail}` : ''}
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
