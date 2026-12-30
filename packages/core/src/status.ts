// The status and freshness vocabulary (ticket rice-ui-v1/19): headless, DOM free, no React, no Intl. It is the
// rule set every dashboard obeys, so the 18 dashboards and the linked-context panels cannot each reinvent it:
//
//   - a source has an authority and an observation time; a reading older than its freshness budget is stale;
//   - a count carries its denominator and an unknown count; zero is shown only for an observed zero;
//   - an unavailable, denied or unqualified source is unknown, never zero and never healthy;
//   - an aggregate is never green over anything stale, unknown, unqualified or unavailable.
//
// Product vocabulary stays out. Tones are the shared set (the same names as the token package), words and
// thresholds are caller supplied, and every default string is English that a product replaces through `labels`.

export const STATUS_TONES = ['success', 'info', 'warn', 'danger', 'neutral', 'stale', 'unknown', 'partial'] as const;
export type StatusTone = (typeof STATUS_TONES)[number];

/** How trustworthy the time of a reading is. */
export type Freshness = 'fresh' | 'stale' | 'unknown' | 'partial';

/** What the source itself reported about the reading. */
export type SourceState = 'ok' | 'partial' | 'unavailable' | 'denied';

export type StatusErrorCode = 'invalid-budget' | 'invalid-now';

/** The only error the vocabulary throws: a caller bug (a budget or clock that is not a usable number). */
export class StatusError extends Error {
  readonly code: StatusErrorCode;
  constructor(code: StatusErrorCode, message: string) {
    super(message);
    this.name = 'StatusError';
    this.code = code;
  }
}

export type TimeLike = Date | number | string | null | undefined;

/** toMs reads a Date, epoch milliseconds or an ISO 8601 string with Z or a numeric offset. */
export function toMs(value: TimeLike): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string' && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return undefined;
  const ms = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(new Date(ms).getTime()) ? ms : undefined;
}

export type FreshnessInput = {
  /** When the source was last observed; missing or unparseable means unknown. */
  observedAt: TimeLike;
  now: Date | number;
  /** The most the reading may age before it is stale; zero means any age above zero is stale. */
  budgetMs: number;
  /** What the source said about itself; default ok. */
  state?: SourceState;
  /** An observation this far ahead of now is clock skew and tolerated as age zero; further ahead is unknown. Default 5000. */
  skewMs?: number;
};

/**
 * classifyFreshness gives fresh, stale, unknown or partial. Precedence, worst first: unknown (no usable
 * observation, an observation from the future, or a source that is unavailable or denied), then stale (older
 * than the budget), then partial (the source reported partial coverage), else fresh. A reading is fresh only
 * when its age is within the budget and the source reported ok.
 */
export function classifyFreshness(input: FreshnessInput): Freshness {
  if (!Number.isFinite(input.budgetMs) || input.budgetMs < 0)
    throw new StatusError('invalid-budget', `budgetMs must be a finite number of milliseconds, zero or more (got ${String(input.budgetMs)})`);
  const now = toMs(input.now);
  if (now === undefined) throw new StatusError('invalid-now', 'now must be a Date or epoch milliseconds');
  const state = input.state ?? 'ok';
  if (state === 'unavailable' || state === 'denied') return 'unknown';
  const observed = toMs(input.observedAt);
  if (observed === undefined) return 'unknown';
  const age = now - observed;
  if (age < -(input.skewMs ?? 5000)) return 'unknown';
  if (Math.max(0, age) > input.budgetMs) return 'stale';
  return state === 'partial' ? 'partial' : 'fresh';
}

export type Ratio = {
  /** Items known to satisfy the claim. */
  numerator: number;
  /** All items the claim is about. */
  denominator: number;
  /** Items whose state could not be observed; they are inside the denominator. */
  unknown?: number;
  /** An unavailable or denied source has no count at all. */
  state?: SourceState;
};

export type RatioKind = 'value' | 'partial' | 'none' | 'unknown';
export type RatioReason = 'unavailable' | 'denied' | 'invalid' | 'all-unknown' | 'no-items' | 'partial-coverage' | 'observed';

export type RatioText = {
  kind: RatioKind;
  reason: RatioReason;
  /** The text to show; it never states 0 percent for an unavailable source, a zero denominator or an all-unknown count. */
  text: string;
  /** Rounded percent of the denominator that is known to satisfy the claim; null unless the count was observed. */
  percent: number | null;
  /** Lower and upper bound of the true share, as fractions: unknown items count as no and as yes. Null when not observed. */
  min: number | null;
  max: number | null;
};

export type RatioLabels = {
  unavailable: string;
  denied: string;
  unknown: string;
  none: string;
  /** "3 of 10" */
  of: (numerator: number, denominator: number) => string;
  /** "12%", "<1%" or ">99%" */
  percent: (value: number, bound: 'exact' | 'below-one' | 'above-ninety-nine') => string;
  /** ", 2 unknown" is added after the count. */
  unknownCount: (count: number) => string;
};

