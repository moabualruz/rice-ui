import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// The visible label, description and error of a field. The label and the description of a single control are hidden from
// assistive technology on purpose: the control carries them as its accessibility label and hint, so a screen reader says
// each once, in the order name, state, hint. An Android referenced label remains available to the native labelledBy
// relation without becoming a focusable control. The label of a group (checkboxes, radios) is not hidden: it is the heading a
// screen reader reads before the options, because a plain group container is not an accessibility element. The error is a polite live region (TalkBack) and is announced on iOS by
// useAnnounceError.

export function FieldLabel({
  children,
  required,
  requiredLabel,
  hidden = true,
  nativeID,
}: {
  children: string;
  required?: boolean;
  requiredLabel: string;
  hidden?: boolean;
  nativeID?: string;
}) {
  const t = useTheme();
  const hiddenFromAccessibility = hidden && nativeID === undefined;
  return (
    <Text
      nativeID={nativeID}
      accessible={nativeID === undefined ? undefined : false}
      accessibilityElementsHidden={hiddenFromAccessibility}
      importantForAccessibility={hiddenFromAccessibility ? 'no' : 'auto'}
      accessibilityRole={hidden ? undefined : 'header'}
      style={{ color: t.fg2, fontSize: t.fs1, fontWeight: '600' }}
    >
      {children}
      {required && <Text style={{ color: t.fg3, fontWeight: '400' }}> ({requiredLabel})</Text>}
    </Text>
  );
}

export function FieldDescription({ children }: { children?: ReactNode }) {
  const t = useTheme();
  return children ? (
    <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg3, fontSize: t.fs1 }}>
      {children}
    </Text>
  ) : null;
}

// The live region is the message Text itself and stays mounted (empty when there is no error): TalkBack announces a change
// of the text of a live region that already exists, not one that is added together with its text, and a live region on a
// plain container that is not an accessibility element is not spoken.
export function FieldErrorText({ children }: { children?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} testID="field-error">
      {children ? (
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.danger, fontSize: t.fs1, fontWeight: '700' }}>
          !
        </Text>
      ) : null}
      <Text accessibilityLiveRegion="polite" testID="field-error-text" style={{ color: t.danger, fontSize: t.fs1, flexShrink: 1 }}>
        {children ?? ''}
      </Text>
    </View>
  );
}

/** hintOf joins the description and the error into the one hint the control carries. */
export const hintOf = (description: string | undefined, error: string | undefined, errorPrefix: string): string | undefined => {
  const parts = [description, error ? `${errorPrefix}: ${error}` : undefined].filter(Boolean);
  return parts.length > 0 ? parts.join('. ') : undefined;
};
