import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// Sheet is a bottom sheet in a Modal: a dimmed backdrop that closes it when pressed, a surface with a title that is a
// header for assistive technology, scrollable content and a close button. The Android Back button and the iOS
// accessibility escape gesture (a two-finger Z) both call onClose; accessibilityViewIsModal keeps VoiceOver inside the
// sheet. The caller moves screen reader focus back to its trigger after the sheet closes.
export type SheetProps = {
  visible: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
};

export function Sheet({ visible, title, closeLabel, onClose, children }: SheetProps) {
  const t = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim }}>
        <Pressable accessible={false} importantForAccessibility="no" style={{ flex: 1 }} onPress={onClose} testID="sheet-backdrop" />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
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
