import { type KeyboardHintProps, keyboardHintView } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { Text, View } from 'react-native';

import { useTheme } from './theme.tsx';
import { monoFamily } from './viewers/range.ts';

// KeyboardHint takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { KeyboardEvidence, KeyboardHintProps } from '@moabualruz/rice-ui-core/contracts';

function KeyCap({ children }: { children: string }) {
  const t = useTheme();
  return (
    <Text
      style={{
        minWidth: 20,
        paddingHorizontal: t.sp2,
        paddingVertical: t.sp1,
        borderWidth: 1,
        borderColor: t.border,
        borderRadius: t.rXs,
        overflow: 'hidden',
        backgroundColor: t.surface2,
        color: t.fg2,
        fontFamily: monoFamily,
        fontSize: t.fs0,
        textAlign: 'center',
      }}
    >
      {children}
    </Text>
  );
}

// KeyboardHint is the web hint on native: the app says when a hardware keyboard is in use (an iPad or a tablet with one).
// The one accessible element carries the spoken text and the caps are hidden from VoiceOver and TalkBack. It takes no
// touches, and a key combination keeps its left to right order in a right to left screen.
export function KeyboardHint(props: KeyboardHintProps) {
  const t = useTheme();
  const direction = useI18n().direction ?? 'inherit';
  const hint = keyboardHintView(props);
  if (!hint) return null;
  const { testID = 'keyboard-hint' } = props;
  const [first, second] = hint.caps;
  return (
    <View testID={testID} accessible accessibilityRole="text" accessibilityLabel={hint.spoken} style={{ direction, flexDirection: 'row' }}>
      <View
        testID={`${testID}-caps`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ direction: 'ltr', flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, gap: t.sp1 }}
      >
        <KeyCap>{first}</KeyCap>
        {second ? <KeyCap>{second}</KeyCap> : null}
      </View>
    </View>
  );
}
