import { InputAccessoryView, Keyboard, Platform, Pressable, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// iPhone number pads and multi-line keyboards have no return key. This keyboard bar offers "Done", which dismisses the
// keyboard and so blurs and commits the field. iOS shows it only while its own input is first responder, so it never puts
// an invisible control in front of a screen reader. iPad keyboards keep a hide key, and Android keyboards have their own
// action, so both get nothing.

const KEYPADS = new Set(['number-pad', 'decimal-pad', 'numeric', 'phone-pad']);

/** doneAccessoryId returns the accessory id an input uses, or undefined where no bar is needed. */
export function doneAccessoryId(nativeID: string, keyboardType: string | undefined, multiline: boolean | undefined, editable: boolean): string | undefined {
  if (Platform.OS !== 'ios' || Platform.isPad || !editable) return undefined;
  return multiline || KEYPADS.has(keyboardType ?? '') ? nativeID : undefined;
}

export function DoneAccessory({ nativeID, label }: { nativeID: string | undefined; label: string }) {
  const t = useTheme();
  if (nativeID === undefined) return null;
  return (
    <InputAccessoryView nativeID={nativeID}>
      <View style={{ alignItems: 'flex-end', paddingHorizontal: t.sp4, paddingVertical: t.sp2, backgroundColor: t.surface2 }}>
        <Pressable
          role="button"
          accessibilityLabel={label}
          onPress={() => Keyboard.dismiss()}
          style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: t.sp4 }}
          testID="done-accessory"
        >
          <Text style={{ color: t.accentText, fontSize: t.fs2, fontWeight: '600' }}>{label}</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}
