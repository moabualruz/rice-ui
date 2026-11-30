import type { DecisionModel, DecisionTable, InputDeclaration, ModelDiagnostic } from '@moabualruz/rice-flow-model';
import type { PrivateDraftStorage, SourceMapping } from '../workflow/types.js';

export type { DecisionModel, DecisionTable, InputDeclaration, ModelDiagnostic };
export type DecisionAction = 'edit' | 'save' | 'validate' | 'simulate' | 'request-review' | 'review' | 'publish' | 'activate' | 'rollback' | 'inspect';
export type GovernanceAction = 'request-review' | 'review' | 'publish' | 'activate' | 'rollback';
export type { DecisionPresentation } from '@moabualruz/rice-flow-model';

import type { DecisionPresentation } from '@moabualruz/rice-flow-model';
export interface DecisionContext {
  readonly scopeKey: string;
  readonly namespace: string;
  readonly configurationId: string;
  readonly configurationRevision: number;
  readonly serverRevision: number;
  readonly model: DecisionModel;
  readonly actorPrincipalId: string;
  readonly sources: readonly SourceMapping[];
  readonly presentation?: DecisionPresentation;
  readonly capability: { readonly status: 'current' | 'stale' | 'unavailable'; readonly allowed: readonly DecisionAction[]; readonly offlineEditing: boolean };
  /** A real owner-provided catalogue reference, separate from the locally installed validator. */
  readonly catalogue: {
    readonly status: 'current' | 'stale' | 'unavailable';
    readonly reference: string;
    readonly profile: DecisionModel['profile'];
    readonly evaluator: DecisionModel['evaluator'];
    readonly hitPolicies: readonly DecisionTable['hitPolicy'][];
    readonly tests: readonly string[];
    readonly types: readonly InputDeclaration['type'][];
  };
}
export interface DecisionBinding {
  readonly scopeKey: string;
  readonly configurationId: string;
  readonly configurationRevision: number;
  readonly modelId: string;
  readonly modelRevision: number;
  readonly semanticHash: string;
  readonly profile: DecisionModel['profile'];
  readonly evaluator: DecisionModel['evaluator'];
  readonly catalogueReference: string;
  readonly presentationHash: string;
  readonly sourcesHash: string;
}
export interface ValidationReceipt {
  readonly binding: DecisionBinding;
  readonly reference: string;
  readonly valid: boolean;
  readonly diagnostics: readonly ModelDiagnostic[];
}
export interface ScenarioRef {
  readonly id: string;
  readonly version: string;
  readonly sha256: string;
}
export interface DecisionSimulation {
  readonly binding: DecisionBinding;
  readonly scenario: ScenarioRef;
  readonly factsHash: string;
  readonly reference: string;
  readonly provenance: 'SIMULATED';
  readonly status: 'passed' | 'failed' | 'held';
  readonly trace: readonly {
    readonly decisionId: string;
    readonly ruleId?: string;
    readonly state: string;
    readonly matchedRuleIds: readonly string[];
    readonly reasons: readonly string[];
  }[];
}
export interface DecisionInspection {
  readonly model: DecisionModel;
  readonly semanticHash: string;
  readonly executionRef: string;
  readonly releaseRef: string;
  readonly observedAt: string;
  readonly source: string;
  readonly projectionRevision: number;
  readonly trace: DecisionSimulation['trace'];
}
export interface GovernanceInput {
  readonly action: GovernanceAction;
  readonly verdict: 'approve' | 'reject' | null;
  readonly releaseRef: string | null;
  readonly reviewRef: string | null;
  readonly impactRef: string | null;
  readonly effectivity: { readonly from: string; readonly until: string | null } | null;
  readonly reason: string;
}
export interface GovernancePreparation {
  readonly action: GovernanceAction;
  readonly binding: DecisionBinding;
  readonly reference: string;
  readonly policyReference: string;
  readonly allowed: boolean;
  readonly reason: string;
  readonly authorPrincipalId: string;
  readonly actorPrincipalId: string;
  readonly independence: {
    readonly status: 'current' | 'stale' | 'unavailable';
    readonly reference: string;
    readonly reviewerPrincipalId: string | null;
    readonly required: boolean;
  };
  readonly validationReference: string;
  readonly simulationReferences: readonly string[];
  readonly candidate: { readonly reference: string; readonly semanticHash: string; readonly frozen: boolean } | null;
  readonly release: { readonly reference: string; readonly semanticHash: string; readonly eligible: boolean } | null;
  readonly impact: { readonly reference: string; readonly status: 'current' | 'held'; readonly summary: string } | null;
  readonly expectedActiveGeneration: number | null;
}
/** The actual owning gateway adapter validates canonical public commands. These are private registered UI ports. */
export type DecisionOperation =
  | { readonly status: 'pending' | 'unknown'; readonly operationId: string; readonly binding: DecisionBinding; readonly reason?: 'retention-blocked' }
  | { readonly status: 'held'; readonly operationId: string; readonly binding: DecisionBinding; readonly reason: string; readonly dispatched: false }
  | {
      readonly status: 'conflict' | 'denied' | 'unavailable' | 'refused';
      readonly operationId: string;
      readonly binding: DecisionBinding;
      readonly reference: string;
      readonly reason: string;
      readonly dispatched?: false;
    }
  | {
      readonly status: 'completed';
      readonly operationId: string;
      readonly binding: DecisionBinding;
      readonly reference: string;
      readonly readback: 'confirmed';
      readonly outcome: 'saved' | GovernanceAction;
      readonly current?: DecisionContext;
    };
