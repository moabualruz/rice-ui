import type { TextFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { useFocusTarget, useTextCommit } from '@moabualruz/rice-ui-core/fields';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import * as stylex from '@stylexjs/stylex';
import { type KeyboardEvent, useId, useRef } from 'react';
import { TextArea as AriaTextArea, TextField as AriaTextField, Input } from 'react-aria-components';

import { FieldError, Label, Words } from './Chrome';
import { f } from './styles';

// TextField and TextArea are React Aria text fields on the tokens, taking the shared TextFieldProps contract (the
// native renderer takes the same type). The label names the control, the description and the error are tied to it with
// aria-describedby, and an invalid field is marked by aria-invalid, its message and a glyph. `validate` runs as the
// value changes (validationBehavior aria), so the error is announced without waiting for a native form submit; inside a
// Form, server errors reach the field by its `name`.
//
// The commit boundary: the text is passed through untouched while the person types, pastes or composes; `normalize`
// and `onCommit` run once, on blur or on Enter outside an IME composition (Enter that picks an IME candidate is not a
// commit; a multi-line field commits on blur only). A rejected commit keeps the text and shows its reason as the error.
// A read-only field stays focusable and is announced as read only; `readOnlyReason` says why, with the description. The
// control height and corner are the density tokens (`control-md`, `r-field`).

export type { TextFieldProps };

export function TextField(props: TextFieldProps) {
  const field = useLabels('field', props.labels);
  // Only a single-line input can be masked, so isMasked wins over multiline.
  const multiline = !!props.multiline && !props.isMasked;
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useFocusTarget(props.focusId, () => input.current?.focus());
  const locked = props.isReadOnly || props.isDisabled;
  const control = useTextCommit({
    value: props.value,
    defaultValue: props.defaultValue,
    onChange: props.onChange,
    onCommit: props.onCommit,
    normalize: props.normalize,
    onFocusChange: props.onFocusChange,
    isLocked: locked,
  });
  // The description words are named in aria-describedby by id (see Words), so words that appear after mount are read.
  const words = { id: useId(), description: props.description, reason: props.isReadOnly ? props.readOnlyReason : undefined };
  const error = control.commitError ?? props.error;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !multiline && !event.nativeEvent.isComposing) control.commit();
  };
  const look = ({ isHovered, isFocusVisible, isInvalid, isDisabled }: { isHovered: boolean; isFocusVisible: boolean; isInvalid: boolean; isDisabled: boolean }) =>
    stylex.props(
      f.input,
      multiline && f.textarea,
      isHovered && !isDisabled && !props.isReadOnly && f.inputHovered,
      isFocusVisible && f.focused,
      isInvalid && f.invalid,
      props.isReadOnly && f.readOnly,
      isDisabled && f.disabled,
    ).className ?? '';
  const shared = {
    ref: input,
    placeholder: props.placeholder,
    autoCapitalize: props.autoCapitalize,
    autoCorrect: props.autoCorrect === false ? 'off' : undefined,
    spellCheck: props.autoCorrect === false ? false : undefined,
    'data-testid': props.testID,
    className: look,
  };
  return (
    <AriaTextField
      name={props.name}
      value={control.value}
      onChange={control.change}
      onFocusChange={control.focus}
      isRequired={props.isRequired}
      isDisabled={props.isDisabled}
      isReadOnly={props.isReadOnly}
      isInvalid={error || props.isInvalid ? true : undefined}
      validate={props.validate ? (value) => props.validate?.(value) ?? null : undefined}
      validationBehavior="aria"
      type={props.isMasked ? 'password' : 'text'}
      inputMode={props.inputMode}
      autoComplete={props.autoComplete}
      maxLength={props.maxLength}
      aria-describedby={words.description || words.reason ? words.id : undefined}
      className={stylex.props(f.field).className ?? ''}
    >
      <Label required={props.isRequired} requiredLabel={field.required}>
        {props.label}
      </Label>
      {multiline ? <AriaTextArea {...shared} rows={props.rows ?? 4} /> : <Input {...shared} onKeyDown={onKeyDown} />}
      <Words {...words} />
      <FieldError>{error}</FieldError>
    </AriaTextField>
  );
}

export type TextAreaProps = Omit<TextFieldProps, 'multiline'>;

/** TextArea is the web name for a multi-line TextField: Enter is a new line and it commits on blur only. */
export function TextArea(props: TextAreaProps) {
  return <TextField {...props} multiline />;
}
