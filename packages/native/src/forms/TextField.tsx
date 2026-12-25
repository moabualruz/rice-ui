import type { TextFieldProps, TextInputMode } from '@moabualruz/rice-ui-core/contracts';
import { pastedLine, useFocusTarget, useTextCommit } from '@moabualruz/rice-ui-core/fields';
import { useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useId, useRef, useState } from 'react';
import { Platform, TextInput, type TextInputProps, useWindowDimensions, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel, hintOf } from './Chrome.tsx';
import { DoneAccessory, doneAccessoryId } from './DoneAccessory.tsx';

// TextField is a labelled TextInput on the shared TextFieldProps contract (the web renderer takes the same type). The
// control carries the label as its accessibility label and the description and the error as its hint, the error is a
// live region and is announced on iOS, the target is the density's control height (`control-md`, at least the 44 point
// target in the comfortable density), and an invalid field has a message and a glyph as well as a red border.
//
// The commit boundary: the text passes through untouched while the person types, pastes or composes (a pasted line
// break in a single-line field becomes a space); `normalize` and `onCommit` run once, on blur (a single-line Return
// blurs, so it commits once). A rejected commit keeps the text and shows its reason as the error. `validate` shows its
// message once the text has changed. A read-only field stays focusable for a screen reader, never raises a keyboard,
// and says "read only" in its name because React Native has no read-only state; `readOnlyReason` joins the hint. An
// iPhone keyboard without a return key gets a Done bar. At an enlarged system text size a single-line field wraps its
// value; that switch waits until editing ends so a focused field keeps its keyboard. A masked field stays on one line at
// every text size and in every case. `rows` and `name` are web-only.

export type { TextFieldProps };

const KEYBOARD: Record<TextInputMode, TextInputProps['keyboardType']> = {
  text: 'default',
  numeric: 'number-pad',
  decimal: 'decimal-pad',
  email: 'email-address',
  tel: 'phone-pad',
  url: 'url',
  search: 'web-search',
};

// A masked field keeps to the keyboards that have a masked form on Android; the others would replace it.
const MASKED: ReadonlySet<TextInputMode> = new Set(['text', 'numeric', 'decimal']);

export function TextField(props: TextFieldProps) {
  const t = useTheme();
  const field = useLabels('field', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const labelID = useId();
  const accessory = `rice-done-${labelID.replace(/[^a-zA-Z0-9]/g, '')}`;
  const androidLabelID = Platform.OS === 'android' ? labelID : undefined;
  const { isReadOnly, isDisabled, isRequired } = props;
  // Only a single-line input can be masked, so isMasked wins over multiline.
  const multiline = !!props.multiline && !props.isMasked;
  const control = useTextCommit({
    value: props.value,
    defaultValue: props.defaultValue,
    onChange: props.onChange,
    onCommit: props.onCommit,
    normalize: props.normalize,
    onFocusChange: props.onFocusChange,
    isLocked: isReadOnly || isDisabled,
  });
  const [touched, setTouched] = useState(false);
  const input = useRef<TextInput>(null);
  useFocusTarget(props.focusId, () => input.current?.focus());
  // Wrap enlarged text after editing ends so a focused input keeps its keyboard.
  const { fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(fontScale > 1);
  if (!control.focused && expanded !== fontScale > 1) setExpanded(fontScale > 1);
  const wraps = multiline || (expanded && !props.isMasked);
  const checked = touched ? (props.validate?.(control.value) ?? undefined) : undefined;
  const shown = control.commitError || props.error || checked;
  useAnnounceError(shown, field.errorPrefix);
  const invalid = !!shown || !!props.isInvalid;
  const editable = !isDisabled && !isReadOnly;
  const mode = props.inputMode ?? 'text';
  const keyboardType = KEYBOARD[props.isMasked && !MASKED.has(mode) ? 'text' : mode];
  const words = [props.description, isReadOnly ? props.readOnlyReason : undefined].filter(Boolean).join('. ') || undefined;
  const name = [props.label, isRequired ? field.required : undefined, isReadOnly ? field.readOnly : undefined].filter(Boolean).join(', ');
  const accessoryID = doneAccessoryId(accessory, keyboardType, multiline, editable);
  return (
    <View style={{ direction, gap: t.sp2 }} testID="text-field">
      <FieldLabel required={isRequired} requiredLabel={field.required} nativeID={androidLabelID}>
        {props.label}
      </FieldLabel>
      <TextInput
        ref={input}
        key={multiline ? 'multiline' : wraps ? 'expanded' : 'single'}
        testID={props.testID}
        value={control.value}
        onChangeText={(text) => {
          setTouched(true);
          control.change(multiline ? text : pastedLine(text));
        }}
        multiline={wraps}
        submitBehavior={multiline ? 'newline' : 'blurAndSubmit'}
        editable={editable}
        placeholder={props.placeholder}
        maxLength={props.maxLength}
        keyboardType={keyboardType}
        autoComplete={props.autoComplete}
        // Off means off on every layer: the iOS content type and Android autofill too.
        textContentType={props.autoComplete === 'off' ? 'none' : undefined}
        importantForAutofill={props.autoComplete === 'off' ? 'no' : undefined}
        autoCapitalize={props.autoCapitalize}
        autoCorrect={props.autoCorrect}
        spellCheck={props.autoCorrect}
        secureTextEntry={props.isMasked}
        // Read-only stays focusable for a screen reader but never raises a keyboard (Android otherwise does).
        showSoftInputOnFocus={!isReadOnly}
        caretHidden={isReadOnly || undefined}
        inputAccessoryViewID={accessoryID}
        accessibilityLabel={name}
        accessibilityLabelledBy={androidLabelID}
        accessibilityHint={hintOf(words, shown, field.errorPrefix)}
        accessibilityState={{ disabled: !!isDisabled }}
        aria-invalid={invalid || undefined}
        placeholderTextColor={t.fg3}
        onFocus={() => control.focus(true)}
        onBlur={() => control.focus(false)}
        style={{
          minHeight: multiline ? t.controlLg * 2 : Math.max(t.controlMd, t.targetMin),
          paddingHorizontal: t.sp5,
          paddingVertical: t.sp3,
          borderWidth: 2,
          borderRadius: t.rField,
          borderStyle: isReadOnly ? 'dashed' : 'solid',
          borderColor: invalid ? t.danger : control.focused ? t.focus : t.borderStrong,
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
