import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import {
  Checkbox as AriaCheckbox,
  CheckboxGroup as AriaCheckboxGroup,
  type CheckboxGroupProps as AriaCheckboxGroupProps,
  type CheckboxProps as AriaCheckboxProps,
} from 'react-aria-components';

import { Description, type ErrorMessage, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// Checkbox is a React Aria checkbox (a real input, so the label, the checked, indeterminate, disabled and invalid
// states are native); CheckboxGroup names a set of them with a group label, a description and a shared error. The check
// mark is drawn as an SVG, so the checked state is a shape as well as a color.

export type CheckboxProps = Omit<AriaCheckboxProps, 'className' | 'style' | 'children'> & { children: ReactNode };

export function Checkbox({ children, ...rest }: CheckboxProps) {
  return (
    <AriaCheckbox {...rest} className={({ isDisabled }) => stylex.props(f.control, isDisabled && f.disabled).className ?? ''}>
      {({ isSelected, isIndeterminate, isHovered, isFocusVisible, isInvalid, isDisabled }) => (
        <>
          <span
            {...stylex.props(
              f.box,
              isHovered && !isDisabled && !(isSelected || isIndeterminate) && f.boxHovered,
              (isSelected || isIndeterminate) && f.boxOn,
              isFocusVisible && f.focused,
              isInvalid && f.invalid,
            )}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {isIndeterminate ? <path d="M2.5 6h7" /> : isSelected ? <path d="M2.5 6.5l2.5 2.5 4.5-5.5" /> : null}
            </svg>
          </span>
          <span>{children}</span>
        </>
      )}
    </AriaCheckbox>
  );
}

export type CheckboxGroupProps = Omit<AriaCheckboxGroupProps, 'className' | 'style' | 'children'> & {
  label: string;
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  labels?: Partial<FormLabels>;
  children: ReactNode;
};

export function CheckboxGroup({ label, description, errorMessage, labels, children, validationBehavior = 'aria', ...rest }: CheckboxGroupProps) {
  const l = { ...defaultFormLabels, ...labels };
  return (
    <AriaCheckboxGroup {...rest} validationBehavior={validationBehavior} className={stylex.props(f.group).className ?? ''}>
      <Label required={rest.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <div {...stylex.props(f.groupItems)}>{children}</div>
      <Description>{description}</Description>
      <FieldError>{errorMessage}</FieldError>
    </AriaCheckboxGroup>
  );
}
