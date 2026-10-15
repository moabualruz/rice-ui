import { useId, useState } from 'react';
import { Platform, TextInput, type TextInputProps, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel, hintOf } from './Chrome.tsx';
import { defaultFormLabels, type FormLabels } from './labels.ts';

// TextField is a labelled TextInput. The control carries the label as its accessibility label and the description and
// the error as its hint, the error is a live region and is announced on iOS, the target is at least 44 points high, and
// an invalid field has a message and a glyph as well as a red border.
export type TextFieldProps = Omit<TextInputProps, 'style' | 'accessibilityLabel' | 'accessibilityHint' | 'editable'> & {
  label: string;
  description?: string;
  error?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  labels?: Partial<FormLabels>;
};

export function TextField({ label, description, error, isRequired, isDisabled, labels, multiline, onFocus, onBlur, ...rest }: TextFieldProps) {
  const t = useTheme();
  const l = { ...defaultFormLabels, ...labels };
  const labelID = useId();
  const androidLabelID = Platform.OS === 'android' ? labelID : undefined;
  const [focused, setFocused] = useState(false);
  useAnnounceError(error, l.errorPrefix);
  return (
    <View style={{ gap: t.sp2 }} testID="text-field">
      <FieldLabel required={isRequired} requiredLabel={l.required} nativeID={androidLabelID}>
        {label}
      </FieldLabel>
      <TextInput
        {...rest}
        multiline={multiline}
        editable={!isDisabled}
        accessibilityLabel={isRequired ? `${label}, ${l.required}` : label}
        accessibilityLabelledBy={androidLabelID}
        accessibilityHint={hintOf(description, error, l.errorPrefix)}
        accessibilityState={{ disabled: !!isDisabled }}
        placeholderTextColor={t.fg3}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={{
          minHeight: multiline ? 96 : 44,
          paddingHorizontal: t.sp5,
          paddingVertical: t.sp3,
          borderWidth: 2,
          borderRadius: t.rMd,
          borderColor: error ? t.danger : focused ? t.focus : t.borderStrong,
          backgroundColor: t.surfaceSunk,
          color: t.fg,
          fontSize: t.fs2,
          opacity: isDisabled ? 0.55 : 1,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
      <FieldDescription>{description}</FieldDescription>
      <FieldErrorText>{error}</FieldErrorText>
    </View>
  );
}