export const defaultRatioLabels: RatioLabels = {
  unavailable: 'Unavailable',
  denied: 'Not permitted',
  unknown: 'Unknown',
  none: 'No items',
  of: (n, d) => `${n} of ${d}`,
  percent: (value, bound) => (bound === 'below-one' ? '<1%' : bound === 'above-ninety-nine' ? '>99%' : `${value}%`),
  unknownCount: (count) => `${count} unknown`,
};

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

const unknownText = (reason: RatioReason, labels: RatioLabels): RatioText => ({
  kind: 'unknown',
  reason,
  text: reason === 'unavailable' ? labels.unavailable : reason === 'denied' ? labels.denied : labels.unknown,
  percent: null,
  min: null,
  max: null,
});

/**
 * formatRatio renders a count with its denominator. It never renders 0 percent for something that was not
 * observed: an unavailable or denied source, malformed numbers, a zero denominator (no items, not zero percent)
 * and a count whose every item is unknown all give a word, a null percent and no bounds. A small non-zero
 * share reads "<1%" and a share just below all reads ">99%", so rounding never claims none or all.
 */
export function formatRatio(ratio: Ratio, labels: Partial<RatioLabels> = {}): RatioText {
  const l: RatioLabels = { ...defaultRatioLabels, ...labels };
  const state = ratio.state ?? 'ok';
  if (state === 'unavailable') return unknownText('unavailable', l);
  if (state === 'denied') return unknownText('denied', l);
  const unknown = ratio.unknown ?? 0;
  const { numerator, denominator } = ratio;
  if (!isCount(numerator) || !isCount(denominator) || !isCount(unknown) || numerator + unknown > denominator) return unknownText('invalid', l);
  if (denominator === 0) return { kind: 'none', reason: 'no-items', text: l.none, percent: null, min: null, max: null };
  if (unknown >= denominator) return unknownText('all-unknown', l);
  const share = numerator / denominator;
  const rounded = Math.round(share * 100);
  const bound = numerator > 0 && rounded === 0 ? 'below-one' : numerator < denominator && rounded === 100 ? 'above-ninety-nine' : 'exact';
  const percent = l.percent(rounded, bound);
  const base = `${l.of(numerator, denominator)} (${percent})`;
  const partial = unknown > 0 || state === 'partial';
  return {
    kind: partial ? 'partial' : 'value',
    reason: partial ? 'partial-coverage' : 'observed',
    text: unknown > 0 ? `${base}, ${l.unknownCount(unknown)}` : base,
    percent: rounded,
    min: share,
    max: (numerator + unknown) / denominator,
  };
}

export type StatusInput = {
  id: string;
  /** What the source reports. The uncertainty tones (stale, unknown, partial) are accepted and count as such. */
  tone: StatusTone;
  /** Default fresh. */
  freshness?: Freshness;
  /** False when the source is not qualified to make the claim (default true). */
  qualified?: boolean;
  /** False when the source could not be read at all (default true). */
  available?: boolean;
};

export type AggregateReasonKind = 'danger' | 'warn' | 'unavailable' | 'unknown' | 'unqualified' | 'stale' | 'partial' | 'no-inputs';
export type AggregateReason = { id: string; kind: AggregateReasonKind };
export type Aggregate = { tone: StatusTone; reasons: AggregateReason[] };

// Worst first when read from the right. A real failure and a real warning are never hidden by missing data;
// missing, old or incomplete data is never hidden by a healthy-looking input; success needs every input to be
// success, fresh, qualified and available.
const RANK: Record<StatusTone, number> = { success: 0, neutral: 1, info: 2, partial: 3, stale: 4, unknown: 5, warn: 6, danger: 7 };

/**
 * aggregateStatus folds the status of several sources into one tone. It returns success only when every input
 * is success, fresh, qualified and available; any stale, unknown, unqualified or unavailable input refuses
 * green (the result is the worst tone, with a reason naming each input that held it back). No inputs is
 * unknown, never success. The result does not depend on input order.
 */
export function aggregateStatus(inputs: readonly StatusInput[]): Aggregate {
  if (inputs.length === 0) return { tone: 'unknown', reasons: [{ id: '', kind: 'no-inputs' }] };
  const reasons: AggregateReason[] = [];
  let tone: StatusTone = 'success';
  const raise = (next: StatusTone) => {
    if (RANK[next] > RANK[tone]) tone = next;
  };
  for (const input of inputs) {
    raise(input.tone);
    if (input.tone === 'danger') reasons.push({ id: input.id, kind: 'danger' });
    else if (input.tone === 'warn') reasons.push({ id: input.id, kind: 'warn' });
    else if (input.tone === 'stale' || input.tone === 'unknown' || input.tone === 'partial') reasons.push({ id: input.id, kind: input.tone });
    if (input.available === false) {
      raise('unknown');
      reasons.push({ id: input.id, kind: 'unavailable' });
    }
    if (input.qualified === false) {
      raise('unknown');
      reasons.push({ id: input.id, kind: 'unqualified' });
    }
    const freshness = input.freshness ?? 'fresh';
    if (freshness !== 'fresh') {
      raise(freshness);
      if (input.tone !== freshness) reasons.push({ id: input.id, kind: freshness });
    }
  }
  return { tone, reasons };
}

