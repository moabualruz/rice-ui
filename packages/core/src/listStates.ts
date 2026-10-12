// The standard states of a list or a table (ticket rice-ui-v1/18), headless: how an api/v1 error is shown without being
// rewritten, how partial coverage is worded, how a redacted field and an export are described. The words are English
// defaults a product replaces through `labels`; the codes and identifiers are shown exactly as the API returned them.

import { formatRatio, type Ratio, type RatioLabels } from './status.js';

/** The api/v1 error object (rice-contracts schemas/api/v1/error.schema.json). It never carries a stack trace or a secret. */
export type ApiError = {
  class: 'denied' | 'stale-version' | 'not-found' | 'invalid' | 'unavailable-backend' | 'canceled' | 'rate-limited' | 'unsupported' | 'conflict';
  code: string;
  message: string;
  correlationId: string;
  retry?: { retryable: boolean; afterSeconds?: number };
  requiredScopes?: string[];
  currentVersion?: string;
  fields?: { pointer: string; code: string }[];
};

export type ErrorLabels = {
  title: string;
  class: string;
  code: string;
  requestId: string;
  scopes: string;
  fields: string;
  retryAfter: (seconds: number) => string;
  notRetryable: string;
};
export const defaultErrorLabels: ErrorLabels = {
  title: 'Something went wrong',
  class: 'Class',
  code: 'Code',
  requestId: 'Request id',
  scopes: 'Required scopes',
  fields: 'Fields',
  retryAfter: (seconds) => `Retry in ${seconds} seconds`,
  notRetryable: 'Retrying will not help',
};

export type ErrorLine = { label: string; value: string };

/**
 * describeError lists what the API said, verbatim: the message exactly as returned, then the class, the code, the request
 * (correlation) id, the scopes the call needed and the offending fields. Nothing is paraphrased, so a person can quote it
 * to support and a support person can find the request.
 */
export function describeError(error: ApiError, labels: Partial<ErrorLabels> = {}): { message: string; lines: ErrorLine[]; retryable: boolean; retryNote: string | undefined } {
  const l = { ...defaultErrorLabels, ...labels };
  const lines: ErrorLine[] = [
    { label: l.class, value: error.class },
    { label: l.code, value: error.code },
    { label: l.requestId, value: error.correlationId },
  ];
  if (error.requiredScopes?.length) lines.push({ label: l.scopes, value: error.requiredScopes.join(', ') });
  if (error.fields?.length) lines.push({ label: l.fields, value: error.fields.map((f) => `${f.pointer || '/'} (${f.code})`).join(', ') });
  const retryable = error.retry?.retryable === true;
  const retryNote = error.retry === undefined ? undefined : retryable ? (error.retry.afterSeconds ? l.retryAfter(error.retry.afterSeconds) : undefined) : l.notRetryable;
  return { message: error.message, lines, retryable, retryNote };
}

export type Coverage = {
  /** Sources that answered. */
  answered: number;
  /** All sources the view is about. */
  total: number;
  /** Sources that did not answer, by name; they are inside the total. */
  missing?: string[];
  /** Why the coverage is partial, in the product's words. */
  reason?: string;
};

export type CoverageLabels = RatioLabels & {
  /** "Searched 4 of 5 sources" */
  scope: (text: string) => string;
  missing: (names: string) => string;
};
export const defaultCoverageLabels: Pick<CoverageLabels, 'scope' | 'missing'> = {
  scope: (text) => `Covers ${text}`,
  missing: (names) => `Not answered: ${names}`,
};

/**
 * describeCoverage words a partial answer. Full coverage is not partial and needs no banner; anything less, or a total
 * that cannot be trusted, is partial, and the banner names the sources that did not answer.
 */
export function describeCoverage(
  coverage: Coverage,
  labels: Partial<CoverageLabels> = {},
): { partial: boolean; text: string; missing: string | undefined; reason: string | undefined } {
  const l = { ...defaultCoverageLabels, ...labels };
  const ratio: Ratio = { numerator: coverage.answered, denominator: coverage.total };
  const formatted = formatRatio(ratio, labels);
  const partial = formatted.kind !== 'value' || coverage.answered < coverage.total;
  const missing = coverage.missing?.length ? l.missing(coverage.missing.join(', ')) : undefined;
  return { partial, text: l.scope(formatted.text), missing, reason: coverage.reason };
}

/** A field the API withheld. The value is never present; the reason is the owner's. */
export type Redaction = { redacted: true; reason?: string };
export const isRedaction = (value: unknown): value is Redaction => typeof value === 'object' && value !== null && (value as { redacted?: unknown }).redacted === true;

export type RedactionLabels = { redacted: string; because: (reason: string) => string };
export const defaultRedactionLabels: RedactionLabels = { redacted: 'Redacted', because: (reason) => `Redacted: ${reason}` };

export const describeRedaction = (value: Redaction, labels: Partial<RedactionLabels> = {}): string => {
  const l = { ...defaultRedactionLabels, ...labels };
  return value.reason ? l.because(value.reason) : l.redacted;
};

/** 1536 becomes "1.5 KB" (binary units). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? value : Number(value.toFixed(1))} ${units[unit]}`;
}

export type ExportInfo = { format: string; bytes?: number; rows?: number };
export const describeExport = (info: ExportInfo): string =>
  [info.format.toUpperCase(), info.bytes === undefined ? '' : formatBytes(info.bytes), info.rows === undefined ? '' : `${info.rows} rows`].filter(Boolean).join(', ');
