import type { InlineStatusProps } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { type ControlStatusTone, presentControlStatus } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import * as stylex from '@stylexjs/stylex';

// InlineStatus says what happened to the last command of a control or form: text plus a tone glyph, never color
// alone. Errors and conflicts are an assertive alert, progress a polite status, and standing states (unsaved, read
// only, stale) are not announced. Idle renders nothing. It is not the shell footer StatusLine nor the Status pill.

export type { InlineStatusProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  line: { display: 'flex', alignItems: 'flex-start', gap: t.sp3, minWidth: 0, fontSize: t.fs1, lineHeight: t.lhSnug },
  glyph: { flexShrink: 0 },
  body: { display: 'grid', gap: t.sp1, minWidth: 0 },
  label: { color: t.fg, fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  detail: { color: t.fg2, overflowWrap: 'anywhere' },
  neutral: { color: t.fg3 },
  info: { color: t.info },
  warn: { color: t.warn },
  danger: { color: t.danger },
  success: { color: t.success },
  stale: { color: t.staleFg },
  unknown: { color: t.unknownFg },
});

const toneStyle = (tone: ControlStatusTone) => s[tone];

export function InlineStatus({ status, labels }: InlineStatusProps) {
  const words = useLabels('controlStatus', labels);
  const p = presentControlStatus(status, words);
  if (!p.label) return null;
  return (
    <div role={p.announce === 'assertive' ? 'alert' : 'status'} aria-live={p.announce ?? 'off'} data-tone={p.tone} {...stylex.props(s.line)}>
      <span aria-hidden="true" data-glyph={toneGlyph[p.tone].shape} {...stylex.props(s.glyph, toneStyle(p.tone))}>
        {toneGlyph[p.tone].glyph}
      </span>
      <span {...stylex.props(s.body)}>
        <span {...stylex.props(s.label)}>{p.label}</span>
        {p.detail ? <span {...stylex.props(s.detail)}>{p.detail}</span> : null}
      </span>
    </div>
  );
}
