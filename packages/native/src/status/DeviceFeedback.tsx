import { type DeviceFeedbackProps, defaultDeviceFeedbackLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { deviceTone, type HapticKind, isDeviceFailure } from '@moabualruz/rice-ui-core/status';
import { Vibration, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Notice } from '../overlays/Notice.tsx';

// DeviceFeedback says why a device capability did not deliver, through Notice, and offers the ways on that the product
// passes, as on the web. Only failure states render.

export type { DeviceFeedbackLabels, DeviceFeedbackProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultDeviceFeedbackLabels };

export function DeviceFeedback({ status, detail, busy = false, onRetry, onSettings, onManual, labels }: DeviceFeedbackProps) {
  const l = useLabels('deviceFeedback', labels);
  const direction = useI18n().direction ?? 'inherit';
  if (!isDeviceFailure(status)) return null;
  const message = detail ?? formatMessage(l[status], { capability: l.capability });
  const actions =
    onRetry || onSettings || onManual ? (
      <>
        {onRetry ? (
          <Button variant="primary" disabled={busy} accessibilityState={{ busy }} onPress={onRetry}>
            {l.retry}
          </Button>
        ) : null}
        {onSettings ? (
          <Button disabled={busy} onPress={onSettings}>
            {l.settings}
          </Button>
        ) : null}
        {onManual ? (
          <Button variant="ghost" disabled={busy} onPress={onManual}>
            {l.manual}
          </Button>
        ) : null}
      </>
    ) : undefined;
  return (
    <View testID="device-feedback" style={{ direction }}>
      <Notice tone={deviceTone(status)} title={message} actions={actions} />
    </View>
  );
}

// The vibration patterns of each haptic kind, in milliseconds (wait, vibrate, ...). Android plays the pattern; iOS
// vibrates once for any pattern, so the toast words stay the meaning.
const PATTERNS: Record<HapticKind, number[]> = {
  selection: [0, 10],
  success: [0, 20, 60, 20],
  warning: [0, 40, 80, 40],
  error: [0, 60, 60, 60, 60, 60],
};

/**
 * vibrationHaptics is a FeedbackAdapter haptic on React Native's Vibration module (no extra native dependency):
 * `<FeedbackProvider adapter={{ haptic: vibrationHaptics, toast: queue.show }}>`. A product with expo-haptics passes
 * its own function instead. Android needs the VIBRATE permission in the app manifest.
 */
export function vibrationHaptics(kind: HapticKind): void {
  Vibration.vibrate(PATTERNS[kind]);
}