export type DurationUnit = 'second' | 'minute' | 'hour' | 'day';

export type FreshnessLabels = {
  fresh: string;
  stale: string;
  unknown: string;
  partial: string;
  justNow: string;
  neverObserved: string;
  /** "3 minutes" */
  unit: (count: number, unit: DurationUnit) => string;
  /** "3 minutes ago" from "3 minutes" */
  ago: (duration: string) => string;
  /** "observed 3 minutes ago, 2026-10-12 14:03:00 UTC" */
  observed: (relative: string, absolute: string) => string;
  /** "budget 5 minutes" */
  budget: (duration: string) => string;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const defaultFreshnessLabels: FreshnessLabels = {
  fresh: 'Fresh',
  stale: 'Stale',
  unknown: 'Unknown',
  partial: 'Partial',
  justNow: 'just now',
  neverObserved: 'never observed',
  unit: (count, unit) => plural(count, unit),
  ago: (duration) => `${duration} ago`,
  observed: (relative, absolute) => `observed ${relative}, ${absolute}`,
  budget: (duration) => `budget ${duration}`,
};

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** formatUtc is "2026-10-12 14:03:00 UTC": exact, locale free and the same on every runtime (Hermes has no full Intl). */
export function formatUtc(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

const UNITS: [DurationUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
  ['second', 1000],
];

/** formatDuration names the largest whole unit: 59 s, 5 minutes, 3 hours, 2 days. Under one second it is 0 seconds. */
export function formatDuration(ms: number, labels: Pick<FreshnessLabels, 'unit'> = defaultFreshnessLabels): string {
  const abs = Math.max(0, ms);
  for (const [unit, size] of UNITS) if (abs >= size) return labels.unit(Math.floor(abs / size), unit);
  return labels.unit(0, 'second');
}

export type FreshnessDescription = {
  freshness: Freshness;
  /** The word for the state: Fresh, Stale, Unknown or Partial. */
  word: string;
  /** "3 minutes ago", "just now" or "never observed". */
  relative: string;
  /** The observation time in UTC, or null when it is unknown. */
  absolute: string | null;
  /** The same instant as ISO 8601, for a time element; null when absolute is null. */
  iso: string | null;
  /** The whole text a screen reader needs: state, relative and absolute time, budget. */
  label: string;
};

/**
 * describeFreshness classifies a reading and words it. The label carries the absolute time and the state as
 * text, so assistive technology never depends on a color or on a relative time that is stale by the time it is read.
 */
export function describeFreshness(input: FreshnessInput, labels: Partial<FreshnessLabels> = {}): FreshnessDescription {
  const l: FreshnessLabels = { ...defaultFreshnessLabels, ...labels };
  const freshness = classifyFreshness(input);
  const observed = toMs(input.observedAt);
  const now = toMs(input.now) as number;
  // A last observation is shown even when the source is unavailable now; one from the future is clock skew, not a time.
  const usable = observed !== undefined && observed - now <= (input.skewMs ?? 5000) ? observed : undefined;
  const age = usable === undefined ? undefined : Math.max(0, now - usable);
  const relative = age === undefined ? l.neverObserved : age < 5000 ? l.justNow : l.ago(formatDuration(age, l));
  const absolute = usable === undefined ? null : formatUtc(usable);
  const word = l[freshness];
  const parts = [word];
  parts.push(absolute === null ? relative : l.observed(relative, absolute));
  parts.push(l.budget(formatDuration(input.budgetMs, l)));
  return { freshness, word, relative, absolute, iso: usable === undefined ? null : new Date(usable).toISOString(), label: parts.join(', ') };
}

export type {
  ConflictReason,
  ControlStatus,
  ControlStatusKind,
  ControlStatusLabels,
  ControlStatusPresentation,
  ControlStatusTone,
  DeniedReason,
} from './controlStatus.js';
export { defaultControlStatusLabels, presentControlStatus } from './controlStatus.js';
export type { DeviceDisposition, DeviceFailure, HapticKind } from './feedback.js';
export { deviceTone, isDeviceFailure } from './feedback.js';
export type { Actor, AttributionLabels, EvidenceItem, EvidenceLabels, IntegrationLabels, StatusMatrixItem } from './status-views.js';
export { defaultAttributionLabels, defaultEvidenceLabels, defaultIntegrationLabels, unreadReliance } from './status-views.js';
