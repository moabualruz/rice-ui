// The React hooks behind ConfigForm and Wizard (ticket rice-ui-v1/15). They hold the text of every field, validate the
// whole document on each change (coercion, the secret rules, the product's JSON Schema validator) and merge problems the
// server reported (config/v1/validate). The same hooks serve web and React Native: no DOM, no platform API.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ConfigField, ConfigProblem, PlannedChange, ProblemWords, SchemaValidator } from './config.js';
import { diffValues, initialValues, valueMap } from './config.js';
import { type DraftStore, draftSlot } from './draftStore.js';
import { validateConfig } from './standardSchema.js';
import {
  canAdvance,
  createWizardState,
  isDirty,
  shouldConfirmLeave,
  toDraft,
  valuesDiffer,
  type WizardAction,
  type WizardState,
  type WizardStatus,
  type WizardStep,
  wizardReducer,
  wizardStatuses,
} from './wizard.js';

export type ConfigFormOptions = {
  fields: readonly ConfigField[];
  /** The product's JSON Schema validator (ajvValidator or cfworkerValidator); without it only coercion and the secret rules run. */
  validator?: SchemaValidator;
  words?: ProblemWords;
  /**
   * Problems the server returned for the last validate or plan call; they clear when the field they name changes, and a new
   * answer shows again. A change in severity counts as a new answer. For the same code and key, an error and its
   * message take priority over a warning. Pass an empty list while a call runs, or the same answer twice in a row counts as one.
   */
  serverProblems?: readonly ConfigProblem[];
  /** Start from these values instead of the effective ones. */
  initial?: Record<string, unknown>;
};

export type ConfigFormApi = {
  /** The text of every field (a secret field holds a reference or what the person typed). */
  values: Record<string, unknown>;
  set(key: string, value: unknown): void;
  reset(): void;
  /** The typed document: numbers as numbers, secrets as canonical references, invalid secrets left out. */
  typed: Record<string, unknown>;
  problems: ConfigProblem[];
  problemsFor(key: string): ConfigProblem[];
  hasErrors: boolean;
  changes: PlannedChange[];
  dirty: boolean;
};

function mergeProblems(local: ConfigProblem[], server: readonly ConfigProblem[], touched: ReadonlySet<string>): ConfigProblem[] {
  const keep = server.filter((p) => p.key === undefined || !touched.has(p.key));
  const merged = new Map<string, ConfigProblem>();
  for (const problem of [...local, ...keep]) {
    const id = JSON.stringify([problem.code, problem.key]);
    const prior = merged.get(id);
    if (!prior || (prior.severity === 'warning' && problem.severity === 'error')) merged.set(id, problem);
  }
  return [...merged.values()];
}

// useTouched holds the fields edited since the last answer of the server. An answer is new when it says something else, not
// when it is another array: a page may build the list on every render.
function useTouched(serverProblems: readonly ConfigProblem[]) {
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const answer = JSON.stringify(serverProblems.map((p) => [p.code, p.key, p.message, p.severity]));
  const [seen, setSeen] = useState(answer);
  if (seen !== answer) {
    setSeen(answer);
    setTouched(new Set());
  }
  // One array for one answer: a parent that keeps each change in its state would otherwise render for ever.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the answer captures what the problems say
  const problems = useMemo(() => serverProblems, [answer]);
  return [touched, setTouched, problems] as const;
}

export function useConfigForm({ fields, validator, words, serverProblems: given = [], initial }: ConfigFormOptions): ConfigFormApi {
  const start = useMemo(() => (initial ? valueMap(initial) : initialValues(fields)), [fields, initial]);
  const [values, setValues] = useState<Record<string, unknown>>(start);
  const [touched, setTouched, serverProblems] = useTouched(given);
  const set = useCallback(
    (key: string, value: unknown) => {
      setValues((v) => (v[key] === value ? v : valueMap(v, { [key]: value })));
      setTouched((t) => (t.has(key) ? t : new Set(t).add(key)));
    },
    [setTouched],
  );
  const reset = useCallback(() => {
    setValues(start);
    setTouched(new Set());
  }, [start, setTouched]);
  const { typed, problems } = useMemo(() => {
    const result = validateConfig(fields, values, validator, words);
    return { typed: result.values, problems: mergeProblems(result.problems, serverProblems, touched) };
  }, [fields, values, validator, words, serverProblems, touched]);
  const changes = useMemo(() => diffValues(fields, start, typed), [fields, start, typed]);
  return {
    values,
    set,
    reset,
    typed,
    problems,
    problemsFor: (key) => problems.filter((p) => p.key === key),
    hasErrors: problems.some((p) => p.severity === 'error'),
    changes,
    dirty: valuesDiffer(values, start),
  };
}

