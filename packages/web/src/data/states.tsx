import {
  type ApiError,
  type Count,
  type CountLabels,
  type Coverage,
  type CoverageLabels,
  defaultErrorLabels,
  describeCount,
  describeCoverage,
  describeError,
  describeExport,
  describeRedaction,
  type ErrorLabels,
  type ExportInfo,
  type Redaction,
  type RedactionLabels,
} from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { Notice } from '../overlays/Notice';
import { Empty, x } from '../ui/kit';

// The standard states of a list or a table (ticket rice-ui-v1/18). They are the rule of doc 50 made visible: a count is
// shown only when it was observed (zero only for an observed zero), an unavailable source reads as unknown, a partial
// answer says what is missing, an API error is shown as the API wrote it, and a redacted field never carries its value.

const s = stylex.create({
  lines: { display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: t.sp5, rowGap: t.sp2, margin: 0, fontSize: t.fs1 },
  dt: { color: t.fg3 },
  dd: { margin: 0, fontFamily: t.fontMono, overflowWrap: 'anywhere' },
  message: { margin: 0, overflowWrap: 'anywhere' },
  unknown: { color: t.unknownFg, fontStyle: 'italic' },
  redacted: { display: 'inline-flex', alignItems: 'center', gap: t.sp3, color: t.fg3, fontSize: t.fs1 },
  redactedBar: { letterSpacing: '0.1em', fontFamily: t.fontMono },
  download: { display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: t.sp4 },
  info: { color: t.fg3, fontSize: t.fs1 },
  anchor: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: '34px',
    paddingInline: t.sp6,
    borderRadius: t.rMd,
    backgroundColor: t.surface2,
    color: t.fg,
    fontWeight: t.fwEmph,
    textDecorationLine: 'none',
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
});

// ---- EmptyState ----

export type EmptyLabels = { filteredTitle: string; filteredBody: string; clearFilters: string };
export const defaultEmptyLabels: EmptyLabels = {
  filteredTitle: 'Nothing matches these filters',
  filteredBody: 'Change or clear the filters to see more.',
  clearFilters: 'Clear filters',
};

export type EmptyStateProps = {
  title: string;
  children?: ReactNode;
  /** True when the list is empty because of the filters, not because nothing exists: the wording and the Clear action change. */
  filtered?: boolean;
  onClearFilters?: () => void;
  action?: ReactNode;
  labels?: Partial<EmptyLabels>;
};

/** EmptyState is an observed zero: the source answered and there is nothing. An unavailable source is not this, it is ErrorState or unknown. */
export function EmptyState({ title, children, filtered, onClearFilters, action, labels }: EmptyStateProps) {
  const l = { ...defaultEmptyLabels, ...labels };
  if (filtered)
    return (
      <Empty title={l.filteredTitle} action={onClearFilters ? <ActionButton onPress={onClearFilters}>{l.clearFilters}</ActionButton> : action}>
        {children ?? l.filteredBody}
      </Empty>
    );
  return (
    <Empty title={title} action={action}>
      {children}
    </Empty>
  );
}

// ---- ErrorState ----

export type ErrorStateProps = {
  error: ApiError;
  /** Retries the request. Shown unless the API said retrying will not help. */
  onRetry?: () => void;
  retryLabel?: string;
  labels?: Partial<ErrorLabels>;
};

/** ErrorState renders the API's error object as returned: the message verbatim, the class, the code and the request id, and a retry action. */
export function ErrorState({ error, onRetry, retryLabel = 'Try again', labels }: ErrorStateProps) {
  const d = describeError(error, labels);
  const l = { ...defaultErrorLabels, ...labels };
  const canRetry = onRetry !== undefined && error.retry?.retryable !== false;
  return (
    <Empty title={l.title} icon="i-alert" bad action={canRetry ? <ActionButton onPress={onRetry}>{retryLabel}</ActionButton> : undefined}>
      <span {...stylex.props(s.message)}>{d.message}</span>
      <dl {...stylex.props(s.lines)}>
        {d.lines.map((line) => (
          <div key={line.label} style={{ display: 'contents' }}>
            <dt {...stylex.props(s.dt)}>{line.label}</dt>
            <dd {...stylex.props(s.dd)}>{line.value}</dd>
          </div>
        ))}
      </dl>
      {d.retryNote ? <span {...stylex.props(x.muted)}>{d.retryNote}</span> : null}
    </Empty>
  );
}

