// The headless wizard behind the Wizard components (ticket rice-ui-v1/15): an ordered list of steps over config keys,
// a state with the current step, the values and the starting values, step statuses (done, current, upcoming, error),
// back and next that refuse to advance past a step that has errors, resume from a draft, and the unsaved-changes
// guard predicate. Pure functions and a reducer: no React, no DOM, no storage.
import { type ConfigField, type ConfigProblem, ownValue, valueMap } from './config.js';
import { secretRefText } from './secretRef.js';

export type WizardStep = {
  id: string;
  title: string;
  /** The config keys edited on this step. */
  keys: string[];
  description?: string;
};

export type WizardState = {
  /** The current step. */
  index: number;
  /** The furthest step reached; steps after it are upcoming. */
  reached: number;
  values: Record<string, unknown>;
  /** The values the wizard started from (the effective values); dirty means values differ from these. */
  initial: Record<string, unknown>;
  /** True once the last step was confirmed. */
  finished: boolean;
};

export type WizardStatus = 'done' | 'current' | 'upcoming' | 'error';

export type WizardAction =
  | { type: 'set'; key: string; value: unknown }
  | { type: 'back' }
  | { type: 'go'; index: number; steps: readonly WizardStep[]; problems: readonly ConfigProblem[] }
  | { type: 'next'; steps: readonly WizardStep[]; problems: readonly ConfigProblem[] }
  | { type: 'restore'; draft: WizardDraft; steps: readonly WizardStep[] }
  | { type: 'reset' };

export const createWizardState = (initial: Record<string, unknown>): WizardState => ({
  index: 0,
  reached: 0,
  values: valueMap(initial),
  initial: valueMap(initial),
  finished: false,
});

const errorsOn = (step: WizardStep, problems: readonly ConfigProblem[]) => problems.filter((p) => p.severity === 'error' && p.key !== undefined && step.keys.includes(p.key));

/** canAdvance is true when the current step has no error problem on its keys. */
export const canAdvance = (steps: readonly WizardStep[], state: WizardState, problems: readonly ConfigProblem[]): boolean => {
  const step = steps[state.index];
  return step !== undefined && errorsOn(step, problems).length === 0;
};

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case 'set':
      return state.values[action.key] === action.value ? state : { ...state, values: valueMap(state.values, { [action.key]: action.value }), finished: false };
    case 'back':
      // From the review (finished) Back returns to the last step; otherwise it goes one step back.
      if (state.finished) return { ...state, finished: false };
      return state.index === 0 ? state : { ...state, index: state.index - 1 };
    case 'next': {
      if (!canAdvance(action.steps, state, action.problems)) return state;
      if (state.index === action.steps.length - 1) return { ...state, finished: true };
      const index = state.index + 1;
      return { ...state, index, reached: Math.max(state.reached, index) };
    }
    case 'go': {
      // A step can be revisited freely; going forward past the furthest reached step needs every step before it clean.
      if (action.index < 0 || action.index >= action.steps.length) return state;
      if (action.index <= state.reached) return { ...state, index: action.index };
      for (let i = 0; i < action.index; i++) if (errorsOn(action.steps[i] as WizardStep, action.problems).length > 0) return state;
      return { ...state, index: action.index, reached: action.index };
    }
    case 'restore': {
      const index = Math.min(Math.max(0, Math.trunc(action.draft.index)), action.steps.length - 1);
      return {
        ...state,
        index,
        reached: Math.min(Math.max(index, Math.trunc(action.draft.reached)), action.steps.length - 1),
        values: valueMap(state.values, action.draft.values),
        finished: false,
      };
    }
    case 'reset':
      return createWizardState(state.initial);
  }
}

/** wizardStatuses gives each step its status. An error step is a reached step (not the current one) with an error problem. */
export function wizardStatuses(steps: readonly WizardStep[], state: WizardState, problems: readonly ConfigProblem[]): WizardStatus[] {
  return steps.map((step, i) => {
    if (i === state.index) return 'current';
    if (i > state.reached) return 'upcoming';
    return errorsOn(step, problems).length > 0 ? 'error' : 'done';
  });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** valuesDiffer: some value differs between two value maps (an empty string and a missing value are the same). */
export function valuesDiffer(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const x = ownValue(a, k);
    const y = ownValue(b, k);
    if (!same(x === '' ? undefined : x, y === '' ? undefined : y)) return true;
  }
  return false;
}

/** isDirty: some value differs from the starting values. */
export const isDirty = (state: WizardState): boolean => valuesDiffer(state.values, state.initial);

/** shouldConfirmLeave: leaving would lose edits that were neither applied nor finished. */
export const shouldConfirmLeave = (state: WizardState): boolean => isDirty(state) && !state.finished;

export type WizardDraft = { version: 1; index: number; reached: number; values: Record<string, unknown> };

/**
 * toDraft is what may be stored: the step and the edited values, with every secret field reduced to a canonical
 * reference or dropped. A raw credential typed into a secret field is never part of a draft.
 */
export function toDraft(fields: readonly ConfigField[], state: WizardState): WizardDraft {
  const secret = new Set(fields.filter((f) => f.secret).map((f) => f.key));
  const values = valueMap();
  for (const [key, value] of Object.entries(state.values)) {
    if (same(value, ownValue(state.initial, key))) continue;
    if (secret.has(key)) {
      const ref = secretRefText(value);
      if (ref !== undefined) values[key] = ref;
      continue;
    }
    values[key] = value;
  }
  return { version: 1, index: state.index, reached: state.reached, values };
}

/** parseDraft reads stored text back; anything that is not a version 1 draft is undefined. */
export function parseDraft(text: string | null | undefined): WizardDraft | undefined {
  if (!text) return undefined;
  try {
    const d: unknown = JSON.parse(text);
    if (typeof d !== 'object' || d === null) return undefined;
    const r = d as Record<string, unknown>;
    if (r.version !== 1 || typeof r.index !== 'number' || typeof r.reached !== 'number' || typeof r.values !== 'object' || r.values === null || Array.isArray(r.values))
      return undefined;
    return { version: 1, index: r.index, reached: r.reached, values: r.values as Record<string, unknown> };
  } catch {
    return undefined;
  }
}
