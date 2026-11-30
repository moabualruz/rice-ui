import type { ModelDiagnostic, SourceMapping, TypedBinding, WorkflowEdge, WorkflowModel, WorkflowNode, WorkflowPresentation } from '@moabualruz/rice-flow-model';

export type { ModelDiagnostic, SourceMapping, TypedBinding, WorkflowEdge, WorkflowModel, WorkflowNode };
/** The format tag of an exported authoring package (model, presentation and sources). A product may name its own. */
export const WORKFLOW_PACKAGE_FORMAT = 'rice-ui.workflow-authoring/1';
export interface WorkflowEditorOptions {
  readonly packageFormat?: string;
}
export type WorkflowIntent =
  | { kind: 'node.insert'; node: WorkflowNode; before?: string }
  | { kind: 'node.properties'; node: WorkflowNode }
  | { kind: 'node.replace'; id: string; node: WorkflowNode }
  | { kind: 'node.delete'; id: string }
  | { kind: 'edge.connect'; edge: WorkflowEdge }
  | { kind: 'edge.reconnect'; edge: WorkflowEdge }
  | { kind: 'edge.disconnect'; id: string }
  | { kind: 'order'; id: string; field: 'steps' | 'branches' | 'contains'; ids: readonly string[] }
  | { kind: 'bindings'; id: string; field: 'inputs' | 'facts'; bindings: TypedBinding[] }
  | { kind: 'inputs'; inputs: WorkflowModel['inputs'] }
  | { kind: 'dependencies'; dependencies: WorkflowModel['dependencies'] };
export type Presentation = WorkflowPresentation;
export interface DraftContext {
  readonly scopeKey: string;
  readonly namespace: string;
  readonly serverRevision: number;
  readonly model: WorkflowModel;
  readonly presentation?: Presentation;
  readonly sources: readonly SourceMapping[];
  readonly capability: {
    readonly status: 'current' | 'stale' | 'unavailable';
    readonly allowed: readonly ('edit' | 'save' | 'simulate' | 'inspect')[];
    readonly offlineEditing: boolean;
  };
}
/** Operation cancellation must reach protected storage; an aborted write cannot prepare a later dispatch. */
export interface PrivateDraftStorage {
  getItem(key: string, signal?: AbortSignal): Promise<string | null>;
  setItem(key: string, value: string, signal?: AbortSignal): Promise<void>;
  removeItem(key: string, signal?: AbortSignal): Promise<void>;
}
export type SaveResult =
  | { status: 'saved'; operationId: string; model: WorkflowModel; revision: number; reference: string; superseded?: boolean }
  | { status: 'pending' | 'unknown'; operationId: string; reason?: 'retention-blocked' | 'preparation-cancelled' }
  | { status: 'conflict'; operationId: string; current: WorkflowModel; dispatched?: false }
  | { status: 'refused'; operationId: string; reason: string }
  | { status: 'held'; operationId: string; reason: string; dispatched: false }
  | { status: 'unavailable' | 'denied'; operationId: string };
export interface RuntimeInspection {
  readonly model: WorkflowModel;
  readonly semanticHash: string;
  readonly modelRevision: number;
  readonly executionRef: string;
  readonly observedAt: string;
  readonly source: string;
  readonly events: readonly { readonly nodeId: string; readonly state: string; readonly operationRef?: string }[];
}
export interface WorkflowPorts {
  /** Close this exact protected preparation only with the owner's no-dispatch proof. False or failure keeps lookup recovery. */ readonly releasePrepared?: (
    scopeKey: string,
    operationId: string,
    signal: AbortSignal,
  ) => Promise<boolean>;
  readonly closeSave?: (scopeKey: string, operationId: string, signal: AbortSignal) => Promise<void>;
  readonly storage?: PrivateDraftStorage;
  readonly requestTimeoutMs?: number;
  readonly current?: (scopeKey: string, signal: AbortSignal) => Promise<DraftContext>;
  readonly save?: (
    input: {
      scopeKey: string;
      operationId: string /** Call immediately before dispatch; never after cancellation. No callback does not prove durable custody is free. */;
      onDispatch?: () => void;
      model: WorkflowModel;
      semanticHash: string;
      baseRevision: number;
      presentation: Presentation;
      sources: readonly SourceMapping[];
    },
    signal: AbortSignal,
  ) => Promise<SaveResult>;
  readonly lookupSave?: (scopeKey: string, operationId: string, signal: AbortSignal) => Promise<SaveResult>;
  readonly simulate?: (
    input: { scopeKey: string; model: WorkflowModel; semanticHash: string; facts: unknown; scenarioRef: string },
    signal: AbortSignal,
  ) => Promise<{ semanticHash: string; scenarioRef: string; provenance: 'SIMULATED'; trace: readonly { nodeId: string; state: string }[] }>;
  readonly inspect?: (scopeKey: string, executionRef: string, signal: AbortSignal) => Promise<RuntimeInspection>;
}
export interface EditorSnapshot {
  readonly context: DraftContext | null;
  readonly current: DraftContext | null;
  readonly model: WorkflowModel | null;
  readonly presentation: Presentation;
  readonly sources: readonly SourceMapping[];
  readonly selected: string | null;
  readonly diagnostics: readonly ModelDiagnostic[];
  readonly semanticHash: string | null;
  readonly dirty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly draftStatus: 'unavailable' | 'ready' | 'saving' | 'recoverable' | 'conflict';
  readonly recovery: WorkflowModel | null;
  readonly save: SaveResult | null;
  readonly simulation: Awaited<ReturnType<NonNullable<WorkflowPorts['simulate']>>> | null;
  readonly inspection: RuntimeInspection | null;
  readonly error: string | null;
}
