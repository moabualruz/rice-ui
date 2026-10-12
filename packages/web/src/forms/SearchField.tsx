import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { SearchField as AriaSearchField, type SearchFieldProps as AriaSearchFieldProps, Button, Input } from 'react-aria-components';

import { Description, type ErrorMessage, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// SearchField is a React Aria search field: role searchbox, Escape clears it, and a clear button named by the labels
// prop appears while there is text. The button is not a tab stop of its own beyond React Aria's rules (it is reachable
// by pointer and excluded from the tab order, because Escape does the same from the keyboard).

export type SearchFieldProps = Omit<AriaSearchFieldProps, 'className' | 'style' | 'children'> & {
  label: string;
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  placeholder?: string;
  labels?: Partial<FormLabels>;
};

export function SearchField({ label, description, errorMessage, placeholder, labels, validationBehavior = 'aria', ...rest }: SearchFieldProps) {
  const l = { ...defaultFormLabels, ...labels };
  return (
    <AriaSearchField {...rest} validationBehavior={validationBehavior} className={stylex.props(f.field).className ?? ''}>
      <Label required={rest.isRequired} requiredLabel={l.required}>
        {label}
      </Label>
      <div {...stylex.props(f.row)}>
        <Input
          placeholder={placeholder}
          className={({ isFocusVisible, isInvalid, isDisabled }) =>
            stylex.props(f.input, isFocusVisible && f.focused, isInvalid && f.invalid, isDisabled && f.disabled).className ?? ''
          }
        />
        <Button
          aria-label={l.clear}
          className={({ isHovered, isFocusVisible }) => stylex.props(f.iconButton, isHovered && f.iconButtonHovered, isFocusVisible && f.focused).className ?? ''}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </Button>
      </div>
      <Description>{description}</Description>
      <FieldError>{errorMessage}</FieldError>
    </AriaSearchField>
  );
}
