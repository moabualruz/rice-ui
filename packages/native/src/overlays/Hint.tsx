import { TOAST_MIN_TIMEOUT } from '@moabualruz/rice-ui-core/toast';
import { cloneElement, type ReactElement, useEffect, useState } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// Hint is the touch counterpart of the web Tooltip, which is unavailable on touch (no hover, no focus hint). A screen
// reader gets the text as the accessibility hint of the control, read after its name. A sighted person gets it with a
// long press: a small bubble under the control for five seconds. The hint never carries information found nowhere else.
export type HintProps = {
  /** The hint text. */
  label: string;
  /** One pressable control (a Button or a Pressable); it keeps its own press and gets the long press. */
  children: ReactElement<{ onLongPress?: () => void; accessibilityHint?: string }>;
};

export function Hint({ label, children }: HintProps) {
  const t = useTheme();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(false), TOAST_MIN_TIMEOUT);
    return () => clearTimeout(timer);
  }, [shown]);
  const control = cloneElement(children, {
    accessibilityHint: children.props.accessibilityHint ?? label,
    onLongPress: () => {
      children.props.onLongPress?.();
      setShown(true);
      AccessibilityInfo.announceForAccessibility(label);
    },
  });
  return (
    <View style={{ alignSelf: 'flex-start' }}>
      {control}
      {shown ? (
        <View
          testID="hint-bubble"
          style={{ marginTop: t.sp2, maxWidth: 280, padding: t.sp4, borderRadius: t.rSm, backgroundColor: t.surface2, borderWidth: 1, borderColor: t.borderStrong }}
        >
          <Text style={{ color: t.fg, fontSize: t.fs1 }}>{label}</Text>
        </View>
      ) : null}
    </View>
  );
}
