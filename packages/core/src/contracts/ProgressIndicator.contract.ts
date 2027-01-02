// The ProgressIndicator contract: the one props type the web (packages/web/src/status/ProgressIndicator.tsx) and native
// (packages/native/src/status/ProgressIndicator.tsx) renderers both take (docs/STANDARD.md). It is truthful progress: a
// value is the known completed fraction of the work, and unknown-length work is indeterminate, never an invented
// fraction. It has no words of its own: the name is the product's `label`.

export type ProgressIndicatorSize = 'sm' | 'md' | 'lg';

/** The drawn ring diameter of each size, in CSS pixels or density independent points. */
export const progressIndicatorSizes: Record<ProgressIndicatorSize, number> = { sm: 20, md: 32, lg: 64 };

export type ProgressIndicatorProps = {
  /** What is in progress ("Uploading the report"); a progress indicator always has a name. */
  label: string;
  /** The completed fraction of known work, from 0 to 1. Omit it for work of unknown length (indeterminate). */
  value?: number;
  /** Visible text next to the ring ("3 of 10 files"); it is also the spoken value. */
  valueText?: string;
  /** Default md. */
  size?: ProgressIndicatorSize | number;
};

export class ProgressIndicatorError extends Error {
  readonly code: 'missing-label' | 'invalid-value' | 'invalid-size';
  constructor(code: 'missing-label' | 'invalid-value' | 'invalid-size', message: string) {
    super(message);
    this.name = 'ProgressIndicatorError';
    this.code = code;
  }
}

/** checkProgress throws on a caller bug: an empty name, an invalid fraction from 0 to 1, or a non-positive/non-finite numeric size. */
export function checkProgress({ label, value, size }: Pick<ProgressIndicatorProps, 'label' | 'value' | 'size'>): void {
  if (!label.trim()) throw new ProgressIndicatorError('missing-label', 'ProgressIndicator needs a label that names the work');
  if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1))
    throw new ProgressIndicatorError('invalid-value', `ProgressIndicator value must be a fraction from 0 to 1 (got ${String(value)})`);
  if (typeof size === 'number' && (!Number.isFinite(size) || size <= 0))
    throw new ProgressIndicatorError('invalid-size', `ProgressIndicator size must be a positive finite number (got ${String(size)})`);
}
