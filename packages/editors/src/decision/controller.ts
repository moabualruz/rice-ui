import { canonicalJson, isActivatableEvaluator, MODEL_BOUNDS, validateAuthoringArtifact } from '@moabualruz/rice-flow-model';
import { Interrupted } from '../interrupted.js';
import { applyDecisionIntents, semanticIds } from './commands.js';
import type {
  DecisionAction,
  DecisionBinding,
  DecisionContext,
  DecisionIntent,
  DecisionModel,
  DecisionOperation,
  DecisionOperationTarget,
  DecisionPorts,
  DecisionPresentation,
  DecisionProposal,
  DecisionSnapshot,
  DecisionTable,
  GovernanceInput,
  GovernancePreparation,
  ScenarioRef,
} from './types.js';
import {
  bindingOf,
  contextValid,
  decisionDiff,
  decisionIdentity,
  decisionImport,
  documentDigest,
  emptyDecisionPresentation,
  presentationValid,
  sameBinding,
  validateDecisionAuthoring,
} from './validation.js';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const frozen = <T>(value: T): T => {
  if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) frozen(entry);
    Object.freeze(value);
  }
  return value;
};
type Frame = { model: DecisionModel; presentation: DecisionPresentation; sources: DecisionContext['sources'] };
type OperationTarget = DecisionOperationTarget;
function recoveryConflict({ recovery, context }: DecisionSnapshot) {
  const draft = recovery as Pick<DecisionContext, 'serverRevision' | 'configurationRevision'> | null;
  return !!draft && (draft.serverRevision !== context?.serverRevision || draft.configurationRevision !== context?.configurationRevision);
}
const initial: DecisionSnapshot = {
  context: null,
  current: null,
  model: null,
  presentation: emptyDecisionPresentation,
  sources: [],
  selectedTable: null,
  selectedRule: null,
  proposal: null,
  raw: {},
  semanticHash: null,
  diagnostics: [],
  dirty: false,
  canUndo: false,
  canRedo: false,
  storage: 'unavailable',
  recovery: null,
  validation: null,
  simulation: null,
  preparation: null,
  preparedRequest: null,
  operation: null,
  inspection: null,
  error: null,
  busy: null,
};
/** Portable authoring only: the canonical validator and registered owner services retain evaluation and release authority. */
export class DecisionEditor {
  #state: DecisionSnapshot = initial;
  readonly #listeners = new Set<() => void>();
  readonly #used = new Set<string>();
  #undo: Frame[] = [];
  #redo: Frame[] = [];
  #layoutUndo: DecisionPresentation[] = [];
  #layoutRedo: DecisionPresentation[] = [];
  #generation = 0;
  #request: AbortController | null = null;
  #persist = Promise.resolve();
  #pending: OperationTarget | null = null;
  #restorePending = false;
  #saveStarted = false;
  constructor(
    context: DecisionContext | null,
    readonly newId: () => string,
    readonly ports: DecisionPorts = {},
  ) {
    if (context) {
      if (!contextValid(context)) throw new Error('decision.invalid-owned-context');
      const captured = frozen(copy(context));
      for (const id of semanticIds(context.model)) this.#used.add(id);
      this.#state = frozen({
        ...initial,
        context: captured,
        model: captured.model,
        presentation: captured.presentation ?? emptyDecisionPresentation,
        sources: captured.sources,
        semanticHash: decisionIdentity(captured.model),
        storage: ports.storage ? 'ready' : 'unavailable',
      });
    }
  }
  snapshot = () => this.#state;
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  #set(patch: Partial<DecisionSnapshot>) {
    const next = { ...this.#state, ...copy(patch) };
    if (recoveryConflict(next)) next.storage = 'conflict';
    this.#state = frozen(next);
    for (const listener of this.#listeners) listener();
  }
  allowed(action: DecisionAction) {
    const c = this.#state.context;
    if (!c || !this.#state.model || !c.capability.allowed.includes(action) || !c.catalogue.reference) return false;
    const current = c.capability.status === 'current' && c.catalogue.status === 'current';
    if (action === 'edit') return current || (c.capability.status === 'stale' && c.capability.offlineEditing && c.catalogue.status === 'current');
    if (!current || this.#state.busy) return false;
    if (action === 'save') return !!this.ports.save && !this.#pending;
    if (action === 'validate') return !!this.ports.validate;
    if (action === 'simulate') return !!this.ports.simulate;
    if (action === 'inspect') return !!this.ports.inspect;
    return !!this.ports.prepareGovernance && !!this.ports.commitGovernance && !this.#pending;
  }
  #catalogueDiagnostics(model: DecisionModel) {
    const c = this.#state.context?.catalogue,
      diagnostics: import('./types.js').ModelDiagnostic[] = [];
    if (!c || c.status !== 'current') return [{ path: [], code: 'decision.catalogue-unavailable', message: 'Current profile catalogue is unavailable' }];
    for (const [index, input] of model.inputs.entries())
      if (!c.types.includes(input.type))
        diagnostics.push({ path: ['inputs', index, 'type'], code: 'decision.unsupported-type', message: 'The current catalogue does not support this type' });
    for (const [index, table] of model.decisions.entries()) {
      if (!c.hitPolicies.includes(table.hitPolicy))
        diagnostics.push({
          path: ['decisions', index, 'hitPolicy'],
          decisionId: table.id,
          code: 'decision.unsupported-policy',
          message: 'The current catalogue does not support this hit policy',
        });
      for (const [at, output] of table.outputs.entries())
        if (!c.types.includes(output.type))
          diagnostics.push({
            path: ['decisions', index, 'outputs', at, 'type'],
            decisionId: table.id,
            code: 'decision.unsupported-type',
            message: 'The current catalogue does not support this output type',
          });
      for (const [at, rule] of table.rules.entries())
        for (const [cell, condition] of rule.when.entries())
          if (!c.tests.includes(condition.test.op))
            diagnostics.push({
              path: ['decisions', index, 'rules', at, 'when', cell, 'test', 'op'],
              decisionId: table.id,
              ruleId: rule.id,
              code: 'decision.unsupported-test',
              message: 'The current catalogue does not support this structured test',
            });
    }
    return diagnostics.slice(0, MODEL_BOUNDS['validation.report.maxDiagnostics']);
  }
  mintId(kind: 'table' | 'rule' | 'output' = 'table') {
    return kind + '.' + this.newId();
  }
  binding() {
    const s = this.#state;
    return s.context && s.model ? bindingOf(s.context, s.model, s.presentation, s.sources) : null;
  }
  select(tableId: string | null, ruleId: string | null = null) {
    const table = this.#state.model?.decisions.find((table) => table.id === tableId);
    if ((tableId !== null && !table) || (ruleId !== null && !table?.rules.some((rule) => rule.id === ruleId))) return;
    this.#set({ selectedTable: tableId, selectedRule: ruleId });
  }
  #frame(): Frame {
    if (!this.#state.model) throw new Error('decision.unavailable');
    return copy({ model: this.#state.model, presentation: this.#state.presentation, sources: this.#state.sources });
  }
  #changed(frame: Frame) {
    this.#generation++;
    this.#request?.abort();
    const current = this.#state.model;
    if (current) for (const id of semanticIds(current)) this.#used.add(id);
    for (const id of semanticIds(frame.model)) this.#used.add(id);
    this.#set({
      ...frame,
      semanticHash: decisionIdentity(frame.model),
      dirty: true,
      canUndo: this.#undo.length > 0,
      canRedo: this.#redo.length > 0,
      validation: null,
      simulation: null,
      preparation: null,
      preparedRequest: null,
      inspection: null,
      diagnostics: [],
      error: null,
    });
    this.#queueDraft();
  }
  apply(_label: string, intents: readonly DecisionIntent[]) {
    const s = this.#state;
    if (!s.model || !s.context || !this.allowed('edit')) {
      this.#set({ error: 'decision.edit-unavailable' });
      return false;
    }
    const result = applyDecisionIntents(s.model, intents, this.#used, s.context.serverRevision);
    if (result.status === 'invalid') {
      this.#set({ diagnostics: result.diagnostics, error: 'decision.invalid-edit' });
      return false;
    }
    const unsupported = this.#catalogueDiagnostics(result.model);
    if (unsupported.length) {
      this.#set({ diagnostics: unsupported, error: 'decision.unsupported-capability' });
      return false;
    }
    this.#undo.push(this.#frame());
    if (this.#undo.length > 64) this.#undo.shift();
    this.#redo = [];
    this.#changed({ ...this.#frame(), model: result.model });
    return true;
  }
  propose(proposal: Omit<DecisionProposal, 'revision'>) {
    if (!this.#state.model) return;
    this.#set({ proposal: { ...proposal, revision: this.#state.model.revision } });
    this.#queueDraft();
  }
  patchProposal(value: unknown) {
    if (!this.#state.proposal) return;
    this.#set({ proposal: { ...this.#state.proposal, value } });
    this.#queueDraft();
  }
  applyProposal() {
    const s = this.#state,
      p = s.proposal;
    if (!p || !s.model || !s.context) return false;
    if (p.revision !== s.model.revision) {
      this.#set({ error: 'decision.stale-form' });
      return false;
    }
    let applied = false;
    if (p.kind === 'model') applied = this.importModel(canonicalJson(p.value));
    else if (p.kind === 'inputs') applied = this.apply('Model inputs', [{ kind: 'inputs', inputs: p.value as DecisionModel['inputs'] }]);
    else if (p.kind === 'context') applied = this.apply('Recorded context', [{ kind: 'context', context: p.value as DecisionModel['context'] }]);
    else if (p.kind === 'table') {
      const table = p.value as DecisionTable;
      applied = this.apply('Complete table', [
        s.model.decisions.some((old) => old.id === table.id) ? { kind: 'table.replace', id: table.id, table } : { kind: 'table.insert', table },
      ]);
    } else if (p.tableId) {
      const rule = p.value as DecisionTable['rules'][number],
        table = s.model.decisions.find((table) => table.id === p.tableId);
      applied = this.apply('Complete rule', [
        table?.rules.some((old) => old.id === rule.id) ? { kind: 'rule.replace', tableId: p.tableId, id: rule.id, rule } : { kind: 'rule.insert', tableId: p.tableId, rule },
      ]);
    }
    if (applied) {
      this.#set({ proposal: null });
      this.#queueDraft();
    }
    return applied;
  }
  raw(key: string, value: string) {
    if (
      ![
        'import',
        'export',
        'facts',
        'scenarioId',
        'scenarioVersion',
        'scenarioHash',
        'execution',
        'verdict',
        'releaseRef',
        'reviewRef',
        'impactRef',
        'effectivityFrom',
        'effectivityUntil',
        'reason',
      ].includes(key) ||
      value.length > 262144
    )
      return;
    const simulation = ['facts', 'scenarioId', 'scenarioVersion', 'scenarioHash'].includes(key),
      governance = ['verdict', 'releaseRef', 'reviewRef', 'impactRef', 'effectivityFrom', 'effectivityUntil', 'reason'].includes(key);
    if (simulation || governance) {
      this.#generation++;
      this.#request?.abort();
    }
    this.#set({ raw: { ...this.#state.raw, [key]: value }, ...(simulation ? { simulation: null } : {}), ...(governance ? { preparation: null, preparedRequest: null } : {}) });
    this.#queueDraft();
  }
  #history(frame: Frame) {
    if (!this.#state.model || !this.#state.context) return;
    const model = { ...frame.model, revision: this.#state.model.revision + 1, baseRevision: this.#state.context.serverRevision };
    delete model.semanticHash;
    this.#changed({ ...frame, model });
  }
  undo() {
    if (!this.allowed('edit') || !this.#undo.length) return;
    this.#redo.push(this.#frame());
    this.#history(this.#undo.pop()!);
  }
  redo() {
    if (!this.allowed('edit') || !this.#redo.length) return;
    this.#undo.push(this.#frame());
    this.#history(this.#redo.pop()!);
  }
  layout(presentation: DecisionPresentation) {
    if (!this.allowed('edit') || !presentationValid(presentation)) return false;
    this.#generation++;
    this.#request?.abort();
    this.#layoutUndo.push(this.#state.presentation);
    if (this.#layoutUndo.length > 64) this.#layoutUndo.shift();
    this.#layoutRedo = [];
    this.#set({ presentation: { ...presentation, revision: this.#state.presentation.revision + 1 }, dirty: true, preparation: null, preparedRequest: null });
    this.#queueDraft();
    return true;
  }
  undoLayout() {
    if (!this.allowed('edit')) return;
    const value = this.#layoutUndo.pop();
    if (value) {
      this.#layoutRedo.push(this.#state.presentation);
      this.#set({ presentation: value, dirty: true, preparation: null, preparedRequest: null });
      this.#queueDraft();
    }
  }
  redoLayout() {
    if (!this.allowed('edit')) return;
    const value = this.#layoutRedo.pop();
    if (value) {
      this.#layoutUndo.push(this.#state.presentation);
      this.#set({ presentation: value, dirty: true, preparation: null, preparedRequest: null });
      this.#queueDraft();
    }
  }
  sources(value: unknown) {
    const s = this.#state;
    if (!s.model || !this.allowed('edit')) return false;
    try {
      const checked = validateAuthoringArtifact({ presentation: null, decisionPresentation: s.presentation, sources: value });
      if (checked.status === 'invalid') throw Error('source');
      const artifact = checked.model;
      if (artifact.sources.some((source) => source.nodeIds.some((id) => !s.model!.decisions.some((table) => table.id === id)))) throw Error('source');
      this.#undo.push(this.#frame());
      if (this.#undo.length > 64) this.#undo.shift();
      this.#redo = [];
      this.#changed({ ...this.#frame(), sources: artifact.sources });
      return true;
    } catch {
      this.#set({ error: 'decision.invalid-source-mapping' });
      return false;
    }
  }
  importModel(text: string) {
    const s = this.#state;
    if (!s.model || !s.context || !this.allowed('edit')) return false;
    const result = decisionImport(text);
    if (result.status === 'invalid') {
      this.#set({ diagnostics: result.diagnostics, error: 'decision.unsupported-import' });
      return false;
    }
    if (
      result.model.modelId !== s.model.modelId ||
      canonicalJson(result.model.profile) !== canonicalJson(s.model.profile) ||
      canonicalJson(result.model.evaluator) !== canonicalJson(s.model.evaluator) ||
      (result.model.baseRevision !== s.context.serverRevision && decisionIdentity(result.model) !== s.semanticHash)
    ) {
      this.#set({ error: 'decision.import-lineage' });
      return false;
    }
    if (!contextValid({ ...s.context, model: result.model, serverRevision: result.model.revision }) || this.#catalogueDiagnostics(result.model).length) {
      this.#set({ error: 'decision.unsupported-capability' });
      return false;
    }
    const old = semanticIds(s.model);
    for (const id of semanticIds(result.model))
      if (!old.has(id) && this.#used.has(id)) {
        this.#set({ error: 'decision.retired-identity' });
        return false;
      }
    this.#undo.push(this.#frame());
    this.#redo = [];
    this.#changed({ ...this.#frame(), model: result.model });
    return true;
  }
  exportModel() {
    return this.#state.model ? canonicalJson(this.#state.model) : '';
  }
  diff(model: DecisionModel) {
    return this.#state.model ? decisionDiff(model, this.#state.model) : null;
  }
  #queueDraft() {
    const s = this.#state;
    if (recoveryConflict(s)) return;
    if (!s.context || !s.model || !this.ports.storage) {
      this.#set({ storage: 'unavailable' });
      return;
    }
    const namespace = s.context.namespace,
      scope = s.context.scopeKey,
      value = canonicalJson({
        version: 1,
        scopeKey: scope,
        configurationId: s.context.configurationId,
        configurationRevision: s.context.configurationRevision,
        serverRevision: s.context.serverRevision,
        model: s.model,
        presentation: s.presentation,
        sources: s.sources,
        usedIds: [...this.#used],
        proposal: s.proposal,
        raw: s.raw,
        pending: this.#pending,
      });
    if (value.length > MODEL_BOUNDS['api.command.maxModelPayloadBytes'] + 131072) {
      this.#set({ storage: 'unavailable', error: 'decision.storage-bound' });
      return;
    }
    this.#set({ storage: 'saving' });
    this.#persist = this.#persist
      .then(async () => {
        if (this.#state.context?.scopeKey !== scope || recoveryConflict(this.#state)) return;
        await this.ports.storage!.setItem(namespace, value);
        if (this.#state.context?.scopeKey === scope) this.#set({ storage: 'ready' });
      })
      .catch(() => {
        if (this.#state.context?.scopeKey === scope) this.#set({ storage: 'unavailable', error: 'decision.storage-unavailable' });
      });
  }
  recover() {
    // Queue edits made while the protected read is pending behind its conflict check.
    const generation = this.#generation;
    this.#persist = this.#persist.then(() => this.#readDraft(generation));
    return this.#persist;
  }
  async #readDraft(generation: number) {
    const c = this.#state.context;
    if (!c || !this.ports.storage) return;
    try {
      const text = await this.ports.storage.getItem(c.namespace);
      if (!text) return;
      if (text.length > MODEL_BOUNDS['api.command.maxModelPayloadBytes'] + 131072) throw new Error('bound');
      const raw = JSON.parse(text),
        checked = validateDecisionAuthoring(raw.model);
      if (
        raw.version !== 1 ||
        raw.scopeKey !== c.scopeKey ||
        raw.configurationId !== c.configurationId ||
        checked.status === 'invalid' ||
        checked.model.modelId !== c.model.modelId ||
        !presentationValid(raw.presentation) ||
        !Array.isArray(raw.usedIds) ||
        raw.usedIds.length > 8192 ||
        raw.usedIds.some((id: unknown) => typeof id !== 'string') ||
        !raw.raw ||
        Array.isArray(raw.raw) ||
        typeof raw.raw !== 'object' ||
        Object.values(raw.raw).some((value) => typeof value !== 'string')
      )
        throw new Error('scope');
      if (this.#state.context?.scopeKey !== c.scopeKey) return;
      if (generation !== this.#generation) {
        if (recoveryConflict({ ...this.#state, recovery: raw })) this.#set({ recovery: raw });
        return;
      }
      if (raw.pending) {
        if (
          raw.pending.binding?.scopeKey !== c.scopeKey ||
          raw.pending.binding.configurationId !== c.configurationId ||
          typeof raw.pending.operationId !== 'string' ||
          !['saved', 'request-review', 'review', 'publish', 'activate', 'rollback'].includes(raw.pending.outcome)
        )
          throw new Error('operation');
        this.#pending = copy(raw.pending);
        this.#restorePending = true;
        this.#set({ operation: { status: 'unknown', operationId: raw.pending.operationId, binding: raw.pending.binding } });
      }
      this.#set({ recovery: raw, storage: 'recoverable' });
    } catch {
      if (generation === this.#generation) this.#set({ storage: 'unavailable', error: 'decision.invalid-private-draft' });
    }
  }
  restoreRecovery() {
    const s = this.#state,
      raw = s.recovery as {
        model: DecisionModel;
        presentation: DecisionPresentation;
        sources: DecisionContext['sources'];
        proposal: DecisionProposal | null;
        raw: Readonly<Record<string, string>>;
        usedIds: string[];
      } | null;
    if (!raw || recoveryConflict(s) || !this.allowed('edit')) return false;
    const restored = this.importModel(canonicalJson(raw.model));
    if (restored) {
      for (const id of raw.usedIds) this.#used.add(id);
      this.#set({ presentation: raw.presentation, sources: raw.sources, proposal: raw.proposal, raw: { ...raw.raw, ...s.raw }, recovery: null, storage: 'ready' });
      this.#queueDraft();
    }
    return restored;
  }
  // A save restarts the deadline at its transport boundary: protected preparation and response
  // confirmation each get the full budget, so slow custody cannot expire an answered POST.
  async #read<T>(busy: NonNullable<DecisionSnapshot['busy']>, work: (signal: AbortSignal, dispatched: () => void) => Promise<T>, controller = new AbortController()) {
    if (this.#request !== controller) this.#request?.abort();
    this.#request = controller;
    this.#set({ busy });
    let aborted = () => {},
      late = false,
      settled = false;
    const milliseconds = Math.min(120000, Math.max(10, this.ports.requestTimeoutMs ?? 30000)),
      cancelled = new Promise<never>((_resolve, reject) => {
        aborted = () => reject(late ? new Error('decision.cancelled') : new Interrupted('decision.cancelled'));
        controller.signal.addEventListener('abort', aborted, { once: true });
      });
    const expire = () => {
      late = true;
      controller.abort();
    };
    let timer = setTimeout(expire, milliseconds);
    const dispatched = () => {
      if (settled || controller.signal.aborted) return;
      clearTimeout(timer);
      timer = setTimeout(expire, milliseconds);
    };
    try {
      return await Promise.race([
        Promise.resolve().then(() => {
          if (controller.signal.aborted) throw new Error('decision.cancelled');
          return work(controller.signal, dispatched);
        }),
        cancelled,
      ]);
    } finally {
      settled = true;
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', aborted);
      if (this.#request === controller) {
        this.#request = null;
        this.#set({ busy: null });
      }
    }
  }
  async #acceptOperation(result: DecisionOperation, target: OperationTarget, preparationReleased = false): Promise<DecisionOperation | undefined> {
    if (result.operationId !== target.operationId || !sameBinding(result.binding, target.binding) || (result.status === 'held' && result.dispatched !== false))
      throw new Error('decision.operation-binding');
    if (!preparationReleased && 'dispatched' in result && result.dispatched === false && !(result.status === 'held' && result.reason === 'released-undispatched'))
      return this.#releasePrepare(target, result);
    if (result.status === 'completed' && (!result.reference || result.readback !== 'confirmed' || result.outcome !== target.outcome))
      throw new Error('decision.operation-readback');
    if (result.status === 'completed' && result.outcome === 'saved') {
      if (
        !result.current ||
        !contextValid(result.current) ||
        result.current.scopeKey !== target.binding.scopeKey ||
        decisionIdentity(result.current.model) !== target.binding.semanticHash ||
        documentDigest(result.current.presentation ?? emptyDecisionPresentation) !== target.binding.presentationHash ||
        documentDigest(result.current.sources) !== target.binding.sourcesHash
      )
        throw new Error('decision.save-readback');
      if (result.current.configurationId !== target.binding.configurationId || result.current.actorPrincipalId !== this.#state.context?.actorPrincipalId)
        throw new Error('decision.save-scope');
      if (this.ports.closeSave) await this.ports.closeSave(target.binding.scopeKey, target.operationId, new AbortController().signal);
      if (this.#pending !== target || this.#state.context?.scopeKey !== target.binding.scopeKey) return result;
      if (this.binding() && sameBinding(this.binding()!, target.binding))
        this.#set({ context: result.current, model: result.current.model, dirty: false, semanticHash: decisionIdentity(result.current.model) });
    }
    this.#set({
      operation: result,
      ...(result.status === 'unknown' && result.reason === 'retention-blocked'
        ? { error: 'decision.retention-blocked' }
        : result.status === 'held' || result.status === 'completed'
          ? { error: null }
          : {}),
    });
    if (!['pending', 'unknown'].includes(result.status)) {
      this.#pending = null;
      this.#restorePending = false;
    }
    this.#queueDraft();
    await this.#persist;
    return result;
  }
  async #releasePrepare(target: OperationTarget, reason: string | DecisionOperation) {
    await this.#persist;
    if (this.#pending !== target || this.#state.context?.scopeKey !== target.binding.scopeKey) return;
    try {
      if (this.ports.releasePrepared && !(await this.#read('lookup', (signal) => this.ports.releasePrepared!(target.binding.scopeKey, target.operationId, signal))))
        throw Error('decision.retention-blocked');
    } catch {
      if (this.#pending === target && this.#state.context?.scopeKey === target.binding.scopeKey)
        this.#set({ operation: { status: 'unknown', operationId: target.operationId, binding: target.binding, reason: 'retention-blocked' }, error: 'decision.retention-blocked' });
      return;
    }
    if (this.#pending !== target || this.#state.context?.scopeKey !== target.binding.scopeKey) return;
    return this.#acceptOperation(
      typeof reason === 'string' ? { status: 'held', operationId: target.operationId, binding: target.binding, reason, dispatched: false } : reason,
      target,
      true,
    );
  }
  async save() {
    const s = this.#state,
      binding = this.binding();
    if (!binding || !s.model || !s.context || !this.allowed('save') || !this.ports.save) {
      this.#set({ error: 'decision.save-unavailable' });
      return;
    }
    const target: OperationTarget = { binding, operationId: this.newId(), outcome: 'saved' },
      generation = this.#generation,
      controller = new AbortController();
    this.#request?.abort();
    this.#request = controller;
    this.#pending = target;
    this.#restorePending = false;
    this.#saveStarted = false;
    let dispatched = false;
    this.#set({ operation: { status: 'pending', operationId: target.operationId, binding }, busy: 'save' });
    this.#queueDraft();
    try {
      await this.#persist;
      if (this.#pending !== target) return;
      if (generation !== this.#generation || this.#state.context?.scopeKey !== binding.scopeKey || this.#state.storage !== 'ready')
        return this.#releasePrepare(target, 'changed-before-dispatch');
      if (controller.signal.aborted) throw Error('decision.cancelled');
      const assertLive = () => {
        if (controller.signal.aborted || this.#pending !== target) throw Error('decision.cancelled');
      };
      const result = await this.#read(
        'save',
        (signal, restartDeadline) => {
          assertLive();
          this.#saveStarted = true;
          return this.ports.save!(
            {
              operationId: target.operationId,
              onDispatch: () => {
                assertLive();
                dispatched = true;
                restartDeadline();
              },
              binding,
              model: s.model!,
              presentation: s.presentation,
              sources: s.sources,
            },
            signal,
          );
        },
        controller,
      );
      if (this.#pending === target && this.#state.context?.scopeKey === binding.scopeKey) return await this.#acceptOperation(result, target);
    } catch (error) {
      if (this.#pending === target && this.#state.context?.scopeKey === binding.scopeKey) {
        if (!this.#saveStarted) return this.#releasePrepare(target, controller.signal.aborted ? 'cancelled' : 'pre-dispatch-unavailable');
        this.#set({ operation: { status: 'unknown', operationId: target.operationId, binding }, error: dispatched ? 'decision.operation-unknown' : 'decision.retention-blocked' });
      }
    } finally {
      if (this.#request === controller) {
        this.#request = null;
        this.#set({ busy: null });
      }
    }
  }
  async lookup() {
    const target = this.#pending,
      c = this.#state.context;
    if (!target || !c || target.binding.scopeKey !== c.scopeKey || !this.ports.lookup) {
      this.#set({ error: 'decision.lookup-unavailable' });
      return;
    }
    try {
      const result = await this.#read('lookup', async (signal) => {
        if (target.outcome === 'saved' && this.ports.releasePrepared && (await this.ports.releasePrepared(c.scopeKey, target.operationId, signal)))
          return { status: 'held' as const, operationId: target.operationId, binding: target.binding, reason: 'released-undispatched', dispatched: false as const };
        if (this.#restorePending) {
          if (!this.ports.restoreOperation) throw new Error('decision.restore-unavailable');
          await this.ports.restoreOperation(copy(target), signal);
          if (signal.aborted || this.#pending !== target || this.#state.context?.scopeKey !== c.scopeKey) throw new Error('decision.restore-stale');
          this.#restorePending = false;
        }
        return this.ports.lookup!(c.scopeKey, target.operationId, signal);
      });
      if (this.#state.context?.scopeKey === c.scopeKey) await this.#acceptOperation(result, target);
    } catch (error) {
      if (error instanceof Interrupted) return;
      this.#set({ error: 'decision.lookup-unavailable' });
    }
  }
  async validate() {
    const binding = this.binding(),
      s = this.#state,
      generation = this.#generation;
    if (!binding || !s.model || !this.allowed('validate') || !this.ports.validate) {
      this.#set({ error: 'decision.validation-unavailable' });
      return;
    }
    try {
      const result = await this.#read('validate', (signal) => this.ports.validate!({ binding, model: s.model! }, signal));
      if (generation !== this.#generation) return;
      if (!sameBinding(result.binding, binding) || !result.reference || result.diagnostics.length > MODEL_BOUNDS['validation.report.maxDiagnostics'])
        throw new Error('decision.validation-binding');
      this.#set({ validation: result, diagnostics: result.diagnostics, error: null });
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation) this.#set({ error: 'decision.validation-unavailable' });
    }
  }
  async simulate(facts: unknown, scenario: ScenarioRef) {
    const factsHash = documentDigest(facts);
    const s = this.#state,
      binding = this.binding(),
      generation = this.#generation;
    if (!binding || !s.model || !this.allowed('simulate') || !this.ports.simulate || !scenario.id || !scenario.version || !/^[a-f0-9]{64}$/.test(scenario.sha256)) {
      this.#set({ error: 'decision.simulation-unavailable' });
      return;
    }
    try {
      const result = await this.#read('simulate', (signal) => this.ports.simulate!({ binding, model: s.model!, scenario, facts, factsHash }, signal));
      if (generation !== this.#generation) return;
      if (
        !sameBinding(result.binding, binding) ||
        canonicalJson(result.scenario) !== canonicalJson(scenario) ||
        !result.reference ||
        result.provenance !== 'SIMULATED' ||
        result.factsHash !== factsHash ||
        result.trace.length > 4096 ||
        result.trace.some((event) => {
          const table = s.model!.decisions.find((table) => table.id === event.decisionId);
          return (
            !table || (event.ruleId && !table.rules.some((rule) => rule.id === event.ruleId)) || event.matchedRuleIds.some((id) => !table.rules.some((rule) => rule.id === id))
          );
        })
      )
        throw new Error('decision.simulation-binding');
      this.#set({ simulation: result, error: null });
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation) this.#set({ error: 'decision.simulation-unavailable' });
    }
  }
  #prepared(value: GovernancePreparation, request: GovernanceInput, binding: DecisionBinding) {
    const c = this.#state.context;
    if (
      !c ||
      !sameBinding(value.binding, binding) ||
      value.action !== request.action ||
      !value.reference ||
      !value.policyReference ||
      value.actorPrincipalId !== c.actorPrincipalId ||
      !value.authorPrincipalId ||
      !value.allowed ||
      (request.action === 'review' && !request.verdict) ||
      ((request.action !== 'review' || request.verdict !== 'reject') && (!value.validationReference || !value.simulationReferences.length))
    )
      throw new Error('decision.governance-held');
    if (
      value.independence.status !== 'current' ||
      !value.independence.reference ||
      (value.independence.required &&
        request.action !== 'request-review' &&
        (request.action === 'review'
          ? value.actorPrincipalId === value.authorPrincipalId
          : !value.independence.reviewerPrincipalId || value.independence.reviewerPrincipalId === value.authorPrincipalId))
    )
      throw new Error('decision.independent-review-required');
    if (
      request.action === 'publish' &&
      (!isActivatableEvaluator(binding.evaluator) ||
        !value.candidate?.frozen ||
        !value.candidate.reference ||
        value.candidate.semanticHash !== binding.semanticHash ||
        value.impact?.status !== 'current')
    )
      throw new Error('decision.release-held');
    if (
      ['activate', 'rollback'].includes(request.action) &&
      (!isActivatableEvaluator(binding.evaluator) ||
        !value.release?.eligible ||
        value.release.semanticHash !== binding.semanticHash ||
        !value.release.reference ||
        value.impact?.status !== 'current' ||
        !value.impact.reference ||
        !Number.isSafeInteger(value.expectedActiveGeneration))
    )
      throw new Error('decision.release-held');
    return value;
  }
  async prepareGovernance(request: GovernanceInput) {
    const s = this.#state,
      binding = this.binding(),
      generation = this.#generation;
    if (!binding || !s.model || !this.allowed(request.action) || !this.ports.prepareGovernance) {
      this.#set({ error: 'decision.governance-unavailable' });
      return;
    }
    try {
      const value = await this.#read('prepare', (signal) => this.ports.prepareGovernance!({ binding, request }, signal));
      if (generation !== this.#generation) return;
      this.#set({ preparation: this.#prepared(value, request, binding), preparedRequest: request, error: null });
    } catch (error) {
      if (generation === this.#generation)
        this.#set({
          preparation: null,
          preparedRequest: null,
          error: error instanceof Error && error.message.startsWith('decision.') ? error.message : 'decision.governance-unavailable',
        });
    }
  }
  async commitGovernance() {
    const s = this.#state,
      p = s.preparation,
      request = s.preparedRequest,
      binding = this.binding(),
      generation = this.#generation;
    if (!p || !request || !binding || !sameBinding(p.binding, binding) || !this.allowed(request.action) || !this.ports.prepareGovernance || !this.ports.commitGovernance) {
      this.#set({ error: 'decision.stale-preparation' });
      return;
    }
    try {
      const fresh = await this.#read('prepare', (signal) => this.ports.prepareGovernance!({ binding, request }, signal));
      if (generation !== this.#generation) return;
      this.#prepared(fresh, request, binding);
      if (canonicalJson(fresh) !== canonicalJson(p)) {
        this.#set({ preparation: fresh, error: 'decision.stale-preparation' });
        return;
      }
      const target: OperationTarget = { binding, operationId: this.newId(), outcome: request.action },
        controller = new AbortController();
      this.#request?.abort();
      this.#request = controller;
      this.#pending = target;
      this.#restorePending = false;
      this.#saveStarted = false;
      let dispatched = false;
      this.#set({ operation: { status: 'pending', operationId: target.operationId, binding }, busy: 'commit' });
      this.#queueDraft();
      try {
        await this.#persist;
        if (this.#pending !== target) return;
        if (generation !== this.#generation || this.#state.context?.scopeKey !== binding.scopeKey || this.#state.storage !== 'ready')
          return this.#releasePrepare(target, 'changed-before-dispatch');
        if (controller.signal.aborted) throw Error('decision.cancelled');
        const result = await this.#read(
          'commit',
          (signal) => {
            if (signal.aborted || this.#pending !== target) throw Error('decision.cancelled');
            dispatched = true;
            return this.ports.commitGovernance!({ operationId: target.operationId, preparation: fresh, request }, signal);
          },
          controller,
        );
        if (this.#pending === target && this.#state.context?.scopeKey === binding.scopeKey) await this.#acceptOperation(result, target);
      } catch (error) {
        if (this.#pending === target && this.#state.context?.scopeKey === binding.scopeKey) {
          if (!dispatched) return this.#releasePrepare(target, controller.signal.aborted ? 'cancelled' : 'pre-dispatch-unavailable');
          this.#set({ operation: { status: 'unknown', operationId: target.operationId, binding }, error: 'decision.operation-unknown' });
          this.#queueDraft();
        }
      } finally {
        if (this.#request === controller) {
          this.#request = null;
          this.#set({ busy: null });
        }
      }
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation)
        this.#set({ error: error instanceof Error && error.message.startsWith('decision.') ? error.message : 'decision.governance-unavailable' });
    }
  }
  async inspect(executionRef: string) {
    const c = this.#state.context,
      generation = this.#generation;
    if (!c || !this.allowed('inspect') || !this.ports.inspect || !executionRef) {
      this.#set({ error: 'decision.inspection-unavailable' });
      return;
    }
    try {
      const result = await this.#read('inspect', (signal) => this.ports.inspect!(c.scopeKey, executionRef, signal)),
        checked = validateDecisionAuthoring(result.model);
      if (generation !== this.#generation) return;
      if (
        checked.status === 'invalid' ||
        result.executionRef !== executionRef ||
        result.model.modelId !== c.model.modelId ||
        decisionIdentity(result.model) !== result.semanticHash ||
        !result.releaseRef ||
        !result.observedAt ||
        !result.source ||
        !Number.isSafeInteger(result.projectionRevision) ||
        result.trace.some((event) => !result.model.decisions.some((table) => table.id === event.decisionId))
      )
        throw new Error('decision.inspection-binding');
      this.#set({ inspection: result, error: null });
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation) this.#set({ error: 'decision.inspection-unavailable' });
    }
  }
  async refreshCurrent() {
    const c = this.#state.context,
      generation = this.#generation;
    if (!c || !this.ports.current) {
      this.#set({ error: 'decision.current-unavailable' });
      return;
    }
    try {
      const current = await this.#read('current', (signal) => this.ports.current!(c.scopeKey, signal));
      if (generation !== this.#generation) return;
      if (
        !contextValid(current) ||
        current.scopeKey !== c.scopeKey ||
        current.namespace !== c.namespace ||
        current.configurationId !== c.configurationId ||
        current.actorPrincipalId !== c.actorPrincipalId
      )
        throw new Error('decision.current-binding');
      this.#set({
        current,
        context: {
          ...c,
          capability: {
            ...current.capability,
            status: current.configurationRevision === c.configurationRevision && current.serverRevision === c.serverRevision ? current.capability.status : 'stale',
          },
        },
        preparation: null,
        preparedRequest: null,
      });
    } catch (error) {
      if (error instanceof Interrupted) return;
      if (generation === this.#generation) this.#set({ error: 'decision.current-unavailable', context: { ...c, capability: { ...c.capability, status: 'unavailable' } } });
    }
  }
  resolveCurrent(keepLocal: boolean) {
    const s = this.#state,
      current = s.current;
    if (!current || !s.model || current.capability.status !== 'current' || current.catalogue.status !== 'current' || !current.capability.allowed.includes('edit') || this.#pending)
      return false;
    const model = keepLocal ? { ...s.model, baseRevision: current.serverRevision, revision: Math.max(current.serverRevision, s.model.revision) + 1 } : copy(current.model);
    delete model.semanticHash;
    const checked = validateDecisionAuthoring(model);
    if (checked.status === 'invalid') {
      this.#set({ diagnostics: checked.diagnostics });
      return false;
    }
    this.#undo.push(this.#frame());
    this.#redo = [];
    this.#set({ context: current, current: null, recovery: null });
    this.#changed({
      model: checked.model,
      presentation: keepLocal ? s.presentation : (current.presentation ?? emptyDecisionPresentation),
      sources: keepLocal ? s.sources : current.sources,
    });
    return true;
  }
  cancel() {
    this.#request?.abort();
    this.#set({
      error: 'decision.cancelled',
      ...(this.#pending ? { operation: { status: 'unknown' as const, operationId: this.#pending.operationId, binding: this.#pending.binding } } : {}),
    });
  }
  revoke(wipe = false) {
    this.#generation++;
    this.#request?.abort();
    const namespace = this.#state.context?.namespace;
    this.#pending = null;
    this.#restorePending = false;
    this.#set({ ...initial, error: 'decision.authority-unavailable' });
    if (wipe && namespace && this.ports.storage) this.#persist = this.#persist.then(() => this.ports.storage!.removeItem(namespace)).catch(() => {});
  }
}
