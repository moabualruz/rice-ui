import { canonicalJson, MODEL_BOUNDS, validateWorkflowModel, type WorkflowEdge, type WorkflowModel } from '@moabualruz/rice-flow-model';
import { Interrupted } from '../interrupted.js';
import { applyWorkflowIntents, workflowDiff } from './commands.js';
import { presentationValid, sourcesValid } from './metadata.js';
import { contained, rewriteEdgeReferences, rewriteNodeReferences } from './references.js';
import {
  type DraftContext,
  type EditorSnapshot,
  type Presentation,
  type SaveResult,
  type SourceMapping,
  WORKFLOW_PACKAGE_FORMAT,
  type WorkflowEditorOptions,
  type WorkflowIntent,
  type WorkflowPorts,
} from './types.js';
import { boundedImport, operationIdentity, semanticIdentity, validateAuthoring } from './validation.js';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
const emptyPresentation: Presentation = { positions: {}, labels: {}, viewport: { x: 0, y: 0, zoom: 1 }, collapsed: [] };
type Frame = { model: WorkflowModel; presentation: Presentation; sources: readonly SourceMapping[] };
type HistoryEntry<T> = { target: T; expected: Presentation };

// Reverse only fields still at the value the operation left behind. A returning
// node has no current or expected fields, so it gets its historical layout.
function restoreLayout(model: WorkflowModel, current: Presentation, expected: Presentation, target: Presentation): Presentation {
  const ids = new Set(model.nodes.map((node) => node.id));
  const restore = <T>(now: T, after: T, before: T) => (now === after || canonicalJson(now ?? null) === canonicalJson(after ?? null) ? before : now);
  function fields<T>(now: Record<string, T>, after: Record<string, T>, before: Record<string, T>) {
    const read = (values: Record<string, T>, id: string) => (Object.hasOwn(values, id) ? values[id] : undefined);
    const result = new Map<string, T>();
    for (const id of ids) {
      const value = restore(read(now, id), read(after, id), read(before, id));
      if (value !== undefined) result.set(id, value);
    }
    return Object.fromEntries(result);
  }
  return {
    positions: fields(current.positions, expected.positions, target.positions),
    labels: fields(current.labels, expected.labels, target.labels),
    collapsed: [...new Set([...target.collapsed, ...current.collapsed])].filter(
      (id) => ids.has(id) && restore(current.collapsed.includes(id), expected.collapsed.includes(id), target.collapsed.includes(id)),
    ),
    viewport: restore(current.viewport, expected.viewport, target.viewport),
  };
}

