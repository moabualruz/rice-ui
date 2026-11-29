import type { FieldLabels, TextCommitProps } from '@moabualruz/rice-ui-core/contracts';
import { pastedLine, useFocusTarget, useTextCommit } from '@moabualruz/rice-ui-core/fields';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useId, useRef, useState } from 'react';
import { Platform, TextInput, type TextInputProps, useWindowDimensions, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel, hintOf } from './Chrome.tsx';
import { DoneAccessory, doneAccessoryId } from './DoneAccessory.tsx';
import { defaultFormLabels, type FormLabels } from './labels.ts';

// TextField is a labelled TextInput. The control carries the label as its accessibility label and the description and
// the error as its hint, the error is a live region and is announced on iOS, the target is at least 44 points high, and
// an invalid field has a message and a glyph as well as a red border.
//
// The commit boundary (TextCommitProps, shared with web): the text passes through untouched while the person types,
// pastes or composes; `normalize` and `onCommit` run once, on blur (a single-line Return blurs, so it commits once). A
// rejected commit keeps the text and shows its message as the error. A read-only field stays focusable for a screen
// reader, never raises a keyboard, and says "read only" in its name because React Native has no read-only state;
// `readOnlyReason` joins the hint. An iPhone keyboard without a return key gets a Done bar.
export type TextFieldProps = Omit<TextInputProps, 'style' | 'accessibilityLabel' | 'accessibilityHint' | 'editable'> &
  TextCommitProps & {
    label: string;
    description?: string;
    error?: string;
    isRequired?: boolean;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    onFocusChange?: (focused: boolean) => void;
    /** The control words; `readOnly` and `done` come from the field scope of the I18nProvider catalog unless given here. */
    labels?: Partial<FormLabels & FieldLabels>;
  };

export function TextField({
  label,
  description,
  error,
  isRequired,
  isDisabled,
  isReadOnly,
  readOnlyReason,
  labels,
  multiline,
  value,
  defaultValue,
  onChangeText,
  onCommit,
  normalize,
  onFocusChange,
  onFocus,
  onBlur,
  focusId,
  ...rest
}: TextFieldProps) {
  const t = useTheme();
  const l = { ...defaultFormLabels, ...labels };
  const field = useLabels('field', labels);
  const labelID = useId();
  const accessory = `rice-done-${labelID.replace(/[^a-zA-Z0-9]/g, '')}`;
  const androidLabelID = Platform.OS === 'android' ? labelID : undefined;
  const control = useTextCommit({ value, defaultValue, onChange: onChangeText, onCommit, normalize, onFocusChange, isLocked: isReadOnly || isDisabled });
  const input = useRef<TextInput>(null);
  useFocusTarget(focusId, () => input.current?.focus());
  // Enlarged system text: a single-line field wraps its value (presentation only; Return keeps single-line behavior), so the
  // largest sizes are not clipped. The switch remounts the input, so it waits until editing ends and never drops the
  // keyboard of a focused field.
  const { fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(fontScale > 1);
  if (!control.focused && expanded !== fontScale > 1) setExpanded(fontScale > 1);
  const wraps = !!multiline || expanded;
  let submitBehavior = rest.submitBehavior;
  if (expanded && !multiline) {
    if (submitBehavior === 'newline') submitBehavior = 'blurAndSubmit';
    submitBehavior ??= rest.blurOnSubmit === false ? 'submit' : 'blurAndSubmit';
  }
  const shown = error || control.commitError;
  useAnnounceError(shown, l.errorPrefix);
  const editable = !isDisabled && !isReadOnly;
  const words = [description, isReadOnly ? readOnlyReason : undefined].filter(Boolean).join('. ') || undefined;
  const name = [label, isRequired ? l.required : undefined, isReadOnly ? field.readOnly : undefined].filter(Boolean).join(', ');
  const accessoryID = doneAccessoryId(accessory, rest.keyboardType, multiline, editable);
  return (
    <View style={{ gap: t.sp2 }} testID="text-field">
      <FieldLabel required={isRequired} requiredLabel={l.required} nativeID={androidLabelID}>
        {label}
      </FieldLabel>
      <TextInput
        {...rest}
        ref={input}
        key={multiline ? 'multiline' : expanded ? 'expanded' : 'single'}
        value={control.value}
        // A pasted line break in a single-line field becomes a space as it arrives (the web input strips it too).
        onChangeText={(text) => control.change(multiline ? text : pastedLine(text))}
        multiline={wraps}
        submitBehavior={submitBehavior}
        editable={editable}
        // Read-only stays focusable for a screen reader but never raises a keyboard (Android otherwise does).
        showSoftInputOnFocus={!isReadOnly}
        caretHidden={isReadOnly || undefined}
        inputAccessoryViewID={accessoryID}
        accessibilityLabel={name}
        accessibilityLabelledBy={androidLabelID}
        accessibilityHint={hintOf(words, shown, l.errorPrefix)}
        accessibilityState={{ disabled: !!isDisabled }}
        aria-invalid={shown ? true : undefined}
        placeholderTextColor={t.fg3}
        onFocus={(e) => {
          control.focus(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          control.focus(false);
          onBlur?.(e);
        }}
        style={{
          minHeight: multiline ? 96 : 44,
          paddingHorizontal: t.sp5,
          paddingVertical: t.sp3,
          borderWidth: 2,
          borderRadius: t.rMd,
          borderStyle: isReadOnly ? 'dashed' : 'solid',
          borderColor: shown ? t.danger : control.focused ? t.focus : t.borderStrong,
          backgroundColor: isReadOnly ? t.surface : t.surfaceSunk,
          color: t.fg,
          fontSize: t.fs2,
          opacity: isDisabled ? 0.55 : 1,
          textAlignVertical: wraps ? 'top' : 'center',
        }}
      />
      <DoneAccessory nativeID={accessoryID} label={field.done} />
      <FieldDescription>{words}</FieldDescription>
      <FieldErrorText>{shown}</FieldErrorText>
    </View>
  );
}
