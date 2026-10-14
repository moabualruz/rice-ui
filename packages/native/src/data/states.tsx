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
import type { ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Notice } from '../overlays/Notice.tsx';
import { useTheme } from '../theme.tsx';

// The standard states of a list (ticket rice-ui-v1/18), the native side of the web components of the same names. They
// state the same rules: a count is shown only when it was observed (zero only for an observed zero), an unavailable source
// reads as unknown, a partial answer says what is missing, an API error is shown as the API wrote it, a redacted field has
// no value. Words are the product's through `labels`; every default is English.

// ---- Skeleton ----

export type SkeletonProps = { rows?: number; label?: string };

/** Skeleton is the loading state: placeholder bars in the shape of the rows to come, one status for assistive technology. */
export function Skeleton({ rows = 5, label = 'Loading' }: SkeletonProps) {
  const t = useTheme();
  return (
    <View role="status" accessible accessibilityLabel={label} accessibilityLiveRegion="polite" testID="skeleton" style={{ gap: t.sp4, paddingVertical: t.sp5 }}>
      {Array.from({ length: rows }, (_, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholder bars have no identity, only a position
          key={i}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ height: 14, width: `${90 - ((i * 17) % 40)}%`, borderRadius: t.rSm, backgroundColor: t.surface2 }}
        />
      ))}
    </View>
  );
}

// ---- EmptyState ----

export type EmptyLabels = { filteredTitle: string; filteredBody: string; clearFilters: string };
export const defaultEmptyLabels: EmptyLabels = {
  filteredTitle: 'Nothing matches these filters',
  filteredBody: 'Change or clear the filters to see more.',
  clearFilters: 'Clear filters',
};

export type EmptyStateProps = {
  title: string;
  children?: string;
  /** True when the list is empty because of the filters, not because nothing exists. */
  filtered?: boolean;
  onClearFilters?: () => void;
  action?: ReactNode;
  labels?: Partial<EmptyLabels>;
};

/** EmptyState is an observed zero: the source answered and there is nothing. An unavailable source is an ErrorState or unknown. */
export function EmptyState({ title, children, filtered, onClearFilters, action, labels }: EmptyStateProps) {
  const t = useTheme();
  const l = { ...defaultEmptyLabels, ...labels };
  const heading = filtered ? l.filteredTitle : title;
  const body = filtered ? (children ?? l.filteredBody) : children;
  return (
    <View testID="empty-state" style={{ alignItems: 'flex-start', gap: t.sp3, padding: t.sp8 }}>
      <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs3, fontWeight: '700' }}>
        {heading}
      </Text>
      {body ? <Text style={{ color: t.fg2, fontSize: t.fs2 }}>{body}</Text> : null}
      {filtered && onClearFilters ? <Button onPress={onClearFilters}>{l.clearFilters}</Button> : action}
    </View>
  );
}

// ---- ErrorState ----

export type ErrorStateProps = { error: ApiError; onRetry?: () => void; retryLabel?: string; labels?: Partial<ErrorLabels> };

/** ErrorState renders the API error as returned: the message verbatim, class, code and request id, and a retry action. */
export function ErrorState({ error, onRetry, retryLabel = 'Try again', labels }: ErrorStateProps) {
  const t = useTheme();
  const d = describeError(error, labels);
  const l = { ...defaultErrorLabels, ...labels };
  const canRetry = onRetry !== undefined && error.retry?.retryable !== false;
  return (
    <View role="alert" accessibilityLiveRegion="assertive" testID="error-state" style={{ gap: t.sp3, padding: t.sp8 }}>
      <Text accessibilityRole="header" style={{ color: t.danger, fontSize: t.fs3, fontWeight: '700' }}>
        {l.title}
      </Text>
      <Text style={{ color: t.fg, fontSize: t.fs2 }}>{d.message}</Text>
      {d.lines.map((line) => (
        <Text key={line.label} style={{ color: t.fg3, fontSize: t.fs1 }}>
          {`${line.label}: ${line.value}`}
        </Text>
      ))}
      {d.retryNote ? <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{d.retryNote}</Text> : null}
      {canRetry ? <Button onPress={onRetry}>{retryLabel}</Button> : null}
    </View>
  );
}

