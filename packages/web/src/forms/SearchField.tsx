import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { SearchField as AriaSearchField, type SearchFieldProps as AriaSearchFieldProps, Button, Group, Input } from 'react-aria-components';

import { IconGlyph } from '../ui/Icon';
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
      {({ isEmpty, isInvalid, isDisabled }) => (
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
            <IconGlyph name="i-search" size={15} tone="muted" />
            <Input placeholder={placeholder} className={({ isDisabled: off }) => stylex.props(f.inputBare, off && f.disabled).className ?? ''} />
            {!isEmpty ? (
              <Button
                aria-label={l.clear}
                className={({ isHovered, isFocusVisible }) => stylex.props(f.iconButton, isHovered && f.iconButtonHovered, isFocusVisible && f.focused).className ?? ''}
              >
                <IconGlyph name="i-x" size={12} />
              </Button>
            ) : null}
          </Group>
          <Description>{description}</Description>
          <FieldError>{errorMessage}</FieldError>
        </>
      )}
    </AriaSearchField>
  );
}
