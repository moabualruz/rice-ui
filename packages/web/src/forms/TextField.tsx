import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { TextArea as AriaTextArea, TextField as AriaTextField, type TextFieldProps as AriaTextFieldProps, Input } from 'react-aria-components';

import { Description, type ErrorMessage, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// TextField and TextArea are React Aria text fields on the tokens: the label names the control, the description and
// the error are tied to it with aria-describedby and aria-errormessage, and an invalid field is marked by aria-invalid,
// its message and a glyph. validate and isInvalid come from React Aria; validationBehavior defaults to aria so the error
// is announced as the value changes instead of waiting for a native form submit.

export type TextFieldProps = Omit<AriaTextFieldProps, 'className' | 'style' | 'children'> & {
  label: string;
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  placeholder?: string;
  labels?: Partial<FormLabels>;
};

export function TextField({ label, description, errorMessage, placeholder, labels, validationBehavior = 'aria', ...rest }: TextFieldProps) {
  const l = { ...defaultFormLabels, ...labels };
  return (
    <AriaTextField {...rest} validationBehavior={validationBehavior} className={stylex.props(f.field).className ?? ''}>
      <Label required={rest.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <Input
        placeholder={placeholder}
        className={({ isFocusVisible, isInvalid, isDisabled }) =>
          stylex.props(f.input, isFocusVisible && f.focused, isInvalid && f.invalid, isDisabled && f.disabled).className ?? ''
        }
      />
      <Description>{description}</Description>
      <FieldError>{errorMessage}</FieldError>
    </AriaTextField>
  );
}

export type TextAreaProps = TextFieldProps & { rows?: number };

export function TextArea({ label, description, errorMessage, placeholder, labels, rows = 4, validationBehavior = 'aria', ...rest }: TextAreaProps) {
  const l = { ...defaultFormLabels, ...labels };
  return (
    <AriaTextField {...rest} validationBehavior={validationBehavior} className={stylex.props(f.field).className ?? ''}>
      <Label required={rest.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <AriaTextArea
        rows={rows}
        placeholder={placeholder}
        className={({ isFocusVisible, isInvalid, isDisabled }) =>
          stylex.props(f.input, f.textarea, isFocusVisible && f.focused, isInvalid && f.invalid, isDisabled && f.disabled).className ?? ''
        }
      />
      <Description>{description}</Description>
      <FieldError>{errorMessage}</FieldError>
    </AriaTextField>
  );
}
