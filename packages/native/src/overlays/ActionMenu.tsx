import { Platform, Pressable, type PressableProps, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { Sheet, type SheetProps } from './Sheet.tsx';

// ActionMenu is the native counterpart of the web Menu: the commands of a product in a sheet, one full-width 44 point
// row each. Owned on purpose: @react-native-menu/menu 2.0.0 (MIT, last release 2025-09) draws the platform popup menu
// from a native module, which gives the app no control over the accessibility name, order or token styling and has to
// be linked into every build; a sheet of buttons is the same on iOS and Android and is covered by the screen reader runs.
// A row is a button for VoiceOver and a menu item for TalkBack; a disabled row says so; a danger row is drawn in the
// danger color and the product's own wording carries the warning, as on the web.

export type ActionMenuItem = {
  id: string;
  label: string;
  isDisabled?: boolean;
  tone?: 'danger';
};
export type ActionMenuSection = { id: string; title?: string; items: ActionMenuItem[] };

export type ActionMenuProps = Pick<SheetProps, 'visible' | 'closeLabel' | 'returnFocusRef'> & {
  /** Names the menu (the sheet heading). */
  title: string;
  sections: ActionMenuSection[];
  /** Runs the command; the menu closes first. */
  onAction: (id: string) => void;
  onRequestClose: () => void;
};

const itemRole: PressableProps['role'] = Platform.OS === 'android' ? 'menuitem' : 'button';

export function ActionMenu({ visible, title, sections, onAction, onRequestClose, closeLabel, returnFocusRef }: ActionMenuProps) {
  const t = useTheme();
  return (
    <Sheet visible={visible} title={title} closeLabel={closeLabel} onClose={onRequestClose} returnFocusRef={returnFocusRef}>
      <View testID="action-menu">
        {sections.map((section, index) => (
          <View key={section.id} style={index > 0 ? { borderTopWidth: 1, borderTopColor: t.border, marginTop: t.sp3, paddingTop: t.sp3 } : undefined}>
            {section.title ? (
              <Text accessibilityRole="header" style={{ color: t.fg3, fontSize: t.fs1, fontWeight: '600', paddingVertical: t.sp2 }}>
                {section.title}
              </Text>
            ) : null}
            {section.items.map((item) => (
              <Pressable
                key={item.id}
                role={itemRole}
                accessibilityLabel={item.label}
                accessibilityState={{ disabled: !!item.isDisabled }}
                disabled={item.isDisabled}
                onPress={() => {
                  onRequestClose();
                  onAction(item.id);
                }}
                style={({ pressed }) => ({
                  minHeight: 48,
                  justifyContent: 'center',
                  paddingHorizontal: t.sp4,
                  borderRadius: t.rSm,
                  backgroundColor: pressed ? t.surface2 : 'transparent',
                  opacity: item.isDisabled ? 0.55 : 1,
                })}
              >
                <Text style={{ color: item.tone === 'danger' ? t.danger : t.fg, fontSize: t.fs2 }}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </Sheet>
  );
}
