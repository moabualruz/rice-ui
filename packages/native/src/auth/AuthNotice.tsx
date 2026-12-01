import type { AuthNoticeProps, AuthTone } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import type { StatusTone } from '@moabualruz/rice-ui-core/status';
import { Text, View } from 'react-native';

import { toneColors } from '../status/tone.ts';
import { useTheme } from '../theme.tsx';
import { AuthActionRow } from './actions.tsx';

// AuthNotice is the native renderer of the shared AuthNotice contract (docs/auth.md): paragraphs of plain text (a line
// break inside one is kept), an optional list, extra content and the actions. A tone draws a start edge and its glyph,
// so the meaning never rests on color alone. Every string is Text; nothing renders as markup. Native has no form:
// `formAction`, `hiddenFields` and an action's `name` and `value` are accepted and ignored.

export type { AuthNoticeProps } from '@moabualruz/rice-ui-core/contracts';

const TONE: Record<AuthTone, StatusTone> = { success: 'success', info: 'info', warning: 'warn', error: 'danger' };

export function AuthNotice(props: AuthNoticeProps) {
  const t = useTheme();
  const direction = useI18n().direction ?? 'inherit';
  const tone = props.tone ? toneColors(t, TONE[props.tone]) : undefined;
  return (
    <View testID={props.testID ?? 'auth-notice'} style={[{ direction, gap: t.sp4 }, tone ? { borderStartWidth: 4, borderColor: tone.edge, paddingStart: t.sp4 } : null]}>
      {props.paragraphs.map((paragraph, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs are fixed text that may repeat
        <View key={`${index}-${paragraph}`} style={{ flexDirection: 'row', gap: t.sp3 }}>
          {tone && index === 0 ? (
            <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: tone.fg, fontSize: t.fs2, fontWeight: '700' }}>
              {tone.glyph}
            </Text>
          ) : null}
          <Text style={{ color: t.fg, fontSize: t.fs2, lineHeight: t.fs2 * t.lhBody, flexShrink: 1 }}>{paragraph}</Text>
        </View>
      ))}
      {props.items?.length ? (
        <View role="list" testID="auth-notice-items" style={{ gap: t.sp2 }}>
          {props.items.map((item, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: list items are fixed text that may repeat
            <View key={`${index}-${item}`} role="listitem" style={{ flexDirection: 'row', gap: t.sp3 }}>
              <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg2, fontSize: t.fs2 }}>
                {'•'}
              </Text>
              <Text style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>{item}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {props.children}
      <AuthActionRow actions={props.actions} testID="auth-notice-actions" />
    </View>
  );
}