// ---- PartialBanner ----

export type PartialLabels = { title: string };
export const defaultPartialLabels: PartialLabels = { title: 'Partial results' };

export type PartialBannerProps = { coverage: Coverage; labels?: Partial<PartialLabels & CoverageLabels> };

/** PartialBanner says which part of the answer is missing and why. Full coverage renders nothing. */
export function PartialBanner({ coverage, labels }: PartialBannerProps) {
  const d = describeCoverage(coverage, labels);
  if (!d.partial) return null;
  return (
    <Notice title={labels?.title ?? defaultPartialLabels.title} tone="warn">
      {[d.text, d.missing, d.reason].filter(Boolean).join('. ')}
    </Notice>
  );
}

// ---- CountText ----

export type CountTextProps = { count: Count; labels?: Partial<CountLabels>; unit?: string };

/** CountText shows an observed number, zero included, or the unknown word with a question mark; never a zero for an unavailable count. */
export function CountText({ count, labels, unit }: CountTextProps) {
  const t = useTheme();
  const d = describeCount(count, labels);
  if (d.known) return <Text style={{ color: t.fg, fontSize: t.fs2 }}>{unit ? `${d.text} ${unit}` : d.text}</Text>;
  return (
    <Text accessibilityLabel={d.text} style={{ color: t.unknownFg, fontSize: t.fs2, fontStyle: 'italic' }}>
      {`? ${d.text}`}
    </Text>
  );
}

// ---- RedactedValue ----

export type RedactedValueProps = { value: Redaction; labels?: Partial<RedactionLabels> };

/** RedactedValue stands where a withheld field would be: the bars are decorative, the word and the owner's reason are spoken. */
export function RedactedValue({ value, labels }: RedactedValueProps) {
  const t = useTheme();
  const text = describeRedaction(value, labels);
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp3 }} testID="redacted">
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg3 }}>
        ████
      </Text>
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg3, fontSize: t.fs1 }}>
        {text}
      </Text>
    </View>
  );
}

// ---- DownloadAction ----

export type DownloadLabels = { preparing: string; failed: string };
export const defaultDownloadLabels: DownloadLabels = { preparing: 'Preparing', failed: 'The export failed' };

export type DownloadActionProps = {
  children: string;
  info?: ExportInfo;
  /** A link the platform opens (the browser or the share target); give a URL the product serves. */
  href?: string;
  /** Produces the file on demand, for example through the platform share sheet. */
  onDownload?: () => void;
  state?: 'idle' | 'preparing' | 'failed';
  labels?: Partial<DownloadLabels>;
};

/** DownloadAction starts an export (carrier for CB-11) and says what the file is: its format, size and rows. */
export function DownloadAction({ children, info, href, onDownload, state = 'idle', labels }: DownloadActionProps) {
  const t = useTheme();
  const l = { ...defaultDownloadLabels, ...labels };
  const detail = info ? describeExport(info) : '';
  return (
    <View style={{ gap: t.sp3, alignItems: 'flex-start' }}>
      <Button
        disabled={state === 'preparing'}
        accessibilityState={{ busy: state === 'preparing' }}
        onPress={() => {
          if (href) void Linking.openURL(href);
          else onDownload?.();
        }}
      >
        {children}
      </Button>
      {detail ? <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{detail}</Text> : null}
      {state === 'preparing' ? (
        <Text role="status" style={{ color: t.fg3, fontSize: t.fs1 }}>
          {l.preparing}
        </Text>
      ) : null}
      {state === 'failed' ? (
        <Text role="alert" style={{ color: t.danger, fontSize: t.fs1 }}>
          {l.failed}
        </Text>
      ) : null}
    </View>
  );
}
