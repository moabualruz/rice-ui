import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useState } from 'react';
import { TextField as AriaTextField, type TextFieldProps as AriaTextFieldProps, Input, ToggleButton } from 'react-aria-components';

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

const Eye = ({ open }: { open: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
    <circle cx="8" cy="8" r="2" />
    {open ? null : <path d="M2.5 13.5l11-11" />}
  </svg>
);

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
      <Label required={rest.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <div {...stylex.props(f.row)}>
        <Input
          placeholder={placeholder}
          autoCapitalize="off"
          className={({ isFocusVisible, isInvalid, isDisabled }) =>
            stylex.props(f.input, isFocusVisible && f.focused, isInvalid && f.invalid, isDisabled && f.disabled).className ?? ''
          }
        />
        <ToggleButton
          aria-label={l.reveal}
          isSelected={shown}
          onChange={setRevealed}
          isDisabled={rest.isDisabled}
          className={({ isHovered, isFocusVisible, isDisabled }) =>
            stylex.props(f.iconButton, isHovered && f.iconButtonHovered, isFocusVisible && f.focused, isDisabled && f.disabled).className ?? ''
          }
        >
          <Eye open={shown} />
        </ToggleButton>
      </div>
      <Description>{description}</Description>
      <FieldError>{errorMessage}</FieldError>
    </AriaTextField>
  );
}
