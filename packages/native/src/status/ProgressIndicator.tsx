import { checkProgress, type ProgressIndicatorProps, progressIndicatorSizes } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useReduceMotion, useTheme } from '../theme.tsx';

// ProgressIndicator is truthful task progress, as on the web: a value is the known completed fraction, unknown-length
// work is indeterminate (busy, no value). The platform spinner draws indeterminate work; under reduced motion, and for
// a known value, a still ring does. A busy progressbar has no live text, so indeterminate work announces its name once.
// The element is explicitly accessible: TalkBack drops the name of a view that is not focusable.

export type { ProgressIndicatorProps, ProgressIndicatorSize } from '@moabualruz/rice-ui-core/contracts';

const LARGE_SPINNER = 36;
const R = 25;
const C = 2 * Math.PI * R;

export function ProgressIndicator({ label, value, valueText, size = 'md' }: ProgressIndicatorProps) {
  checkProgress({ label, value, size });
  const t = useTheme();
  const reduce = useReduceMotion();
  const direction = useI18n().direction ?? 'inherit';
  const indeterminate = value === undefined;
  const px = typeof size === 'number' ? size : progressIndicatorSizes[size];
  useEffect(() => {
    if (indeterminate) AccessibilityInfo.announceForAccessibility(label);
  }, [label, indeterminate]);
  return (
    <View
      accessible
      importantForAccessibility="yes"
      collapsable={false}
      testID="progress-indicator"
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: indeterminate || value < 1 }}
      accessibilityValue={indeterminate ? undefined : { min: 0, max: 100, now: value < 1 ? Math.min(99, Math.round(value * 100)) : 100, text: valueText }}
      style={{ direction, flexDirection: 'row', alignItems: 'center', gap: t.sp4 }}
    >
      {indeterminate && !reduce && typeof size === 'number' ? (
        // iOS has two spinner sizes only, so a numeric size scales the large one.
        <View
          testID="progress-indicator-spinner"
          accessible={false}
          style={{ width: px, height: px, alignItems: 'center', justifyContent: 'center', transform: [{ scale: px / LARGE_SPINNER }] }}
        >
          <ActivityIndicator size="large" color={t.accent} animating accessible={false} />
        </View>
      ) : indeterminate && !reduce ? (
        <ActivityIndicator size={px >= 48 ? 'large' : 'small'} color={t.accent} animating accessible={false} />
      ) : (
        <Svg width={px} height={px} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Circle cx={32} cy={32} r={R} fill="none" stroke={t.border} strokeWidth={7} />
          <Circle
            cx={32}
            cy={32}
            r={R}
            fill="none"
            stroke={t.accent}
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={[C * (value ?? 0.25), C]}
            rotation={-90}
            origin="32, 32"
          />
        </Svg>
      )}
      {valueText ? <Text style={{ color: t.fg2, fontSize: t.fs1, flexShrink: 1 }}>{valueText}</Text> : null}
    </View>
  );
}
