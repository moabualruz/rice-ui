import type { ReactNode, RefObject } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { useReduceMotion, useTheme } from '../theme.tsx';
import { useOverlayDismissal } from './dismissal.ts';
import { useRestoreFocusOnClose } from './focus.ts';

// Drawer is a bottom sheet in a Modal: a dimmed backdrop that closes it when pressed, a surface with a title that is a
// header for assistive technology, scrollable content and a close button. The Android Back button and the iOS
// accessibility escape gesture (a two-finger Z) both call onClose; accessibilityViewIsModal keeps VoiceOver inside the
// sheet. When returnFocusRef is given, screen reader focus goes back to that control after the sheet closes.
//
// Owned on purpose (ticket rice-ui-v1/16): @gorhom/bottom-sheet 5.2.14 (MIT) needs react-native-reanimated and
// react-native-gesture-handler as native modules and a gesture root, and its drag gestures are not reachable by a
// screen reader. A Modal needs neither and gives Back and the escape gesture for free.
//
// Back is keyboard first (overlays/dismissal.ts): with the keyboard open, Back and the escape gesture close only the
// keyboard; while open the sheet owns in-app Back (requestBack). The Close button and the backdrop close it directly.
export type DrawerProps = {
  visible: boolean;
  title: string;
  /** The name of the close button; English by default. */
  closeLabel?: string;
  onClose: () => void;
  children: ReactNode;
  /** The control that opened the sheet; screen reader focus returns to it. */
  returnFocusRef?: RefObject<View | null>;
};

export function Drawer(props: DrawerProps) {
  return <DrawerFrame {...props} backKind="overlay" />;
}

/** The Drawer with the Back owner kind it registers as; Menu uses it as `menu`. Kit internal. */
export function DrawerFrame({ visible, title, closeLabel = 'Close', onClose, children, returnFocusRef, backKind }: DrawerProps & { backKind: 'overlay' | 'menu' }) {
  const t = useTheme();
  const reduce = useReduceMotion();
  useRestoreFocusOnClose(visible, returnFocusRef);
  const dismiss = useOverlayDismissal(visible, onClose, backKind);
  return (
    <Modal visible={visible} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={dismiss} supportedOrientations={['portrait', 'landscape']}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim }}>
        <Pressable accessible={false} importantForAccessibility="no" style={{ flex: 1 }} onPress={onClose} testID="sheet-backdrop" />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={dismiss}
          style={{ maxHeight: '75%', backgroundColor: t.surface, borderTopStartRadius: t.rLg, borderTopEndRadius: t.rLg, padding: t.sp6, gap: t.sp4 }}
          testID="sheet"
        >
          <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs3, fontWeight: '700' }}>
            {title}
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
          <Pressable
            role="button"
            accessibilityLabel={closeLabel}
            onPress={onClose}
            style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: t.rMd, borderWidth: 1, borderColor: t.borderStrong }}
          >
            <Text style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>{closeLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