export type WizardOptions = ConfigFormOptions & {
  steps: readonly WizardStep[];
  /** A new storage or key starts a new wizard. Without a store the wizard does not persist or resume. */
  draft?: DraftStore;
  onFinish?: (typed: Record<string, unknown>, changes: PlannedChange[]) => void;
};

export type WizardApi = ConfigFormApi & {
  steps: readonly WizardStep[];
  index: number;
  step: WizardStep;
  statuses: WizardStatus[];
  canNext: boolean;
  isLast: boolean;
  next(): void;
  back(): void;
  go(index: number): void;
  finished: boolean;
  /** True while a stored draft is being read; the first step should not be edited yet. */
  loadingDraft: boolean;
  /** True when a draft was found and applied. */
  resumed: boolean;
  /** True when the draft store failed and drafts live in memory only. */
  draftDegraded: boolean;
  /** Leaving now would lose edits: the unsaved-changes guard. */
  confirmLeave: boolean;
};

function reduceWizard(state: WizardState, action: WizardAction | { type: 'start'; initial: Record<string, unknown> }) {
  return action.type === 'start' ? createWizardState(action.initial) : wizardReducer(state, action);
}

export function useWizard(options: WizardOptions): WizardApi {
  const { fields, steps, draft, onFinish, validator, words, serverProblems: given = [], initial } = options;
  const start = useMemo(() => initial ?? initialValues(fields), [fields, initial]);
  const [previous, dispatch] = useReducer(reduceWizard, start, createWizardState);
  const [touched, setTouched, serverProblems] = useTouched(given);
  const [loadingDraft, setLoadingDraft] = useState(draft !== undefined);
  const [resumed, setResumed] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const slot = draftSlot(draft);
  const [mounted, setMounted] = useState(slot);
  const switched = mounted.key !== slot.key || mounted.storage !== slot.storage;
  const state = switched ? createWizardState(start) : previous;
  if (switched) {
    setMounted(slot);
    dispatch({ type: 'start', initial: start });
    setTouched(new Set());
    setLoadingDraft(draft !== undefined);
    setResumed(false);
    setDegraded(false);
  }

  const { typed, problems } = useMemo(() => {
    const result = validateConfig(fields, state.values, validator, words);
    return { typed: result.values, problems: mergeProblems(result.problems, serverProblems, touched) };
  }, [fields, state.values, validator, words, serverProblems, touched]);
  const changes = useMemo(() => diffValues(fields, start, typed), [fields, start, typed]);

  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  // Resume once per storage and key.
  useEffect(() => {
    const { store } = mounted;
    if (!store) return;
    let live = true;
    store.load().then((d) => {
      if (!live) return;
      if (d) {
        dispatch({ type: 'restore', draft: d, steps: stepsRef.current });
        setResumed(true);
      }
      setDegraded(store.degraded);
      setLoadingDraft(false);
    });
    return () => {
      live = false;
    };
  }, [mounted]);

  // Save after every change; clear once finished or back at a pristine start.
  useEffect(() => {
    const { store } = mounted;
    if (!store || loadingDraft) return;
    let live = true;
    const run = async () => {
      // A pristine wizard (back at the start with nothing edited) holds no draft, so Start over also clears the stored one.
      if (state.finished || (!isDirty(state) && state.index === 0)) await store.clear();
      else await store.save(toDraft(fields, state));
      if (live) setDegraded(store.degraded);
    };
    run();
    return () => {
      live = false;
    };
  }, [mounted, state, fields, loadingDraft]);

  const finishedRef = useRef(false);
  useEffect(() => {
    if (state.finished && !finishedRef.current) {
      finishedRef.current = true;
      onFinish?.(typed, changes);
    }
    if (!state.finished) finishedRef.current = false;
  }, [state.finished, onFinish, typed, changes]);

  const set = useCallback(
    (key: string, value: unknown) => {
      dispatch({ type: 'set', key, value });
      setTouched((t) => (t.has(key) ? t : new Set(t).add(key)));
    },
    [setTouched],
  );

  const step = steps[state.index] as WizardStep;
  return {
    values: state.values,
    set,
    reset: () => {
      dispatch({ type: 'reset' });
      setTouched(new Set());
      setResumed(false);
    },
    typed,
    problems,
    problemsFor: (key) => problems.filter((p) => p.key === key),
    hasErrors: problems.some((p) => p.severity === 'error'),
    changes,
    dirty: isDirty(state),
    steps,
    index: state.index,
    step,
    statuses: wizardStatuses(steps, state, problems),
    canNext: canAdvance(steps, state, problems),
    isLast: state.index === steps.length - 1,
    next: () => dispatch({ type: 'next', steps, problems }),
    back: () => dispatch({ type: 'back' }),
    go: (index) => dispatch({ type: 'go', index, steps, problems }),
    finished: state.finished,
    loadingDraft,
    resumed,
    draftDegraded: degraded,
    confirmLeave: shouldConfirmLeave(state),
  };
}

export type { WizardState };
