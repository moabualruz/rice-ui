import { canonicalJson } from '@moabualruz/rice-flow-model';
import { viewListeners } from '../shared/view-listeners.js';
import type { WorkflowEditor } from './controller.js';
import { constructForm } from './forms.js';
import type { Presentation, SourceMapping, WorkflowNode } from './types.js';
export type NativePane = 'canvas' | 'outline' | 'inspector' | 'recovery' | 'results';
export type GestureMode = 'select' | 'pan' | 'move';
export interface Point {
  x: number;
  y: number;
}
export interface NodeBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface NativeProposal {
  revision: number;
  node: unknown;
  companion: unknown | null;
  targets: Readonly<Record<string, string>>;
  companionTargets: Readonly<Record<string, string>>;
}
export interface NativeInteractionSnapshot {
  pane: NativePane;
  mode: GestureMode;
  proposal: NativeProposal | null;
  viewport: Presentation['viewport'];
  positions: Presentation['positions'];
  gesture: boolean;
  error: string | null;
  storage: 'unavailable' | 'ready' | 'saving' | 'conflict';
  inputs: Readonly<Record<string, string>>;
  inputRevisions: Readonly<Record<string, number>>;
  recoverable: NativeProposal | null;
}
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const point = (value: Point) => Number.isFinite(value.x) && Number.isFinite(value.y);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const graphPoint = (screen: Point, viewport: Presentation['viewport']): Point => ({
  x: (screen.x - viewport.x) / viewport.zoom,
  y: (screen.y - viewport.y) / viewport.zoom,
});
export const screenPoint = (world: Point, viewport: Presentation['viewport']): Point => ({ x: world.x * viewport.zoom + viewport.x, y: world.y * viewport.zoom + viewport.y });
export function zoomAround(viewport: Presentation['viewport'], anchor: Point, nextZoom: number) {
  const world = graphPoint(anchor, viewport),
    zoom = clamp(nextZoom, 0.1, 4);
  return { x: anchor.x - world.x * zoom, y: anchor.y - world.y * zoom, zoom };
}
const midpoint = (points: readonly Point[]) => ({ x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 }),
  distance = (points: readonly Point[]) => Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
const inputKeys = ['metadata', 'sources', 'import', 'export', 'scenario', 'facts', 'execution', 'from', 'route', 'to', 'repair', 'moveX', 'moveY', 'kind'];
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const targets = (value: unknown) => record(value) && Object.values(value).every((target) => typeof target === 'string');
const proposalValid = (value: unknown) =>
  value === null ||
  (record(value) &&
    Number.isSafeInteger(value.revision) &&
    record(value.node) &&
    (value.companion === null || record(value.companion)) &&
    targets(value.targets) &&
    targets(value.companionTargets));
