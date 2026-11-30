import type { InlineStatusProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { presentControlStatus } from '@moabualruz/rice-ui-core/status';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { toneColors } from './tone.ts';

// InlineStatus says what happened to the last command of a control or form, as on the web: text plus a tone glyph,
// never color alone. On Android the line is a live region with the politeness of presentControlStatus; iOS has no live
// regions, so a changed announced text goes through announceForAccessibility. Idle renders nothing.

export type { InlineStatusProps } from '@moabualruz/rice-ui-core/contracts';

export function InlineStatus({ status, labels }: InlineStatusProps) {
  const t = useTheme();
  const words = useLabels('controlStatus', labels);
  const direction = useI18n().direction ?? 'inherit';
  const p = presentControlStatus(status, words);
  const c = toneColors(t, p.tone);
  const spoken = p.announce ? [p.label, p.detail].filter(Boolean).join('. ') : '';
  const last = useRef('');
  useEffect(() => {
    if (spoken && spoken !== last.current && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(spoken);
    last.current = spoken;
  }, [spoken]);
  if (!p.label) return null;
  return (
    <View
      role={p.announce === 'assertive' ? 'alert' : 'status'}
      accessibilityLiveRegion={p.announce ?? 'none'}
      testID={`inline-status-${p.tone}`}
      style={{ direction, flexDirection: 'row', alignItems: 'flex-start', gap: t.sp3 }}
    >
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: c.fg, fontSize: t.fs1 }}>
        {c.glyph}
      </Text>
      <View style={{ flex: 1, gap: t.sp1 }}>
        <Text style={{ color: t.fg, fontSize: t.fs1, fontWeight: '600' }}>{p.label}</Text>
        {p.detail ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{p.detail}</Text> : null}
      </View>
    </View>
  );
}
