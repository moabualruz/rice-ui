import { checkProgress, type ProgressIndicatorProps, progressIndicatorSizes } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';
import { ProgressBar } from 'react-aria-components';

// ProgressIndicator is truthful task progress on React Aria's ProgressBar: a value is the known completed fraction and
// unknown-length work is indeterminate (busy, no value), never an invented fraction. It is not Meter (a level against
// thresholds). Screen readers announce live-region changes, not text present when a region is inserted, so
// indeterminate work has a status region that mounts empty and receives the label after mount. Under reduced motion the
// ring stands still.

export type { ProgressIndicatorProps, ProgressIndicatorSize } from '@moabualruz/rice-ui-core/contracts';

const spin = stylex.keyframes({ from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } });

const s = stylex.create({
  root: { display: 'inline-flex', alignItems: 'center', gap: t.sp4, color: t.accent, minWidth: 0 },
  ring: { flexShrink: 0 },
  spinning: {
    animationName: { default: spin, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationDuration: '1s',
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  },
  track: { stroke: t.border },
  text: { color: t.fg2, fontSize: t.fs1, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' },
  hidden: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    margin: '-1px',
    padding: 0,
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
    borderWidth: 0,
  },
});

export function ProgressIndicator({ label, value, valueText, size = 'md' }: ProgressIndicatorProps) {
  checkProgress({ label, value, size });
  const indeterminate = value === undefined;
  const [announced, setAnnounced] = useState('');
  useEffect(() => setAnnounced(indeterminate ? label : ''), [label, indeterminate]);
  const px = typeof size === 'number' ? size : progressIndicatorSizes[size];
  const bar = (
    <ProgressBar aria-label={label} isIndeterminate={indeterminate} value={indeterminate ? undefined : value * 100} valueLabel={valueText} {...stylex.props(s.root)}>
      <svg width={px} height={px} viewBox="0 0 64 64" aria-hidden="true" focusable="false" {...stylex.props(s.ring, indeterminate && s.spinning)}>
        <circle cx="32" cy="32" r="25" fill="none" strokeWidth="7" {...stylex.props(s.track)} />
        <circle
          cx="32"
          cy="32"
          r="25"
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${indeterminate ? 0.25 : value} 1`}
          transform="rotate(-90 32 32)"
        />
      </svg>
      {valueText ? (
        <span aria-hidden="true" {...stylex.props(s.text)}>
          {valueText}
        </span>
      ) : null}
    </ProgressBar>
  );
  if (!indeterminate) return bar;
  return (
    <span>
      <span role="status" {...stylex.props(s.hidden)}>
        {announced}
      </span>
      {bar}
    </span>
  );
}