/** A native interaction adapter only. Semantic editing, rights, revision and history remain owned by WorkflowEditor. */
export class NativeWorkflowInteraction {
  #state: NativeInteractionSnapshot;
  readonly #listeners = viewListeners(
    (follow) => this.editor.subscribe(follow),
    () => this.#follow(),
  );
  #presentation: Presentation;
  #hasCurrent: boolean;
  #persist = Promise.resolve();
  #pendingWrite: { key: string; value: string; epoch: number } | null = null;
  #writing = false;
  #epoch = 0;
  #gesture: {
    kind: 'pan' | 'pinch' | 'move';
    hash: string | null;
    start: readonly Point[];
    viewport: Presentation['viewport'];
    positions: Presentation['positions'];
    nodeId: string | null;
    position: Point | null;
    original: { viewport: Presentation['viewport']; positions: Presentation['positions'] };
  } | null = null;
  constructor(readonly editor: WorkflowEditor) {
    const snapshot = editor.snapshot();
    this.#presentation = snapshot.presentation;
    this.#hasCurrent = !!snapshot.current;
    this.#state = {
      pane: 'outline',
      mode: 'select',
      proposal: null,
      viewport: copy(snapshot.presentation.viewport),
      positions: copy(snapshot.presentation.positions),
      gesture: false,
      error: null,
      storage: editor.ports.storage ? 'ready' : 'unavailable',
      recoverable: null,
      inputs: {},
      inputRevisions: {},
    };
  }
  #follow() {
    const current = this.editor.snapshot();
    const resolved = this.#hasCurrent && !current.current;
    this.#hasCurrent = !!current.current;
    if (!current.model) {
      this.#epoch++;
      this.#pendingWrite = null;
      this.#gesture = null;
      this.#set({ proposal: null, recoverable: null, inputs: {}, inputRevisions: {}, gesture: false, error: 'native.authority-unavailable' });
      return;
    }
    if (resolved && this.#state.storage === 'conflict') {
      this.#set({ storage: 'ready', recoverable: null, error: null });
      // resolveCurrent publishes the resolved model immediately after clearing current.
      const epoch = this.#epoch;
      void Promise.resolve().then(() => {
        if (epoch === this.#epoch) this.#saveInput();
      });
    }
    if (this.#gesture && this.#gesture.hash !== current.semanticHash) this.cancelGesture();
    if (!this.#gesture && this.#presentation !== current.presentation) {
      this.#presentation = current.presentation;
      this.#set({ viewport: copy(current.presentation.viewport), positions: copy(current.presentation.positions) });
    }
  }
  snapshot = () => {
    // Headless callers may read after revocation without ever subscribing.
    if (!this.editor.snapshot().model && this.#state.error !== 'native.authority-unavailable') this.#follow();
    return this.#state;
  };
  subscribe = this.#listeners.subscribe;
  #set(patch: Partial<NativeInteractionSnapshot>) {
    this.#state = Object.freeze({ ...this.#state, ...patch });
    this.#listeners.notify();
  }
  input(key: string, value: string) {
    const revision = this.editor.snapshot().model?.revision;
    if (!inputKeys.includes(key) || revision === undefined) return;
    this.#set({ inputs: { ...this.#state.inputs, [key]: value }, inputRevisions: { ...this.#state.inputRevisions, [key]: revision } });
    this.#saveInput();
  }
  allowInput(key: string) {
    const current = this.editor.snapshot().model?.revision,
      revision = this.#state.inputRevisions[key];
    if (current === undefined || (revision !== undefined && revision !== current)) {
      this.#set({ error: 'native.stale-proposal' });
      return false;
    }
    return true;
  }
  applyMetadata(value: unknown) {
    return this.allowInput('metadata') && this.editor.proposeMetadata(value);
  }
  applySources(value: unknown) {
    return this.allowInput('sources') && this.editor.sources(value as readonly SourceMapping[]);
  }
  importModel(text: string) {
    return this.allowInput('import') && this.editor.importModel(text);
  }
  pane(pane: NativePane) {
    this.cancelGesture();
    this.#set({ pane });
    this.#saveInput();
  }
  mode(mode: GestureMode) {
    this.cancelGesture();
    if (mode === 'move' && !this.editor.allowed('edit')) return;
    this.#set({ mode });
  }
  select(id: string) {
    this.cancelGesture();
    this.editor.select(id);
    this.#saveInput();
  }
  prepare(kind: WorkflowNode['kind']) {
    if (!this.editor.allowed('edit') || !this.editor.snapshot().model) return;
    const id = this.editor.mintId(),
      node = constructForm(kind, id),
      companion = kind === 'parallel' ? { id: this.editor.mintId(), kind: 'join', parallel: id } : null;
    this.#set({ pane: 'inspector', proposal: { revision: this.editor.snapshot().model!.revision, node, companion, targets: {}, companionTargets: {} }, error: null });
    this.#saveInput();
  }
  inspect(id: string) {
    const model = this.editor.snapshot().model,
      node = model?.nodes.find((node) => node.id === id);
    if (!node || !model) return;
    this.editor.select(id);
    this.#set({ pane: 'inspector', proposal: { revision: model.revision, node: copy(node), companion: null, targets: {}, companionTargets: {} }, error: null });
    this.#saveInput();
  }
  proposal(patch: Partial<NativeProposal>) {
    if (!this.#state.proposal) return;
    this.#set({ proposal: { ...this.#state.proposal, ...patch } });
    this.#saveInput();
  }
  applyProposal() {
    const p = this.#state.proposal,
      model = this.editor.snapshot().model;
    if (!p || !model || !this.editor.allowed('edit')) return false;
    if (p.revision !== model.revision) {
      this.#set({ error: 'native.stale-proposal' });
      return false;
    }
    let applied = false;
    if (p.companion && typeof p.companion === 'object' && p.node && typeof p.node === 'object') {
      const from = String(Reflect.get(p.node, 'id')),
        other = String(Reflect.get(p.companion, 'id'));
      applied = this.editor.proposeGroup(
        [p.node, p.companion],
        [...Object.entries(p.targets).map(([route, to]) => ({ from, route, to })), ...Object.entries(p.companionTargets).map(([route, to]) => ({ from: other, route, to }))],
      );
    } else
      applied = this.editor.proposeNode(
        p.node,
        Object.entries(p.targets).map(([route, to]) => ({ route, to })),
      );
    if (applied) {
      this.#set({ proposal: null, error: null });
      this.#saveInput();
    }
    return applied;
  }
  replaceProposal(id: string) {
    const p = this.#state.proposal,
      model = this.editor.snapshot().model;
    if (!p || !model || p.revision !== model.revision || !p.node || typeof p.node !== 'object') {
      this.#set({ error: 'native.stale-proposal' });
      return false;
    }
    const replaced = this.editor.replace(id, { ...p.node, id: this.editor.mintId() });
    if (replaced) {
      this.#set({ proposal: null, error: null });
      this.#saveInput();
    }
    return replaced;
  }
  connect(from: string, route: string, to: string) {
    return this.editor.connect(from, to, route);
  }
  reconnect(edgeId: string, to: string) {
    const edge = this.editor.snapshot().model?.edges.find((edge) => edge.id === edgeId);
    return !!edge && this.editor.apply('Native reconnect route', [{ kind: 'edge.reconnect', edge: { ...edge, to } }]);
  }
  remove(id: string, replacement?: string) {
    return replacement ? this.editor.removeAndRedirect(id, replacement) : this.editor.remove(id);
  }
  reorder(id: string, field: 'steps' | 'branches' | 'contains', ids: readonly string[]) {
    return this.editor.reorder(id, field, ids);
  }
  move(id: string, next: Point) {
    const snapshot = this.editor.snapshot();
    if (!snapshot.model?.nodes.some((node) => node.id === id) || !point(next) || !this.editor.allowed('edit')) return false;
    this.editor.layout({ ...snapshot.presentation, positions: { ...snapshot.presentation.positions, [id]: next } });
    return true;
  }
  begin(points: readonly Point[], selectedBox?: NodeBox) {
    if (!this.editor.snapshot().model || !points.length || points.length > 2 || !points.every(point) || (this.#state.mode === 'select' && points.length === 1)) return false;
    const selected = this.editor.snapshot().selected,
      viewport = this.#state.viewport,
      kind = points.length === 2 ? 'pinch' : this.#state.mode === 'move' ? 'move' : 'pan';
    if (kind === 'move') {
      const first = graphPoint(points[0], viewport);
      if (
        !selected ||
        !selectedBox ||
        !this.editor.allowed('edit') ||
        first.x < selectedBox.x ||
        first.x > selectedBox.x + selectedBox.width ||
        first.y < selectedBox.y ||
        first.y > selectedBox.y + selectedBox.height
      )
        return false;
    }
    this.#gesture = {
      kind,
      hash: this.editor.snapshot().semanticHash,
      start: copy(points),
      viewport: copy(viewport),
      positions: copy(this.#state.positions),
      nodeId: kind === 'move' ? selected : null,
      position: kind === 'move' ? { x: selectedBox!.x, y: selectedBox!.y } : null,
      original: { viewport: copy(viewport), positions: copy(this.#state.positions) },
    };
    this.#set({ gesture: true });
    return true;
  }
  update(points: readonly Point[]) {
    const g = this.#gesture;
    if (!g || !points.length || !points.every(point)) return;
    if (g.hash !== this.editor.snapshot().semanticHash) {
      this.cancelGesture();
      return;
    }
    if (points.length === 2 && g.kind !== 'pinch') {
      this.#gesture = { ...g, kind: 'pinch', start: copy(points), viewport: copy(this.#state.viewport), positions: copy(this.#state.positions), nodeId: null, position: null };
      return;
    }
    if (points.length === 1 && g.kind === 'pinch') {
      this.#gesture = { ...g, kind: 'pan', start: copy(points), viewport: copy(this.#state.viewport), positions: copy(this.#state.positions) };
      return;
    }
    if (g.kind === 'pinch') {
      if (points.length !== 2) {
        this.cancelGesture();
        return;
      }
      const origin = midpoint(g.start),
        center = midpoint(points),
        zoom = clamp((g.viewport.zoom * distance(points)) / Math.max(1, distance(g.start)), 0.1, 4),
        anchored = zoomAround(g.viewport, origin, zoom);
      this.#set({ viewport: { ...anchored, x: anchored.x + center.x - origin.x, y: anchored.y + center.y - origin.y } });
    } else if (points.length === 1) {
      const delta = { x: points[0].x - g.start[0].x, y: points[0].y - g.start[0].y };
      if (g.kind === 'pan') this.#set({ viewport: { ...g.viewport, x: g.viewport.x + delta.x, y: g.viewport.y + delta.y } });
      else this.#set({ positions: { ...g.positions, [g.nodeId!]: { x: g.position!.x + delta.x / g.viewport.zoom, y: g.position!.y + delta.y / g.viewport.zoom } } });
    }
  }
  finish() {
    const g = this.#gesture;
    if (!g) return;
    this.#gesture = null;
    this.#set({ gesture: false });
    if (g.hash !== this.editor.snapshot().semanticHash) {
      this.cancelGesture();
      return;
    }
    if (this.editor.allowed('edit')) this.editor.layout({ ...this.editor.snapshot().presentation, viewport: this.#state.viewport, positions: this.#state.positions });
  }
  cancelGesture() {
    const g = this.#gesture;
    this.#gesture = null;
    this.#set({ gesture: false, ...(g ? { viewport: g.original.viewport, positions: g.original.positions } : {}) });
  }
  zoom(factor: number, anchor: Point) {
    this.cancelGesture();
    const viewport = zoomAround(this.#state.viewport, anchor, this.#state.viewport.zoom * factor);
    this.#set({ viewport });
    if (this.editor.allowed('edit')) this.editor.layout({ ...this.editor.snapshot().presentation, viewport });
  }
  back() {
    if (this.#gesture) {
      this.cancelGesture();
      return true;
    }
    if (this.#state.pane !== 'outline') {
      this.pane('outline');
      return true;
    }
    return false;
  }
  #saveInput() {
    if (this.#state.storage === 'conflict') return;
    const snapshot = this.editor.snapshot(),
      context = snapshot.context;
    if (!context || !snapshot.model || !this.editor.ports.storage) return;
    const epoch = this.#epoch,
      key = context.namespace + '.native-input.v1',
      value = canonicalJson({
        version: 1,
        scope: context.scopeKey,
        modelId: snapshot.model.modelId,
        revision: snapshot.model.revision,
        pane: this.#state.pane,
        selection: snapshot.selected,
        proposal: this.#state.proposal,
        inputs: this.#state.inputs,
        inputRevisions: this.#state.inputRevisions,
      });
    if (value.length > 262144) {
      this.#set({ error: 'native.input-bound' });
      return;
    }
    this.#set({ storage: 'saving' });
    this.#pendingWrite = { key, value, epoch };
    this.#drainInput();
  }
  #drainInput() {
    if (this.#writing) return;
    this.#writing = true;
    this.#persist = this.#persist
      .then(async () => {
        while (this.#pendingWrite) {
          const next = this.#pendingWrite;
          this.#pendingWrite = null;
          if (next.epoch !== this.#epoch || !this.editor.snapshot().model || this.#state.storage === 'conflict') continue;
          try {
            await this.editor.ports.storage!.setItem(next.key, next.value);
            if (next.epoch === this.#epoch) this.#set({ storage: 'ready' });
          } catch {
            if (next.epoch === this.#epoch) this.#set({ storage: 'unavailable', error: 'native.storage-unavailable' });
          }
        }
      })
      .finally(() => {
        this.#writing = false;
        if (this.#pendingWrite) this.#drainInput();
      });
  }
  recoverInput() {
    const epoch = this.#epoch;
    this.#persist = this.#persist.then(() => this.#readInput(epoch));
    return this.#persist;
  }
  async #readInput(epoch: number) {
    const snapshot = this.editor.snapshot(),
      context = snapshot.context;
    if (!context || !snapshot.model || !this.editor.ports.storage) return;
    if (epoch !== this.#epoch) return;
    try {
      const text = await this.editor.ports.storage.getItem(context.namespace + '.native-input.v1');
      if (!text) return;
      if (text.length > 262144) throw new Error('bound');
      const raw = JSON.parse(text);
      if (
        !record(raw) ||
        raw.version !== 1 ||
        raw.scope !== context.scopeKey ||
        raw.modelId !== snapshot.model.modelId ||
        !Number.isSafeInteger(raw.revision) ||
        typeof raw.pane !== 'string' ||
        !['canvas', 'outline', 'inspector', 'recovery', 'results'].includes(raw.pane) ||
        !record(raw.inputs) ||
        !record(raw.inputRevisions) ||
        Object.entries(raw.inputs).some(
          ([key, value]) => !inputKeys.includes(key) || typeof value !== 'string' || !Number.isSafeInteger((raw.inputRevisions as Record<string, unknown>)[key]),
        ) ||
        Object.entries(raw.inputRevisions).some(
          ([key, value]) => !inputKeys.includes(key) || typeof (raw.inputs as Record<string, unknown>)[key] !== 'string' || !Number.isSafeInteger(value),
        ) ||
        !proposalValid(raw.proposal)
      )
        throw new Error('scope');
      const current = this.editor.snapshot();
      if (epoch !== this.#epoch || current.context?.scopeKey !== context.scopeKey || current.model?.modelId !== snapshot.model.modelId) return;
      const conflict = raw.revision !== current.model.revision;
      this.#set({
        recoverable: raw.proposal as NativeProposal | null,
        inputs: { ...raw.inputs, ...this.#state.inputs } as Record<string, string>,
        inputRevisions: { ...raw.inputRevisions, ...this.#state.inputRevisions } as Record<string, number>,
        storage: conflict ? 'conflict' : 'ready',
        error: conflict ? 'native.stale-proposal' : null,
      });
      // A write queued during this read was serialized before the stored fields were merged.
      if (!conflict && this.#pendingWrite) this.#saveInput();
    } catch {
      if (epoch === this.#epoch) this.#set({ error: 'native.storage-unavailable' });
    }
  }
  restoreInput() {
    if (!this.#state.recoverable || this.#state.storage === 'conflict') return;
    this.#set({ proposal: this.#state.recoverable, recoverable: null, pane: 'inspector' });
    this.#saveInput();
  }
  dispose() {
    this.#epoch++;
    this.cancelGesture();
    this.#listeners.disconnect();
  }
}