// ---- PartialBanner ----

export type PartialLabels = { title: string };
export const defaultPartialLabels: PartialLabels = { title: 'Partial results' };

export type PartialBannerProps = {
  coverage: Coverage;
  labels?: Partial<PartialLabels & CoverageLabels>;
};

/** PartialBanner says which part of the answer is missing and why. Full coverage renders nothing. */
export function PartialBanner({ coverage, labels }: PartialBannerProps) {
  const d = describeCoverage(coverage, labels);
  if (!d.partial) return null;
  const title = labels?.title ?? defaultPartialLabels.title;
  return (
    <Notice title={title} tone="warn">
      {[d.text, d.missing, d.reason].filter(Boolean).join('. ')}
    </Notice>
  );
}

// ---- CountText ----

export type CountTextProps = { count: Count; labels?: Partial<CountLabels>; unit?: string };

/** CountText shows an observed number, zero included, or the unknown word with a question mark; never a zero for an unavailable count. */
export function CountText({ count, labels, unit }: CountTextProps) {
  const d = describeCount(count, labels);
  return d.known ? (
    <span data-count="observed" {...stylex.props(x.num)}>
      {unit ? `${d.text} ${unit}` : d.text}
    </span>
  ) : (
    <span data-count="unknown" {...stylex.props(s.unknown)}>
      <span aria-hidden="true">? </span>
      {d.text}
    </span>
  );
}

// ---- RedactedValue ----

export type RedactedValueProps = { value: Redaction; labels?: Partial<RedactionLabels> };

/** RedactedValue stands where a withheld field would be. It has no value to leak: only the bars, the word and the owner's reason. */
export function RedactedValue({ value, labels }: RedactedValueProps) {
  const text = describeRedaction(value, labels);
  return (
    <span data-redacted="true" {...stylex.props(s.redacted)}>
      <span aria-hidden="true" {...stylex.props(s.redactedBar)}>
        ████
      </span>
      <span>{text}</span>
    </span>
  );
}

// ---- DownloadAction ----

export type DownloadLabels = { preparing: string; failed: string };
export const defaultDownloadLabels: DownloadLabels = { preparing: 'Preparing', failed: 'The export failed' };

export type DownloadActionProps = {
  /** The action's name, for example "Download audit export". */
  children: string;
  info?: ExportInfo;
  /** A link to a file the product already has; rendered as an anchor with the download attribute. */
  href?: string;
  filename?: string;
  /** Produces the file on demand; the button is pending while it runs. */
  onDownload?: () => void;
  state?: 'idle' | 'preparing' | 'failed';
  labels?: Partial<DownloadLabels>;
};

/** DownloadAction starts an export (carrier for CB-11) and says what the file is: its format, size and rows. */
export function DownloadAction({ children, info, href, filename, onDownload, state = 'idle', labels }: DownloadActionProps) {
  const l = { ...defaultDownloadLabels, ...labels };
  const detail = info ? describeExport(info) : '';
  return (
    <span {...stylex.props(s.download)}>
      {href ? (
        <a href={href} download={filename ?? ''} {...stylex.props(s.anchor)}>
          {children}
        </a>
      ) : (
        <ActionButton isPending={state === 'preparing'} onPress={onDownload}>
          {children}
        </ActionButton>
      )}
      {detail ? <span {...stylex.props(s.info)}>{detail}</span> : null}
      {state === 'preparing' ? (
        <span role="status" {...stylex.props(s.info)}>
          {l.preparing}
        </span>
      ) : null}
      {state === 'failed' ? (
        <span role="alert" {...stylex.props(s.info)}>
          {l.failed}
        </span>
      ) : null}
    </span>
  );
}