/** Protected recovery metadata is only a lookup target, never a command or authority grant. */
export interface DecisionOperationTarget {
  readonly operationId: string;
  readonly binding: DecisionBinding;
  readonly outcome: 'saved' | GovernanceAction;
}
export interface DecisionPorts {
  /** Close this exact protected preparation only with the owner's no-dispatch proof. False or failure keeps lookup recovery. */
  readonly releasePrepared?: (scopeKey: string, operationId: string, signal: AbortSignal) => Promise<boolean>;
  readonly closeSave?: (scopeKey: string, operationId: string, signal: AbortSignal) => Promise<void>;
  readonly storage?: PrivateDraftStorage;
  readonly requestTimeoutMs?: number;
  readonly current?: (scopeKey: string, signal: AbortSignal) => Promise<DecisionContext>;
  /** Call input.onDispatch immediately before dispatch, never after cancellation. Its absence does not prove durable custody is free. */
  readonly save?: (
    input: {
      readonly operationId: string;
      readonly onDispatch?: () => void;
      readonly binding: DecisionBinding;
      readonly model: DecisionModel;
      readonly presentation: DecisionPresentation;
      readonly sources: readonly SourceMapping[];
    },
    signal: AbortSignal,
  ) => Promise<DecisionOperation>;
  readonly lookup?: (scopeKey: string, operationId: string, signal: AbortSignal) => Promise<DecisionOperation>;
  /** Rebind a recovered target through its genuine original owner before lookup. Must not dispatch. */
  readonly restoreOperation?: (target: DecisionOperationTarget, signal: AbortSignal) => Promise<void>;
  readonly validate?: (input: { readonly binding: DecisionBinding; readonly model: DecisionModel }, signal: AbortSignal) => Promise<ValidationReceipt>;
  readonly simulate?: (
    input: { readonly binding: DecisionBinding; readonly model: DecisionModel; readonly scenario: ScenarioRef; readonly facts: unknown; readonly factsHash: string },
    signal: AbortSignal,
  ) => Promise<DecisionSimulation>;
  readonly prepareGovernance?: (input: { readonly binding: DecisionBinding; readonly request: GovernanceInput }, signal: AbortSignal) => Promise<GovernancePreparation>;
  readonly commitGovernance?: (
    input: { readonly operationId: string; readonly preparation: GovernancePreparation; readonly request: GovernanceInput },
    signal: AbortSignal,
  ) => Promise<DecisionOperation>;
  readonly inspect?: (scopeKey: string, executionRef: string, signal: AbortSignal) => Promise<DecisionInspection>;
}
export type DecisionIntent =
  | { kind: 'table.insert'; table: DecisionTable; before?: string }
  | { kind: 'table.replace'; id: string; table: DecisionTable }
  | { kind: 'table.delete'; id: string }
  | { kind: 'rule.insert'; tableId: string; rule: DecisionTable['rules'][number]; before?: string }
  | { kind: 'rule.replace'; tableId: string; id: string; rule: DecisionTable['rules'][number] }
  | { kind: 'rule.delete'; tableId: string; id: string }
  | { kind: 'order'; tableId?: string; field: 'decisions' | 'rules' | 'inputs' | 'outputs'; ids: readonly string[] }
  | { kind: 'inputs'; inputs: DecisionModel['inputs'] }
  | { kind: 'context'; context: DecisionModel['context'] };
export interface DecisionProposal {
  readonly revision: number;
  readonly kind: 'model' | 'table' | 'rule' | 'inputs' | 'context';
  readonly tableId?: string;
  readonly ruleId?: string;
  readonly value: unknown;
}
export interface DecisionSnapshot {
  readonly context: DecisionContext | null;
  readonly current: DecisionContext | null;
  readonly model: DecisionModel | null;
  readonly presentation: DecisionPresentation;
  readonly sources: readonly SourceMapping[];
  readonly selectedTable: string | null;
  readonly selectedRule: string | null;
  readonly proposal: DecisionProposal | null;
  readonly raw: Readonly<Record<string, string>>;
  readonly semanticHash: string | null;
  readonly diagnostics: readonly ModelDiagnostic[];
  readonly dirty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly storage: 'unavailable' | 'ready' | 'saving' | 'recoverable' | 'conflict';
  readonly recovery: unknown | null;
  readonly validation: ValidationReceipt | null;
  readonly simulation: DecisionSimulation | null;
  readonly preparation: GovernancePreparation | null;
  readonly preparedRequest: GovernanceInput | null;
  readonly operation: DecisionOperation | null;
  readonly inspection: DecisionInspection | null;
  readonly error: string | null;
  readonly busy: 'current' | 'save' | 'validate' | 'simulate' | 'prepare' | 'commit' | 'lookup' | 'inspect' | null;
}
