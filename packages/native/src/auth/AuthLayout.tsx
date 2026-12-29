import { type AuthLayoutProps, type AuthTone, defaultAuthLayoutLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import type { StatusTone } from '@moabualruz/rice-ui-core/status';
import { ScrollView, Text, View } from 'react-native';

import { useAnnounceStatus } from '../forms/announce.ts';
import { toneColors } from '../status/tone.ts';
import { useTheme } from '../theme.tsx';
import { AuthActionControl } from './actions.tsx';

// AuthLayout is the native renderer of the shared AuthLayout contract (docs/auth.md): the frame of the in-app sign-in
// entry, profile and notice screens. The realm name sits above the heading (header role), the page message is a live
// region (assertive for an error, polite otherwise) with a tone glyph, the attempted username has its restart action,
// and the header and footer slots hold the LocaleSwitcher and the register prompt. The frame is a scroll view that keeps
// taps while the keyboard is up and lets iOS inset it from the safe area (`contentInsetAdjustmentBehavior`), as the other
// kit screens leave the device edges to the platform or the app. External text (realm name, message) is plain Text.

export type { AuthLayoutLabels, AuthLayoutProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultAuthLayoutLabels };

const TONE: Record<AuthTone, StatusTone> = { success: 'success', info: 'info', warning: 'warn', error: 'danger' };

export function AuthLayout(props: AuthLayoutProps) {
  const t = useTheme();
  const l = useLabels('authLayout', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const { message, attemptedUsername } = props;
  useAnnounceStatus(message?.text ?? '', message?.tone ?? 'info');
  const tone = message?.text ? toneColors(t, TONE[message.tone]) : undefined;
  return (
    <ScrollView
      testID={props.testID ?? 'auth-layout'}
      style={{ direction, flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ flexGrow: 1, gap: t.sp5, padding: t.sp6 }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      {props.header ? <View testID="auth-layout-header">{props.header}</View> : null}
      {props.realmName ? (
        <Text testID="auth-layout-realm" style={{ color: t.fg2, fontSize: t.fs2, fontWeight: '600' }}>
          {props.realmName}
        </Text>
      ) : null}
      <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs5, lineHeight: t.fs5 * t.lhTight, fontWeight: '700' }}>
        {props.title}
      </Text>
      {attemptedUsername ? (
        <View testID="auth-layout-username" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4 }}>
          <Text style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>{formatMessage(l.signingInAs, { username: attemptedUsername.username })}</Text>
          <AuthActionControl action={{ variant: 'link', ...attemptedUsername.restart }} />
        </View>
      ) : null}
      {/* The live region stays mounted (empty without a message): TalkBack announces a change of an existing region. */}
      <View
        testID="auth-layout-message"
        style={[{ flexDirection: 'row', gap: t.sp3 }, tone ? { padding: t.sp4, borderRadius: t.rMd, borderStartWidth: 4, borderColor: tone.edge, backgroundColor: tone.bg } : null]}
      >
        {tone ? (
          <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: tone.fg, fontSize: t.fs2, fontWeight: '700' }}>
            {tone.glyph}
          </Text>
        ) : null}
        <Text
          role={message?.tone === 'error' ? 'alert' : 'status'}
          accessibilityLiveRegion={message?.tone === 'error' ? 'assertive' : 'polite'}
          testID="auth-layout-message-text"
          style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}
        >
          {message?.text ?? ''}
        </Text>
      </View>
      {props.children}
      {props.footer ? <View testID="auth-layout-footer">{props.footer}</View> : null}
    </ScrollView>
  );
}
