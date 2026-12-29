import type { ReactNode, RefObject } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useOverlayDismissal } from './overlays/dismissal.ts';
import { useRestoreFocusOnClose } from './overlays/focus.ts';
import { useReduceMotion, useTheme } from './theme.tsx';

export type DialogProps = {
  visible: boolean;
  title: string;
  children: ReactNode;
  /** Action buttons; rendered right-aligned under the content. */
  actions?: ReactNode;
  /** Called by the Android back button, the iOS escape gesture and a backdrop press. */
  onRequestClose: () => void;
  role?: 'dialog' | 'alertdialog';
  testID?: string;
  /** The control that opened the dialog; screen reader focus returns to it after the dialog closes. */
  returnFocusRef?: RefObject<View | null>;
};

// Dialog is a Modal with the accessibility props the platforms need: the content container is marked
// modal (accessibilityViewIsModal hides the content behind it from VoiceOver), has role dialog or
// alertdialog and is named by its heading. The backdrop is not an accessibility element; dismissal for
// assistive technology goes through onRequestClose (iOS magic tap/escape, Android back).
export function Dialog({ visible, title, children, actions, onRequestClose, role = 'dialog', testID, returnFocusRef }: DialogProps) {
  const t = useTheme();
  const reduce = useReduceMotion();
  useRestoreFocusOnClose(visible, returnFocusRef);
  const dismiss = useOverlayDismissal(visible, onRequestClose);
  return (
    <Modal
      testID={testID}
      visible={visible}
      transparent
      animationType={reduce ? 'none' : 'fade'}
      onRequestClose={dismiss}
      accessibilityViewIsModal
      supportedOrientations={['portrait', 'landscape']}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.frame}>
        <View style={[styles.overlay, { backgroundColor: t.scrim }]}>
          <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={role === 'dialog' ? dismiss : undefined} />
          <View
            role={role}
            accessibilityViewIsModal
            onAccessibilityEscape={dismiss}
            aria-modal
            accessibilityLabel={title}
            style={[styles.card, { backgroundColor: t.surface, borderColor: t.border, borderRadius: t.rLg }]}
          >
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={{ padding: t.sp8, gap: t.sp6 }}>
              <Text role="heading" accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs4, fontWeight: '700' }}>
                {title}
              </Text>
              <View>{typeof children === 'string' ? <Text style={{ color: t.fg2, fontSize: t.fs2, lineHeight: t.fs2 * t.lhBody }}>{children}</Text> : children}</View>
              {actions ? <View style={[styles.actions, { gap: t.sp4 }]}>{actions}</View> : null}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 480, maxHeight: '100%', borderWidth: 1 },
  // flexWrap: at the largest accessibility text size the two actions no longer fit side by side and overflowed the
  // card on the left (Cancel clipped, ticket rice-ui-v1/01); wrapped, the second action drops to its own line.
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
});
