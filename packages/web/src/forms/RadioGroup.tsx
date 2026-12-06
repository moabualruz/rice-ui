import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Radio as AriaRadio, RadioGroup as AriaRadioGroup, type RadioGroupProps as AriaRadioGroupProps, type RadioProps as AriaRadioProps } from 'react-aria-components';

import { Description, type ErrorMessage, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// RadioGroup is a React Aria radio group: role radiogroup named by its label, one tab stop, arrow keys move the
// selection (and wrap), Space selects. The selected state is a filled dot, a shape as well as a color.

export type RadioProps = Omit<AriaRadioProps, 'className' | 'style' | 'children'> & { children: ReactNode };

export function Radio({ children, ...rest }: RadioProps) {
  return (
    <AriaRadio {...rest} className={({ isDisabled }) => stylex.props(f.control, isDisabled && f.disabled).className ?? ''}>
      {({ isSelected, isHovered, isFocusVisible, isInvalid, isDisabled }) => (
        <>
          <span
            {...stylex.props(f.box, f.radio, isHovered && !isDisabled && !isSelected && f.boxHovered, isSelected && f.boxOn, isFocusVisible && f.focused, isInvalid && f.invalid)}
          >
            <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
              {isSelected ? <circle cx="4" cy="4" r="3" fill="currentColor" /> : null}
            </svg>
          </span>
          <span>{children}</span>
        </>
      )}
    </AriaRadio>
  );
}

export type RadioGroupProps = Omit<AriaRadioGroupProps, 'className' | 'style' | 'children'> & {
  label: string;
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  labels?: Partial<FormLabels>;
  children: ReactNode;
};

export function RadioGroup({ label, description, errorMessage, labels, children, validationBehavior = 'aria', ...rest }: RadioGroupProps) {
  const l = { ...defaultFormLabels, ...labels };
  return (
    <AriaRadioGroup {...rest} validationBehavior={validationBehavior} className={stylex.props(f.group).className ?? ''}>
      <Label required={rest.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <div {...stylex.props(f.groupItems)}>{children}</div>
      <Description>{description}</Description>
      <FieldError>{errorMessage}</FieldError>
    </AriaRadioGroup>
  );
}
