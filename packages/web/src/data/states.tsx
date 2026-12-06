import {
  type CountTextProps,
  type DownloadActionProps,
  defaultDownloadLabels,
  defaultEmptyLabels,
  defaultPartialLabels,
  type EmptyStateProps,
  type ErrorStateProps,
  type PartialBannerProps,
  type RedactedValueProps,
} from '@moabualruz/rice-ui-core/contracts';
import { defaultErrorLabels, describeCount, describeCoverage, describeError, describeExport, describeRedaction } from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { ActionButton } from '../aria/ActionButton';
import { Notice } from '../overlays/Notice';
import { IconGlyph } from '../ui/Icon';
import { Empty, x } from '../ui/kit';
import { bp } from '../ui/media.stylex';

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
  error: { color: t.danger, fontSize: t.fs1, fontWeight: t.fwEmph },
  anchor: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: t.sp3,
    minHeight: '34px',
    paddingInline: t.sp6,
    borderRadius: t.rMd,
    backgroundColor: { default: t.surface, [bp.hover]: { default: t.surface, ':hover': t.surface2 } },
    color: t.fg,
    fontWeight: t.fwEmph,
    textDecorationLine: 'none',
    boxShadow: {
      default: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}`,
      [bp.hover]: { default: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}`, ':hover': `${t.shadow1}, inset 0 0 0 1px ${t.accent}` },
    },
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
    transitionProperty: 'background-color, box-shadow',
    transitionDuration: t.durFast,
  },
});

// Every state here takes its shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type {
  CountTextProps,
  DownloadActionProps,
  DownloadLabels,
  EmptyLabels,
  EmptyStateProps,
  ErrorStateProps,
  PartialBannerProps,
  PartialLabels,
  RedactedValueProps,
} from '@moabualruz/rice-ui-core/contracts';
export { defaultDownloadLabels, defaultEmptyLabels, defaultPartialLabels };

// ---- EmptyState ----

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

/** DownloadAction starts an export (carrier for CB-11) and says what the file is: its format, size and rows. */
export function DownloadAction({ children, info, href, filename, onDownload, state = 'idle', labels }: DownloadActionProps) {
  const l = { ...defaultDownloadLabels, ...labels };
  const detail = info ? describeExport(info) : '';
  return (
    <span {...stylex.props(s.download)}>
      {href ? (
        <a href={href} download={filename ?? ''} {...stylex.props(s.anchor)}>
          <IconGlyph name="download" size={15} />
          {children}
        </a>
      ) : (
        <ActionButton isPending={state === 'preparing'} onPress={onDownload}>
          <IconGlyph name="download" size={15} />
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
        <span role="alert" {...stylex.props(s.error)}>
          {l.failed}
        </span>
      ) : null}
    </span>
  );
}
