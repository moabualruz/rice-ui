import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useState } from 'react';
import { TextField as AriaTextField, type TextFieldProps as AriaTextFieldProps, Group, Input, ToggleButton } from 'react-aria-components';

import { IconGlyph } from '../ui/Icon';
import { Description, type ErrorMessage, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// PasswordField is a React Aria text field for a password with a reveal toggle. The toggle is a toggle button with
// one name ("Show password") and its pressed state, so a screen reader hears whether the text is shown; it sits after
// the input in the tab order. The browser is told what kind of password it is (current or new) for its password
// manager, and spelling and autocapitalization are off. The text is masked again when the field is disabled.

export type PasswordFieldLabels = FormLabels & {
  /** The name of the reveal toggle; its pressed state says whether the password is shown. */
  reveal: string;
};

export const defaultPasswordFieldLabels: PasswordFieldLabels = { ...defaultFormLabels, reveal: 'Show password' };

export type PasswordFieldProps = Omit<AriaTextFieldProps, 'className' | 'style' | 'children' | 'type' | 'autoComplete' | 'spellCheck'> & {
  label: string;
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  placeholder?: string;
  /** current-password for a sign-in, new-password for a sign-up or a change. Defaults to current-password. */
  purpose?: 'current-password' | 'new-password';
  /** Starts with the password shown. */
  defaultRevealed?: boolean;
  labels?: Partial<PasswordFieldLabels>;
};

export function PasswordField({
  label,
  description,
  errorMessage,
  placeholder,
  purpose = 'current-password',
  defaultRevealed = false,
  labels,
  validationBehavior = 'aria',
  ...rest
}: PasswordFieldProps) {
  const l = { ...defaultPasswordFieldLabels, ...labels };
  const [revealed, setRevealed] = useState(defaultRevealed);
  const shown = revealed && !rest.isDisabled;
  return (
    <AriaTextField
      {...rest}
      type={shown ? 'text' : 'password'}
      autoComplete={purpose}
      spellCheck="false"
      validationBehavior={validationBehavior}
      className={stylex.props(f.field).className ?? ''}
    >
      {({ isInvalid, isDisabled }) => (
        <>
          <Label required={rest.isRequired} requiredLabel={l.required}>
            {label}
          </Label>
          <Group
            className={({ isHovered, isFocusWithin }) =>
              stylex.props(f.input, f.inputGroup, isHovered && !isDisabled && f.inputHovered, isFocusWithin && f.focused, isInvalid && f.invalid, isDisabled && f.disabled)
                .className ?? ''
            }
          >
            <Input placeholder={placeholder} autoCapitalize="off" className={({ isDisabled: off }) => stylex.props(f.inputBare, off && f.disabled).className ?? ''} />
            <ToggleButton
              aria-label={l.reveal}
              isSelected={shown}
              onChange={setRevealed}
              isDisabled={isDisabled}
              className={({ isHovered, isSelected, isFocusVisible, isDisabled: off }) =>
                stylex.props(f.iconButton, isHovered && !off && f.iconButtonHovered, isSelected && f.iconButtonPressed, isFocusVisible && f.focused, off && f.disabled).className ??
                ''
              }
            >
              <IconGlyph name={shown ? 'eye-off' : 'eye'} size={16} />
            </ToggleButton>
          </Group>
          <Description>{description}</Description>
          <FieldError>{errorMessage}</FieldError>
        </>
      )}
    </AriaTextField>
  );
}