const initial: EditorSnapshot = {
  context: null,
  current: null,
  model: null,
  presentation: emptyPresentation,
  sources: [],
  selected: null,
  diagnostics: [],
  semanticHash: null,
  dirty: false,
  canUndo: false,
  canRedo: false,
  draftStatus: 'unavailable',
  recovery: null,
  save: null,
  simulation: null,
  inspection: null,
  error: null,
};
/** Shared portable document owner. Host gestures and native controls dispatch the same validated transactions. */
export class WorkflowEditor {
  #snapshot: EditorSnapshot = freeze(copy(initial));
  readonly #listeners = new Set<() => void>();
  readonly #used = new Set<string>();
  #undo: HistoryEntry<Frame>[] = [];
  #redo: HistoryEntry<Frame>[] = [];
  #layoutUndo: HistoryEntry<Presentation>[] = [];
  #layoutRedo: HistoryEntry<Presentation>[] = [];
  #generation = 0;
  #request: AbortController | null = null;
  #persist = Promise.resolve();
  #saveTarget: { scopeKey: string; hash: string; operationId: string; presentation: string; sources: string } | null = null;
  #recoveryFrame: (Frame & { serverRevision: number }) | null = null;
  #recoveryLedger: readonly string[] = [];
  #saveDispatched = false;
  #saveStarted = false;
  constructor(
    context: DraftContext | null,
    readonly newId: () => string,
    readonly ports: WorkflowPorts = {},
    readonly options: WorkflowEditorOptions = {},
  ) {
    if (context) {
      const valid = validateWorkflowModel(context.model);
      if (
        valid.status === 'invalid' ||
        !presentationValid(context.presentation ?? emptyPresentation, valid.model) ||
        !sourcesValid(context.sources, valid.model) ||
        context.serverRevision !== context.model.revision ||
        !context.scopeKey ||
        !context.namespace
      )
        throw new Error('authoring.invalid-owned-model');
      const captured = freeze(copy(context));
      for (const node of captured.model.nodes) this.#used.add(node.id);
      for (const edge of captured.model.edges) this.#used.add(edge.id);
      const diagnostics = validateAuthoring(captured.model);
      this.#snapshot = freeze({
        ...initial,
        context: captured,
        model: captured.model,
        presentation: captured.presentation ?? emptyPresentation,
        sources: captured.sources,
        semanticHash: semanticIdentity(captured.model),
        diagnostics: diagnostics.status === 'invalid' ? diagnostics.diagnostics : [],
        draftStatus: ports.storage ? 'ready' : 'unavailable',
      });
    }
  }
  snapshot = () => this.#snapshot;
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  // A save restarts the deadline at its transport boundary: protected preparation and response
  // confirmation each get the full budget, so slow custody cannot expire an answered POST.
  async #bounded<T>(controller: AbortController, work: (signal: AbortSignal, dispatched: () => void) => Promise<T>): Promise<T> {
    const requested = this.ports.requestTimeoutMs ?? 30000,
      milliseconds = Number.isFinite(requested) ? Math.max(10, Math.min(120000, requested)) : 30000;
    return new Promise<T>((resolve, reject) => {
      let done = false,
        late = false;
      const finish = (error: unknown, value?: T) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          controller.signal.removeEventListener('abort', aborted);
          error ? reject(error) : resolve(value!);
        },
        aborted = () => finish(late ? new Error('authoring.request-cancelled') : new Interrupted('authoring.request-cancelled')),
        expire = () => {
          late = true;
          controller.abort();
        };
      let timer = setTimeout(expire, milliseconds);
      const dispatched = () => {
        if (done || controller.signal.aborted) return;
        clearTimeout(timer);
        timer = setTimeout(expire, milliseconds);
      };
      controller.signal.addEventListener('abort', aborted, { once: true });
      if (controller.signal.aborted) {
        aborted();
        return;
      }
      Promise.resolve()
        .then(() => work(controller.signal, dispatched))
        .then(
          (value) => finish(null, value),
          (error) => finish(error),
        );
    });
  }
  #set(patch: Partial<EditorSnapshot>) {
    this.#snapshot = freeze({ ...this.#snapshot, ...copy(patch) });
    for (const listener of this.#listeners) listener();
  }
  allowed(action: 'edit' | 'save' | 'simulate' | 'inspect') {
    const s = this.#snapshot,
      c = s.context;
    if (!c || !c.capability.allowed.includes(action)) return false;
    if (action === 'edit') return c.capability.status === 'current' || (c.capability.status === 'stale' && c.capability.offlineEditing);
    return (
      c.capability.status === 'current' &&
      (action !== 'save' || (!!this.ports.save && !['pending', 'unknown'].includes(s.save?.status ?? '') && s.diagnostics.length === 0)) &&
      (action !== 'simulate' || !!this.ports.simulate) &&
      (action !== 'inspect' || !!this.ports.inspect)
    );
  }
  mintId(kind: 'node' | 'edge' | 'branch' = 'node') {
    return kind + '.' + this.newId();
  }
  select(id: string | null) {
    if (id !== null && !this.#snapshot.model?.nodes.some((node) => node.id === id) && !this.#snapshot.model?.edges.some((edge) => edge.id === id)) return;
    this.#set({ selected: id });
  }
  #frame(): Frame {
    if (!this.#snapshot.model) throw new Error('authoring.unavailable');
    return { model: this.#snapshot.model, presentation: this.#snapshot.presentation, sources: this.#snapshot.sources };
  }
  #changed(frame: Frame, inverse?: HistoryEntry<Frame>[]) {
    this.#generation++;
    this.#request?.abort();
    const ids = new Set(frame.model.nodes.map((node) => node.id)),
      presentation = {
        ...frame.presentation,
        positions: Object.fromEntries(Object.entries(frame.presentation.positions).filter(([id]) => ids.has(id))),
        labels: Object.fromEntries(Object.entries(frame.presentation.labels).filter(([id]) => ids.has(id))),
        collapsed: frame.presentation.collapsed.filter((id) => ids.has(id)),
      };
    if (!inverse) this.#redo = [];
    const stack = inverse ?? this.#undo;
    stack.push({ target: this.#frame(), expected: presentation });
    if (stack.length > 64) stack.shift();
    this.#set({
      model: frame.model,
      presentation,
      sources: frame.sources.map((source) => ({ ...source, nodeIds: source.nodeIds.filter((id) => ids.has(id)) })),
      semanticHash: semanticIdentity(frame.model),
      dirty: true,
      canUndo: this.#undo.length > 0,
      canRedo: this.#redo.length > 0,
      diagnostics: [],
      simulation: null,
      inspection: null,
      error: null,
    });
    this.#queueDraft();
  }
  apply(_label: string, intents: readonly WorkflowIntent[]) {
    const s = this.#snapshot;
    if (!s.model || !s.context || !this.allowed('edit')) {
      this.#set({ error: 'authoring.permission-unavailable' });
      return false;
    }
    const result = applyWorkflowIntents(s.model, intents, this.#used, s.context.serverRevision);
    if (result.status === 'invalid') {
      this.#set({ diagnostics: result.diagnostics, error: 'authoring.invalid-edit' });
      return false;
    }
    for (const id of [...result.introduced, ...result.retired]) this.#used.add(id);
    this.#changed({ ...this.#frame(), model: result.model });
    return true;
  }
  #history(stack: HistoryEntry<Frame>[], inverse: HistoryEntry<Frame>[]) {
    if (!this.allowed('edit') || !this.#snapshot.context || !this.#snapshot.model) return;
    const entry = stack.pop();
    if (!entry) return;
    const { target, expected } = entry;
    const model = { ...target.model, baseRevision: this.#snapshot.context.serverRevision, revision: this.#snapshot.model.revision + 1 };
    delete model.semanticHash;
    const presentation = restoreLayout(model, this.#snapshot.presentation, expected, target.presentation);
    this.#changed({ ...target, model, presentation }, inverse);
  }
  undo() {
    this.#history(this.#undo, this.#redo);
  }
  redo() {
    this.#history(this.#redo, this.#undo);
  }
  layout(presentation: Presentation) {
    if (!this.#snapshot.model || !this.allowed('edit')) return;
    if (!presentationValid(presentation, this.#snapshot.model)) {
      this.#set({ error: 'authoring.invalid-layout' });
      return;
    }
    this.#generation++;
    this.#request?.abort();
    this.#layoutUndo.push({ target: this.#snapshot.presentation, expected: copy(presentation) });
    if (this.#layoutUndo.length > 64) this.#layoutUndo.shift();
    this.#layoutRedo = [];
    this.#set({ presentation, dirty: true, error: null });
    this.#queueDraft();
  }
  #layoutHistory(stack: HistoryEntry<Presentation>[], inverse: HistoryEntry<Presentation>[]) {
    if (!this.allowed('edit') || !this.#snapshot.model) return;
    const entry = stack.pop();
    if (!entry) return;
    this.#generation++;
    this.#request?.abort();
    const presentation = restoreLayout(this.#snapshot.model, this.#snapshot.presentation, entry.expected, entry.target);
    inverse.push({ target: this.#snapshot.presentation, expected: presentation });
    this.#set({ presentation, dirty: true });
    this.#queueDraft();
  }
  undoLayout() {
    this.#layoutHistory(this.#layoutUndo, this.#layoutRedo);
  }
  redoLayout() {
    this.#layoutHistory(this.#layoutRedo, this.#layoutUndo);
  }
  connect(from: string, to: string, route: string) {
    const model = this.#snapshot.model,
      node = model?.nodes.find((item) => item.id === from);
    if (!model || !node) return false;
    const parts = route.split(':'),
      existing = model.edges.find(
        (edge) =>
          edge.from === from &&
          (edge.kind === 'outcome'
            ? 'outcome:' + edge.outcome
            : edge.kind === 'branch'
              ? 'branch:' + edge.branch
              : edge.kind === 'parallel-branch'
                ? 'parallel-branch:' + edge.to
                : edge.kind) === route,
      );
    const id = existing?.id ?? this.mintId('edge');
    const edge: WorkflowEdge =
      parts[0] === 'outcome'
        ? { id, from, to, kind: 'outcome', outcome: parts[1] as Extract<WorkflowEdge, { kind: 'outcome' }>['outcome'] }
        : parts[0] === 'branch'
          ? { id, from, to, kind: 'branch', branch: parts.slice(1).join(':') }
          : { id, from, to, kind: parts[0] as Exclude<WorkflowEdge, { kind: 'branch' | 'outcome' }>['kind'] };
    return this.apply('Connect ' + from, [existing ? { kind: 'edge.reconnect', edge } : { kind: 'edge.connect', edge }]);
  }
  /** Full property/creation forms are first admitted by the canonical model; they never bypass typed intent. */
  proposeNode(raw: unknown, routes: readonly { route: string; to: string }[], replaceId?: string) {
    const model = this.#snapshot.model;
    if (!model || !raw || typeof raw !== 'object') return false;
    const id = Reflect.get(raw, 'id');
    if (typeof id !== 'string') return false;
    const nodes = model.nodes.some((node) => node.id === id)
      ? model.nodes.map((node) => (node.id === id ? raw : node))
      : replaceId
        ? model.nodes.map((node) => (node.id === replaceId ? raw : node))
        : [...model.nodes, raw];
    const edges = [...model.edges];
    for (const route of routes) {
      const parts = route.route.split(':'),
        old = edges.find(
          (edge) =>
            edge.from === id &&
            (edge.kind === 'outcome'
              ? 'outcome:' + edge.outcome
              : edge.kind === 'branch'
                ? 'branch:' + edge.branch
                : edge.kind === 'parallel-branch'
                  ? 'parallel-branch:' + edge.to
                  : edge.kind) === route.route,
        );
      const edge = {
        id: old?.id ?? this.mintId('edge'),
        from: id,
        to: route.to,
        kind: parts[0],
        ...(parts[0] === 'outcome' ? { outcome: parts[1] } : {}),
        ...(parts[0] === 'branch' ? { branch: parts.slice(1).join(':') } : {}),
      };
      if (old) edges[edges.indexOf(old)] = edge as WorkflowEdge;
      else edges.push(edge as WorkflowEdge);
    }
    const valid = validateAuthoring({ ...model, nodes, edges });
    if (valid.status === 'invalid') {
      this.#set({ diagnostics: valid.diagnostics, error: 'authoring.invalid-edit' });
      return false;
    }
    const node = valid.model.nodes.find((node) => node.id === id)!;
    const intents: WorkflowIntent[] = [
      replaceId ? { kind: 'node.replace', id: replaceId, node } : model.nodes.some((item) => item.id === id) ? { kind: 'node.properties', node } : { kind: 'node.insert', node },
    ];
    for (const edge of valid.model.edges) {
      const before = model.edges.find((item) => item.id === edge.id);
      if (!before) intents.push({ kind: 'edge.connect', edge });
      else if (canonicalJson(before) !== canonicalJson(edge)) intents.push({ kind: 'edge.reconnect', edge });
    }
    return this.apply('Edit ' + id, intents);
  }
  sources(sources: readonly SourceMapping[]) {
    if (!this.allowed('edit') || !this.#snapshot.model || !sourcesValid(sources, this.#snapshot.model)) {
      this.#set({ error: 'authoring.invalid-source-mapping' });
      return false;
    }
    this.#changed({ ...this.#frame(), sources });
    return true;
  }
  reorder(id: string, field: 'steps' | 'branches' | 'contains', ids: readonly string[]) {
    return this.apply('Reorder contained semantic children', [{ kind: 'order', id, field, ids }]);
  }
  proposeGroup(rawNodes: readonly unknown[], routes: readonly { from: string; route: string; to: string }[]) {
    const model = this.#snapshot.model;
    if (!model) return false;
    const edges = routes.map((route) => {
      const parts = route.route.split(':');
      return {
        id: this.mintId('edge'),
        from: route.from,
        to: route.to,
        kind: parts[0],
        ...(parts[0] === 'branch' ? { branch: parts.slice(1).join(':') } : {}),
        ...(parts[0] === 'outcome' ? { outcome: parts[1] } : {}),
      };
    });
    const valid = validateAuthoring({ ...model, nodes: [...model.nodes, ...rawNodes], edges: [...model.edges, ...edges] });
    if (valid.status === 'invalid') {
      this.#set({ diagnostics: valid.diagnostics, error: 'authoring.invalid-group' });
      return false;
    }
    return this.apply('Insert complete construct group', [
      ...valid.model.nodes.filter((node) => !model.nodes.some((before) => before.id === node.id)).map((node) => ({ kind: 'node.insert' as const, node })),
      ...valid.model.edges.filter((edge) => !model.edges.some((before) => before.id === edge.id)).map((edge) => ({ kind: 'edge.connect' as const, edge })),
    ]);
  }
  remove(id: string, repairs: readonly WorkflowIntent[] = []) {
    return this.apply('Remove ' + id, [...repairs, this.#snapshot.model?.nodes.some((node) => node.id === id) ? { kind: 'node.delete', id } : { kind: 'edge.disconnect', id }]);
  }
  proposeMetadata(raw: unknown) {
    const model = this.#snapshot.model;
    if (!model || !raw || typeof raw !== 'object') return false;
    const checked = validateAuthoring({ ...model, inputs: Reflect.get(raw, 'inputs'), dependencies: Reflect.get(raw, 'dependencies') });
    if (checked.status === 'invalid') {
      this.#set({ diagnostics: checked.diagnostics, error: 'authoring.invalid-edit' });
      return false;
    }
    return this.apply('Typed model metadata', [
      { kind: 'inputs', inputs: checked.model.inputs },
      { kind: 'dependencies', dependencies: checked.model.dependencies },
    ]);
  }
  replace(id: string, raw: unknown) {
    const model = this.#snapshot.model;
    if (!model || !raw || typeof raw !== 'object' || Reflect.get(raw, 'id') === id) return false;
    const replacementId = Reflect.get(raw, 'id');
    if (typeof replacementId !== 'string') return false;
    const map = new Map([[id, replacementId]]),
      nodes = model.nodes.map((node) => (node.id === id ? raw : rewriteNodeReferences(node, map))),
      edges = model.edges.map((edge) => rewriteEdgeReferences(edge, map)),
      valid = validateAuthoring({ ...model, start: model.start === id ? replacementId : model.start, nodes, edges });
    if (valid.status === 'invalid') {
      this.#set({ diagnostics: valid.diagnostics, error: 'authoring.invalid-replacement' });
      return false;
    }
    if (model.start === id) {
      this.#set({ error: 'authoring.start-replacement-requires-new-lineage' });
      return false;
    }
    const intents: WorkflowIntent[] = [{ kind: 'node.replace', id, node: valid.model.nodes.find((node) => node.id === replacementId)! }];
    for (const node of valid.model.nodes) {
      if (node.id !== replacementId && canonicalJson(node) !== canonicalJson(model.nodes.find((before) => before.id === node.id))) intents.push({ kind: 'node.properties', node });
    }
    for (const edge of valid.model.edges)
      if (canonicalJson(edge) !== canonicalJson(model.edges.find((before) => before.id === edge.id))) intents.push({ kind: 'edge.reconnect', edge });
    return this.apply('Replace semantic operation', intents);
  }
  duplicate(id: string) {
    const model = this.#snapshot.model;
    if (!model) return false;
    const selected = new Set<string>(),
      visit = (nodeId: string) => {
        if (selected.has(nodeId)) return;
        const node = model.nodes.find((node) => node.id === nodeId);
        if (!node) return;
        selected.add(nodeId);
        for (const child of contained(node)) visit(child);
        if (node.kind === 'parallel') for (const join of model.nodes.filter((item) => item.kind === 'join' && item.parallel === node.id)) visit(join.id);
      };
    visit(id);
    if (!selected.size) return false;
    const map = new Map([...selected].map((old) => [old, this.mintId()])),
      intents: WorkflowIntent[] = [];
    for (const node of model.nodes) if (selected.has(node.id)) intents.push({ kind: 'node.insert', node: { ...rewriteNodeReferences(node, map), id: map.get(node.id)! } });
    for (const edge of model.edges) if (selected.has(edge.from)) intents.push({ kind: 'edge.connect', edge: { ...rewriteEdgeReferences(edge, map), id: this.mintId('edge') } });
    return this.apply('Duplicate complete subtree', intents);
  }
  removeAndRedirect(id: string, replacementId: string) {
    const model = this.#snapshot.model;
    if (!model || id === replacementId || !model.nodes.some((node) => node.id === replacementId) || model.start === id) return false;
    const map = new Map([[id, replacementId]]),
      repairs: WorkflowIntent[] = [];
    for (const node of model.nodes) {
      if (node.id === id) continue;
      const changed = rewriteNodeReferences(node, map);
      if (canonicalJson(changed) !== canonicalJson(node)) repairs.push({ kind: 'node.properties', node: changed });
    }
    for (const edge of model.edges)
      if (edge.from === id) repairs.push({ kind: 'edge.disconnect', id: edge.id });
      else if (edge.to === id) repairs.push({ kind: 'edge.reconnect', edge: rewriteEdgeReferences(edge, map) });
    return this.remove(id, repairs);
  }
  exportModel() {
    const model = this.#snapshot.model;
    if (!model) throw new Error('authoring.unavailable');
    return canonicalJson({ ...model, semanticHash: semanticIdentity(model) });
  }
  exportPackage() {
    return canonicalJson({
      format: this.options.packageFormat ?? WORKFLOW_PACKAGE_FORMAT,
      model: JSON.parse(this.exportModel()),
      presentation: this.#snapshot.presentation,
      sources: this.#snapshot.sources,
    });
  }
  #decodeImport(text: string) {
    if (text.length > MODEL_BOUNDS['workflow.model.maxSemanticJsonBytes'] + MODEL_BOUNDS['workflow.layout.maxJsonBytes'] + 65536) throw new Error('import bound');
    const raw = JSON.parse(text);
    if (raw && raw.format === (this.options.packageFormat ?? WORKFLOW_PACKAGE_FORMAT)) {
      if (Object.keys(raw).some((key) => !['format', 'model', 'presentation', 'sources'].includes(key))) throw new Error('import fields');
      const valid = validateAuthoring(raw.model);
      if (valid.status === 'invalid' || !presentationValid(raw.presentation, valid.model) || !sourcesValid(raw.sources, valid.model)) throw new Error('import metadata');
      return { model: valid.model, presentation: raw.presentation, sources: raw.sources } satisfies Frame;
    }
    const valid = boundedImport(text);
    if (valid.status === 'invalid') {
      this.#set({ diagnostics: valid.diagnostics });
      throw new Error('model import');
    }
    return { model: valid.model, presentation: null, sources: null };
  }
  previewImport(text: string) {
    try {
      return this.#decodeImport(text).model;
    } catch {
      this.#set({ error: 'authoring.unsupported-import' });
      return null;
    }
  }
  importModel(text: string) {
    if (!this.allowed('edit') || !this.#snapshot.model) return false;
    let decoded: { model: WorkflowModel; presentation: Presentation | null; sources: readonly SourceMapping[] | null };
    try {
      decoded = this.#decodeImport(text);
    } catch {
      this.#set({ error: 'authoring.unsupported-import' });
      return false;
    }
    const model = decoded.model;
    if (
      model.modelId !== this.#snapshot.model.modelId ||
      (model.baseRevision !== this.#snapshot.context?.serverRevision && semanticIdentity(model) !== semanticIdentity(this.#snapshot.model))
    ) {
      this.#set({ error: 'authoring.import-lineage-or-base' });
      return false;
    }
    for (const node of model.nodes) {
      const prior = this.#snapshot.model.nodes.find((item) => item.id === node.id);
      if ((!prior && this.#used.has(node.id)) || (prior && operationIdentity(prior) !== operationIdentity(node))) {
        this.#set({ error: 'authoring.reused-or-changed-operation-id' });
        return false;
      }
    }
    for (const edge of model.edges)
      if (!this.#snapshot.model.edges.some((item) => item.id === edge.id) && this.#used.has(edge.id)) {
        this.#set({ error: 'authoring.reused-id' });
        return false;
      }
    for (const node of model.nodes) this.#used.add(node.id);
    for (const edge of model.edges) this.#used.add(edge.id);
    this.#changed({ model, presentation: decoded.presentation ?? this.#snapshot.presentation, sources: decoded.sources ?? this.#snapshot.sources });
    return true;
  }
  /** What the draft changed against `model` (the current base). */
  diff(model: WorkflowModel) {
    return this.#snapshot.model ? workflowDiff(model, this.#snapshot.model) : null;
  }
  /** What taking `model` over (an import, a recovered draft) would change in the draft. */
  diffTo(model: WorkflowModel) {
    return this.#snapshot.model ? workflowDiff(this.#snapshot.model, model) : null;
  }
  #recoveryConflict() {
    return !!this.#snapshot.recovery && this.#recoveryFrame?.serverRevision !== this.#snapshot.context?.serverRevision;
  }
  #queueDraft(signal?: AbortSignal) {
    if (this.#recoveryConflict()) return;
    const s = this.#snapshot;
    if (!s.context || !s.model || !this.ports.storage) {
      this.#set({ draftStatus: 'unavailable' });
      return;
    }
    const namespace = s.context.namespace,
      value = canonicalJson({
        version: 1,
        scopeKey: s.context.scopeKey,
        serverRevision: s.context.serverRevision,
        model: s.model,
        presentation: s.presentation,
        sources: s.sources,
        usedIds: [...this.#used],
        saveTarget: this.#saveTarget,
      });
    this.#set({ draftStatus: 'saving' });
    this.#persist = this.#persist
      .then(async () => {
        if (this.#snapshot.context?.namespace !== namespace || this.#recoveryConflict()) return;
        await this.ports.storage!.setItem(namespace, value, signal);
        if (this.#snapshot.context?.namespace === namespace) this.#set({ draftStatus: 'ready' });
      })
      .catch(() => {
        if (this.#snapshot.context?.namespace === namespace) this.#set({ draftStatus: 'unavailable', ...(signal?.aborted ? {} : { error: 'authoring.storage-unavailable' }) });
      });
  }
  recover() {
    this.#persist = this.#persist.then(() => this.#readDraft());
    return this.#persist;
  }
  async #readDraft() {
    const context = this.#snapshot.context;
    if (!context || !this.ports.storage) return;
    try {
      const text = await this.ports.storage.getItem(context.namespace);
      if (!text) return;
      if (text.length > MODEL_BOUNDS['workflow.model.maxSemanticJsonBytes'] + MODEL_BOUNDS['workflow.layout.maxJsonBytes'] + 65536) throw new Error('draft bound');
      const raw = JSON.parse(text),
        model = validateAuthoring(raw.model);
      if (raw.version !== 1 || raw.scopeKey !== context.scopeKey || model.status === 'invalid' || model.model.modelId !== context.model.modelId) throw new Error('draft scope');
      if (this.#snapshot.context?.scopeKey !== context.scopeKey) return;
      if (
        !Array.isArray(raw.usedIds) ||
        raw.usedIds.length > 4096 ||
        raw.usedIds.some((id: unknown) => typeof id !== 'string') ||
        !presentationValid(raw.presentation, model.model) ||
        !sourcesValid(raw.sources, model.model)
      )
        throw new Error('draft metadata');
      this.#recoveryFrame = { serverRevision: raw.serverRevision, model: model.model, presentation: raw.presentation, sources: raw.sources };
      this.#recoveryLedger = raw.usedIds;
      if (
        raw.saveTarget &&
        raw.saveTarget.scopeKey === context.scopeKey &&
        typeof raw.saveTarget.operationId === 'string' &&
        typeof raw.saveTarget.hash === 'string' &&
        /^[a-f0-9]{64}$/.test(raw.saveTarget.hash) &&
        typeof raw.saveTarget.presentation === 'string' &&
        typeof raw.saveTarget.sources === 'string'
      ) {
        this.#saveTarget = raw.saveTarget;
        this.#saveStarted = true;
        this.#set({ save: { status: 'unknown', operationId: raw.saveTarget.operationId } });
      }
      this.#set({
        recovery: model.model,
        draftStatus: raw.serverRevision === context.serverRevision ? 'recoverable' : 'conflict',
        error: raw.serverRevision === context.serverRevision ? null : 'authoring.stale-draft-base',
      });
    } catch {
      this.#set({ draftStatus: 'unavailable', error: 'authoring.invalid-private-draft' });
    }
  }
  restoreRecovery() {
    const recovery = this.#snapshot.recovery;
    if (!recovery || this.#recoveryConflict() || !this.allowed('edit')) return false;
    const frame = this.#recoveryFrame;
    const restored = this.importModel(
      canonicalJson(
        frame ? { format: this.options.packageFormat ?? WORKFLOW_PACKAGE_FORMAT, model: recovery, presentation: frame.presentation, sources: frame.sources } : recovery,
      ),
    );
    if (restored) {
      for (const id of this.#recoveryLedger) this.#used.add(id);
      this.#set({ recovery: null, draftStatus: 'ready' });
      this.#queueDraft();
    }
    return restored;
  }
  async #releasePrepare(target: { scopeKey: string; hash: string; operationId: string; presentation: string; sources: string }, reason: string | SaveResult, signal?: AbortSignal) {
    // The protected write may still own the target. Never publish held until its exact CAS closes.
    await this.#persist;
    if (this.#saveTarget !== target || this.#snapshot.context?.scopeKey !== target.scopeKey) return null;
    try {
      if (signal?.aborted) throw Error('authoring.cancelled');
      if (
        this.ports.releasePrepared &&
        !(await (signal
          ? this.ports.releasePrepared(target.scopeKey, target.operationId, signal)
          : this.#bounded(new AbortController(), (abort) => this.ports.releasePrepared!(target.scopeKey, target.operationId, abort))))
      )
        throw Error('authoring.retention-blocked');
    } catch {
      if (this.#saveTarget === target && this.#snapshot.context?.scopeKey === target.scopeKey)
        this.#set({ save: { status: 'unknown', operationId: target.operationId, reason: 'retention-blocked' }, error: 'authoring.retention-blocked' });
      return null;
    }
    if (this.#saveTarget !== target || this.#snapshot.context?.scopeKey !== target.scopeKey) return null;
    return this.#acceptSave(typeof reason === 'string' ? { status: 'held', operationId: target.operationId, reason, dispatched: false } : reason, target, true, signal);
  }
  async save() {
    const s = this.#snapshot;
    if (!s.model || !s.context || !this.allowed('save') || !this.ports.save) {
      this.#set({ error: 'authoring.save-unavailable' });
      return null;
    }
    const checked = validateAuthoring(s.model);
    if (checked.status === 'invalid') {
      this.#set({ diagnostics: checked.diagnostics });
      return null;
    }
    const operationId = this.newId(),
      hash = semanticIdentity(s.model),
      target = { scopeKey: s.context.scopeKey, hash, operationId, presentation: canonicalJson(s.presentation), sources: canonicalJson(s.sources) },
      generation = this.#generation,
      controller = new AbortController();
    this.#request?.abort();
    this.#request = controller;
    this.#saveTarget = target;
    this.#saveDispatched = false;
    this.#saveStarted = false;
    let dispatched = false;
    this.#set({ save: { status: 'pending', operationId }, error: null });
    try {
      // One deadline covers the queued protected draft, original retention and gateway dispatch;
      // onDispatch restarts it once for the response and its readback confirmation.
      // The bounded owner may return before a noncooperative dependency settles; its aborted
      // signal and target identity must still fence every late storage write and onDispatch.
      const result = await this.#bounded(controller, async (signal, restartDeadline) => {
        this.#queueDraft(signal);
        await this.#persist;
        const assertLive = () => {
          if (signal.aborted || this.#saveTarget !== target || generation !== this.#generation || this.#snapshot.context?.scopeKey !== target.scopeKey)
            throw Error('authoring.cancelled');
        };
        assertLive();
        if (this.#snapshot.draftStatus !== 'ready') throw Error('authoring.storage-unavailable');
        this.#saveStarted = true;
        const received = await this.ports.save!(
          {
            scopeKey: target.scopeKey,
            operationId,
            onDispatch: () => {
              assertLive();
              dispatched = true;
              this.#saveDispatched = true;
              restartDeadline();
            },
            model: s.model!,
            semanticHash: hash,
            baseRevision: s.context!.serverRevision,
            presentation: s.presentation,
            sources: s.sources,
          },
          signal,
        );
        if (generation !== this.#generation || this.#snapshot.context?.scopeKey !== target.scopeKey || this.#saveTarget !== target) return received;
        return this.#acceptSave(received, target, false, signal);
      });
      return result;
    } catch (error) {
      if (this.#saveTarget === target && this.#snapshot.context?.scopeKey === target.scopeKey) {
        if (controller.signal.aborted && !dispatched && !this.#saveDispatched)
          this.#set({ save: { status: 'unknown', operationId, reason: 'preparation-cancelled' }, error: 'authoring.cancelled' });
        else if (!this.#saveStarted) this.#set({ save: { status: 'unknown', operationId, reason: 'retention-blocked' }, error: 'authoring.storage-unavailable' });
        else this.#set({ save: { status: 'unknown', operationId }, error: dispatched || this.#saveDispatched ? 'authoring.save-unknown' : 'authoring.retention-blocked' });
      }
      return null;
    } finally {
      if (this.#request === controller) this.#request = null;
    }
  }
  async #acceptSave(
    result: SaveResult,
    target: { scopeKey: string; hash: string; operationId: string; presentation: string; sources: string },
    preparationReleased = false,
    signal?: AbortSignal,
  ): Promise<SaveResult | null> {
    if (signal?.aborted) throw new Error('authoring.cancelled');
    if (result.operationId !== target.operationId || (result.status === 'held' && result.dispatched !== false)) throw new Error('authoring.operation-binding');
    if (!preparationReleased && 'dispatched' in result && result.dispatched === false && !(result.status === 'held' && result.reason === 'released-undispatched'))
      return this.#releasePrepare(target, result, signal);
    if (result.status === 'pending' || result.status === 'unknown') this.#saveDispatched = true;
    if (result.status === 'conflict' && (validateWorkflowModel(result.current).status === 'invalid' || result.current.modelId !== this.#snapshot.model?.modelId))
      throw new Error('authoring.conflict-binding');
    if (result.status === 'saved') {
      const valid = validateAuthoring(result.model);
      if (valid.status === 'invalid' || semanticIdentity(valid.model) !== target.hash || result.revision !== result.model.revision || !result.reference)
        throw new Error('authoring.save-readback');
      if (this.ports.closeSave) await this.ports.closeSave(target.scopeKey, target.operationId, signal ?? new AbortController().signal);
      if (signal?.aborted) throw new Error('authoring.cancelled');
      if (this.#saveTarget !== target || this.#snapshot.context?.scopeKey !== target.scopeKey) return result;
      this.#set({
        save: result,
        dirty:
          !this.#snapshot.model ||
          semanticIdentity(this.#snapshot.model) !== target.hash ||
          canonicalJson(this.#snapshot.presentation) !== target.presentation ||
          canonicalJson(this.#snapshot.sources) !== target.sources,
        context: {
          ...this.#snapshot.context!,
          serverRevision: result.revision,
          model: result.model,
          ...(result.superseded ? { capability: { ...this.#snapshot.context!.capability, status: 'stale' } } : {}),
        },
        error: null,
      });
    } else
      this.#set({
        save: result,
        error:
          result.status === 'unknown' && result.reason === 'retention-blocked'
            ? 'authoring.retention-blocked'
            : result.status === 'conflict'
              ? 'authoring.stale-base'
              : result.status === 'denied'
                ? 'authoring.permission-unavailable'
                : result.status === 'unavailable'
                  ? 'authoring.save-unavailable'
                  : null,
      });
    if (result.status === 'denied' || result.status === 'conflict')
      this.#set({ context: { ...this.#snapshot.context!, capability: { ...this.#snapshot.context!.capability, status: result.status === 'denied' ? 'unavailable' : 'stale' } } });
    if (!['unknown', 'pending'].includes(result.status)) this.#saveTarget = null;
    this.#queueDraft(signal);
    await this.#persist;
    return result;
  }
  async lookupSave() {
    const target = this.#saveTarget;
    if (!target || !this.ports.lookupSave || this.#snapshot.context?.scopeKey !== target.scopeKey) {
      this.#set({ error: 'authoring.lookup-unavailable' });
      return;
    }
    const controller = new AbortController();
    this.#request?.abort();
    this.#request = controller;
    try {
      if (!this.#saveStarted) {
        await this.#bounded(controller, (signal) => this.#releasePrepare(target, 'cancelled-before-dispatch', signal));
        return;
      }
      const result = await this.#bounded(controller, (signal) => this.ports.lookupSave!(target.scopeKey, target.operationId, signal));
      if (this.#snapshot.context?.scopeKey === target.scopeKey) await this.#acceptSave(result, target);
    } catch (error) {
      if (error instanceof Interrupted) return;
      this.#set({ error: 'authoring.lookup-unavailable' });
    }
  }
  async simulate(facts: unknown, scenarioRef: string) {
    const s = this.#snapshot;
    if (!s.model || !s.context || !this.allowed('simulate') || !this.ports.simulate) {
      this.#set({ error: 'authoring.simulation-unavailable' });
      return;
    }
    const generation = this.#generation,
      controller = new AbortController();
    this.#request?.abort();
    this.#request = controller;
    const hash = semanticIdentity(s.model);
    try {
      const result = await this.#bounded(controller, (signal) =>
        this.ports.simulate!({ scopeKey: s.context!.scopeKey, model: s.model!, semanticHash: hash, facts, scenarioRef }, signal),
      );
      if (generation !== this.#generation || controller.signal.aborted) return;
      if (
        result.semanticHash !== hash ||
        result.scenarioRef !== scenarioRef ||
        result.provenance !== 'SIMULATED' ||
        result.trace.some((event) => !s.model!.nodes.some((node) => node.id === event.nodeId))
      )
        throw new Error('simulation binding');
      this.#set({ simulation: result, error: null });
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation) this.#set({ error: 'authoring.simulation-unavailable' });
    }
  }
  async inspect(executionRef: string) {
    const s = this.#snapshot;
    if (!s.context || !this.allowed('inspect') || !this.ports.inspect) {
      this.#set({ error: 'authoring.inspection-unavailable' });
      return;
    }
    const generation = this.#generation,
      controller = new AbortController();
    this.#request?.abort();
    this.#request = controller;
    try {
      const result = await this.#bounded(controller, (signal) => this.ports.inspect!(s.context!.scopeKey, executionRef, signal)),
        valid = validateAuthoring(result.model);
      if (generation !== this.#generation || controller.signal.aborted) return;
      if (
        valid.status === 'invalid' ||
        result.executionRef !== executionRef ||
        semanticIdentity(valid.model) !== result.semanticHash ||
        result.modelRevision !== result.model.revision ||
        result.events.some((event) => !result.model.nodes.some((node) => node.id === event.nodeId))
      )
        throw new Error('inspection binding');
      this.#set({ inspection: result, error: null });
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation) this.#set({ error: 'authoring.inspection-unavailable' });
    }
  }
  cancel() {
    this.#request?.abort();
    this.#set({
      ...(this.#snapshot.save?.status === 'pending' ? { save: { status: 'unknown' as const, operationId: this.#snapshot.save.operationId } } : {}),
      error: 'authoring.cancelled',
    });
  }
  async refreshCurrent() {
    const context = this.#snapshot.context;
    if (!context || !this.ports.current) {
      this.#set({ error: 'authoring.current-authority-unavailable' });
      return;
    }
    const generation = this.#generation,
      controller = new AbortController();
    this.#request?.abort();
    this.#request = controller;
    try {
      const current = await this.#bounded(controller, (signal) => this.ports.current!(context.scopeKey, signal)),
        valid = validateWorkflowModel(current.model);
      if (generation !== this.#generation) return;
      if (
        current.scopeKey !== context.scopeKey ||
        current.namespace !== context.namespace ||
        valid.status === 'invalid' ||
        current.model.modelId !== context.model.modelId ||
        current.serverRevision !== current.model.revision ||
        !presentationValid(current.presentation ?? emptyPresentation, current.model) ||
        !sourcesValid(current.sources, current.model)
      )
        throw new Error('current binding');
      this.#set({
        current,
        context: {
          ...context,
          capability:
            current.capability.status === 'current' && current.serverRevision === context.serverRevision ? current.capability : { ...current.capability, status: 'stale' },
        },
        error: null,
      });
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation)
        this.#set({ error: 'authoring.current-authority-unavailable', context: { ...context, capability: { ...context.capability, status: 'unavailable' } } });
    }
  }
  resolveCurrent(keepLocal: boolean) {
    const s = this.#snapshot,
      current = s.current;
    if (!current || !s.model || current.capability.status !== 'current' || !current.capability.allowed.includes('edit') || ['pending', 'unknown'].includes(s.save?.status ?? ''))
      return false;
    const model = keepLocal ? { ...s.model, baseRevision: current.serverRevision, revision: Math.max(s.model.revision, current.serverRevision) + 1 } : current.model;
    const candidate = { ...model };
    if (keepLocal) delete candidate.semanticHash;
    const valid = validateAuthoring(candidate);
    if (valid.status === 'invalid') {
      this.#set({ diagnostics: valid.diagnostics });
      return false;
    }
    if (keepLocal)
      for (const node of valid.model.nodes) {
        const prior = current.model.nodes.find((before) => before.id === node.id);
        if (prior && operationIdentity(prior) !== operationIdentity(node)) {
          this.#set({ error: 'authoring.new-operation-id' });
          return false;
        }
      }
    for (const node of valid.model.nodes) this.#used.add(node.id);
    for (const edge of valid.model.edges) this.#used.add(edge.id);
    this.#saveTarget = null;
    this.#set({ context: current, current: null, save: null, recovery: null });
    this.#changed({ model: valid.model, presentation: keepLocal ? s.presentation : (current.presentation ?? emptyPresentation), sources: keepLocal ? s.sources : current.sources });
    return true;
  }
  revoke(wipe = false) {
    this.#generation++;
    this.#request?.abort();
    const namespace = this.#snapshot.context?.namespace;
    this.#set({ ...initial, error: 'authoring.permission-unavailable' });
    if (wipe && namespace && this.ports.storage) {
      this.#persist = this.#persist
        .then(() => this.ports.storage!.removeItem(namespace))
        .catch(() => {
          this.#set({ error: 'authoring.storage-unavailable' });
        });
    }
  }
}
