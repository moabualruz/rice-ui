import type { TextCommitProps } from '@moabualruz/rice-ui-core/contracts';
import { useFocusTarget, useTextCommit } from '@moabualruz/rice-ui-core/fields';
import * as stylex from '@stylexjs/stylex';
import { type KeyboardEvent, type ReactNode, useId, useRef } from 'react';
import { TextArea as AriaTextArea, TextField as AriaTextField, type TextFieldProps as AriaTextFieldProps, Input } from 'react-aria-components';

import { type ErrorMessage, FieldError, Label, Words } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// TextField and TextArea are React Aria text fields on the tokens: the label names the control, the description and
// the error are tied to it with aria-describedby and aria-errormessage, and an invalid field is marked by aria-invalid,
// its message and a glyph. validate and isInvalid come from React Aria; validationBehavior defaults to aria so the error
// is announced as the value changes instead of waiting for a native form submit.
//
// The commit boundary (TextCommitProps, shared with native): the text is passed through untouched while the person
// types, pastes or composes; `normalize` and `onCommit` run once, on blur or on Enter outside an IME composition (Enter
// that picks an IME candidate is not a commit). A rejected commit keeps the text and shows its message as the error. A
// read-only field stays focusable and is announced as read only; `readOnlyReason` says why, with the description.

export type TextFieldProps = Omit<AriaTextFieldProps, 'className' | 'style' | 'children'> &
  TextCommitProps & {
    label: string;
    description?: ReactNode;
    errorMessage?: ErrorMessage;
    placeholder?: string;
    labels?: Partial<FormLabels>;
  };

type Field = Omit<TextFieldProps, 'label' | 'description' | 'errorMessage' | 'placeholder' | 'labels'>;

// useCommitField wires the shared commit hook into the React Aria field props, and names the description words in
// aria-describedby itself (see Words), so words that appear after mount are read too.
function useCommitField({ value, defaultValue, onChange, onCommit, normalize, readOnlyReason, onFocusChange, isInvalid, focusId, ...rest }: Field, description: ReactNode) {
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useFocusTarget(focusId, () => input.current?.focus());
  const control = useTextCommit({ value, defaultValue, onChange, onCommit, normalize, onFocusChange, isLocked: rest.isReadOnly || rest.isDisabled });
  const wordsId = useId();
  const reason = rest.isReadOnly ? readOnlyReason : undefined;
  const described = [description || reason ? wordsId : undefined, rest['aria-describedby']].filter(Boolean).join(' ') || undefined;
  return {
    control,
    input,
    words: { id: wordsId, description, reason },
    field: {
      ...rest,
      'aria-describedby': described,
      value: control.value,
      onChange: control.change,
      onFocusChange: control.focus,
      isInvalid: control.commitError !== undefined ? true : isInvalid,
    },
  };
}

export function TextField({ label, description, errorMessage, placeholder, labels, validationBehavior = 'aria', ...props }: TextFieldProps) {
  const l = { ...defaultFormLabels, ...labels };
  const { control, field, words, input } = useCommitField(props, description);
  const onKeyDown = (event: KeyboardEvent) => {
    // Enter inside an IME composition picks a candidate; it is not a commit.
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) control.commit();
  };
  return (
    <AriaTextField {...field} validationBehavior={validationBehavior} className={stylex.props(f.field).className ?? ''}>
      <Label required={props.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <Input
        ref={input}
        placeholder={placeholder}
        onKeyDown={onKeyDown}
        className={({ isFocusVisible, isInvalid, isDisabled }) =>
          stylex.props(f.input, isFocusVisible && f.focused, isInvalid && f.invalid, props.isReadOnly && f.readOnly, isDisabled && f.disabled).className ?? ''
        }
      />
      <Words {...words} />
      <FieldError>{control.commitError ?? errorMessage}</FieldError>
    </AriaTextField>
  );
}

export type TextAreaProps = TextFieldProps & { rows?: number };

/** TextArea commits on blur only: Enter is a new line. */
export function TextArea({ label, description, errorMessage, placeholder, labels, rows = 4, validationBehavior = 'aria', ...props }: TextAreaProps) {
  const l = { ...defaultFormLabels, ...labels };
  const { control, field, words, input } = useCommitField(props, description);
  return (
    <AriaTextField {...field} validationBehavior={validationBehavior} className={stylex.props(f.field).className ?? ''}>
      <Label required={props.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <AriaTextArea
        ref={input}
        rows={rows}
        placeholder={placeholder}
        className={({ isFocusVisible, isInvalid, isDisabled }) =>
          stylex.props(f.input, f.textarea, isFocusVisible && f.focused, isInvalid && f.invalid, props.isReadOnly && f.readOnly, isDisabled && f.disabled).className ?? ''
        }
      />
      <Words {...words} />
      <FieldError>{control.commitError ?? errorMessage}</FieldError>
    </AriaTextField>
  );
}
