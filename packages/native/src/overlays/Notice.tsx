import type { ToastTone } from '@moabualruz/rice-ui-core/toast';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { toneColors } from '../status/tone.ts';
import { useTheme } from '../theme.tsx';

// Notice is the inline counterpart of a toast: a message that stays in the page next to what it is about. Danger is
// an alert (assertive live region on Android) and the other tones a polite status; live={false} renders plain content.
// The tone is a glyph and the product's title, never a color alone; the glyph is hidden from assistive technology.
export type NoticeProps = {
  title: string;
  tone?: ToastTone;
  children?: ReactNode;
  /** Buttons after the message. */
  actions?: ReactNode;
  /** False renders plain content with no live region. Defaults to true. */
  live?: boolean;
};

export function Notice({ title, tone = 'info', children, actions, live = true }: NoticeProps) {
  const t = useTheme();
  const c = toneColors(t, tone);
  return (
    <View
      role={live ? (tone === 'danger' ? 'alert' : 'status') : undefined}
      accessibilityLiveRegion={live ? (tone === 'danger' ? 'assertive' : 'polite') : 'none'}
      testID={`notice-${tone}`}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: t.sp5,
        padding: t.sp5,
        borderRadius: t.rMd,
        borderWidth: 1,
        borderStartWidth: 4,
        borderColor: t.border,
        borderStartColor: c.edge,
        backgroundColor: t.surface,
      }}
    >
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: c.fg, fontSize: t.fs2 }}>
        {c.glyph}
      </Text>
      <View style={{ flex: 1, gap: t.sp2 }}>
        <Text style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>{title}</Text>
        {typeof children === 'string' ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{children}</Text> : children}
        {actions ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp3, marginTop: t.sp2 }}>{actions}</View> : null}
      </View>
    </View>
  );
}
