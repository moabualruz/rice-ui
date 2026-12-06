import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { ProgressBar as AriaProgressBar, Label } from 'react-aria-components';

// ProgressBar is a React Aria progressbar on the tokens, in two shapes behind one name: a bar (determinate with a value
// text, or indeterminate as a moving segment) and a ring (the spinner). It is always named by its label, shown or kept
// for assistive technology only. Determinate progress exposes aria-valuenow and the value text; indeterminate progress
// leaves them out. The motion reads the duration tokens and stops under reduced motion (themes.css zeroes durations).

const slide = stylex.keyframes({ '0%': { insetInlineStart: '-40%' }, '100%': { insetInlineStart: '100%' } });
const spin = stylex.keyframes({ from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } });

const s = stylex.create({
  root: { display: 'grid', gap: t.sp2, minWidth: 0, color: t.fg },
  ringRoot: { display: 'inline-flex', alignItems: 'center', gap: t.sp3, color: t.fg2 },
  head: { display: 'flex', justifyContent: 'space-between', gap: t.sp4, fontSize: t.fs1, minWidth: 0 },
  label: { color: t.fg2, fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  value: { color: t.fg3, fontVariantNumeric: 'tabular-nums', flexShrink: 0 },
  track: {
    position: 'relative',
    height: '8px',
    overflow: 'hidden',
    borderRadius: t.rPill,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
  fill: {
    height: '100%',
    borderRadius: t.rPill,
    backgroundColor: t.accent,
    transitionProperty: 'width',
    transitionDuration: t.durBase,
    transitionTimingFunction: t.easeOut,
  },
  moving: {
    position: 'absolute',
    insetBlock: 0,
    width: '40%',
    animationName: slide,
    // Seven base durations per pass; zero under reduced motion because the token is zero there.
    animationDuration: `calc(${t.durBase} * 7)`,
    animationIterationCount: 'infinite',
    animationTimingFunction: t.easeOut,
  },
  ring: {
    display: 'inline-block',
    boxSizing: 'border-box',
    flexShrink: 0,
    borderRadius: '50%',
    borderStyle: 'solid',
    borderColor: t.border,
    borderBlockStartColor: t.accent,
    animationName: spin,
    animationDuration: `calc(${t.durBase} * 4)`,
    animationIterationCount: 'infinite',
    animationTimingFunction: 'linear',
  },
  small: { width: '16px', height: '16px', borderWidth: '2px' },
  medium: { width: '24px', height: '24px', borderWidth: '3px' },
  large: { width: '36px', height: '36px', borderWidth: '4px' },
  sr: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' },
  fillWidth: (pct: string) => ({ width: pct }),
});

export type ProgressBarProps = {
  /** The accessible name, also the visible label when showLabel is true. */
  label: string;
  /** Shows the label (and the value text of a determinate bar). Defaults to true for a bar, false for a ring. */
  showLabel?: boolean;
  /** The current value; leave it out, or set isIndeterminate, for progress of unknown length. */
  value?: number;
  minValue?: number;
  maxValue?: number;
  isIndeterminate?: boolean;
  /** Text that replaces the formatted percentage, for example "3 of 8 files". */
  valueLabel?: string;
  /** Intl number format of the value text; defaults to a percentage. */
  formatOptions?: Intl.NumberFormatOptions;
  /** bar is a horizontal track; ring is the spinner. Defaults to bar. */
  variant?: 'bar' | 'ring';
  /** Size of the ring. Defaults to medium. */
  size?: 'small' | 'medium' | 'large';
};

export function ProgressBar({
  label,
  showLabel,
  value,
  minValue = 0,
  maxValue = 100,
  isIndeterminate,
  valueLabel,
  formatOptions,
  variant = 'bar',
  size = 'medium',
}: ProgressBarProps) {
  const indeterminate = isIndeterminate ?? value === undefined;
  const ring = variant === 'ring';
  const visible = showLabel ?? !ring;
  return (
    <AriaProgressBar
      value={indeterminate ? undefined : value}
      minValue={minValue}
      maxValue={maxValue}
      isIndeterminate={indeterminate}
      valueLabel={valueLabel}
      formatOptions={formatOptions}
      className={stylex.props(ring ? s.ringRoot : s.root).className ?? ''}
    >
      {({ percentage, valueText }) => (
        <>
          {ring ? (
            <>
              <span aria-hidden="true" {...stylex.props(s.ring, s[size])} />
              <Label {...stylex.props(visible ? s.label : s.sr)}>{label}</Label>
            </>
          ) : (
            <>
              <span {...stylex.props(visible ? s.head : s.sr)}>
                <Label {...stylex.props(s.label)}>{label}</Label>
                {!indeterminate && <span {...stylex.props(s.value)}>{valueText}</span>}
              </span>
              <span aria-hidden="true" {...stylex.props(s.track)}>
                {indeterminate ? <span {...stylex.props(s.fill, s.moving)} /> : <span {...stylex.props(s.fill, s.fillWidth(`${percentage ?? 0}%`))} />}
              </span>
            </>
          )}
        </>
      )}
    </AriaProgressBar>
  );
}
