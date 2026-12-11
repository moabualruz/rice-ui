import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import {
  ComboBox as AriaComboBox,
  type ComboBoxProps as AriaComboBoxProps,
  Select as AriaSelect,
  type SelectProps as AriaSelectProps,
  Button,
  Group,
  Input,
  ListBox,
  ListBoxItem,
  SelectValue,
} from 'react-aria-components';

import { IconGlyph } from '../ui/Icon';
import { Description, type ErrorMessage, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { Popover } from './Popover';
import { f } from './styles';

// Select and ComboBox are React Aria collections on the tokens. Select is a button that opens a listbox (type-ahead
// by the first letters of an option, arrows, Home and End, Enter or Space to choose, Escape to close); ComboBox is a
// text input with a filtered listbox (arrows move through the options without leaving the input, Enter chooses,
// Escape closes the list and a second Escape clears the input). Both put the option list in a Popover, which returns
// focus to the trigger.

export type Option = { id: string; label: string; isDisabled?: boolean };

const Chevron = ({ open }: { open?: boolean }) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 12 12"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...stylex.props(f.chevron, open && f.chevronOpen)}
  >
    <path d="M2.5 4.5l3.5 3.5 3.5-3.5" />
  </svg>
);

const optionClass = ({ isFocused, isSelected, isDisabled }: { isFocused: boolean; isSelected: boolean; isDisabled: boolean }) =>
  stylex.props(f.option, isFocused && f.optionFocused, isSelected && f.optionSelected, isDisabled && f.optionDisabled).className ?? '';

function Options({ items, empty }: { items: Iterable<Option>; empty?: string }) {
  return (
    <Popover>
      <ListBox items={items} className={stylex.props(f.listbox).className ?? ''} renderEmptyState={() => <div {...stylex.props(f.optionEmpty)}>{empty}</div>}>
        {(item) => (
          <ListBoxItem id={item.id} textValue={item.label} isDisabled={item.isDisabled} className={optionClass}>
            {({ isSelected }) => (
              <>
                <span aria-hidden="true" {...stylex.props(f.optionCheck)}>
                  {isSelected ? <IconGlyph name="i-check" size={14} /> : null}
                </span>
                {item.label}
              </>
            )}
          </ListBoxItem>
        )}
      </ListBox>
    </Popover>
  );
}

export type SelectionMode = 'single' | 'multiple';

// selectionMode="multiple" keeps the listbox open while options are toggled; the trigger lists the chosen labels and the
// value is an array of option ids (React Aria Select with multiple selection).
export type SelectProps<M extends SelectionMode = 'single'> = Omit<AriaSelectProps<Option, M>, 'className' | 'style' | 'children'> & {
  label: string;
  items: Option[];
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  labels?: Partial<FormLabels>;
};

export function Select<M extends SelectionMode = 'single'>({ label, items, description, errorMessage, labels, validationBehavior = 'aria', ...rest }: SelectProps<M>) {
  const l = { ...defaultFormLabels, ...labels };
  const empty = items.length === 0;
  return (
    <AriaSelect<Option, M>
      {...rest}
      isDisabled={rest.isDisabled || empty}
      placeholder={rest.placeholder ?? (empty ? l.noResults : l.selectPlaceholder)}
      validationBehavior={validationBehavior}
      className={stylex.props(f.field).className ?? ''}
    >
      {({ isInvalid, isOpen }) => (
        <>
          <Label required={rest.isRequired} requiredLabel={l.required}>
            {label}
          </Label>
          <Button
            className={({ isHovered, isFocusVisible, isDisabled }) =>
              stylex.props(f.input, f.trigger, isHovered && !isDisabled && f.inputHovered, isFocusVisible && f.focused, isInvalid && f.invalid, isDisabled && f.disabled)
                .className ?? ''
            }
          >
            <span {...stylex.props(f.triggerValue)}>
              <SelectValue />
            </span>
            <Chevron open={isOpen} />
          </Button>
          <Description>{description}</Description>
          <FieldError>{errorMessage}</FieldError>
          <Options items={items} empty={l.noResults} />
        </>
      )}
    </AriaSelect>
  );
}

export type ComboBoxProps = Omit<AriaComboBoxProps<Option>, 'className' | 'style' | 'children' | 'items' | 'defaultItems'> & {
  label: string;
  items: Option[];
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  placeholder?: string;
  labels?: Partial<FormLabels>;
};

export function ComboBox({ label, items, description, errorMessage, placeholder, labels, validationBehavior = 'aria', ...rest }: ComboBoxProps) {
  const l = { ...defaultFormLabels, ...labels };
  return (
    <AriaComboBox {...rest} allowsEmptyCollection defaultItems={items} validationBehavior={validationBehavior} className={stylex.props(f.field).className ?? ''}>
      {({ isInvalid, isDisabled, isOpen }) => (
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
            <Input placeholder={placeholder} className={({ isDisabled: off }) => stylex.props(f.inputBare, off && f.disabled).className ?? ''} />
            <Button
              isDisabled={isDisabled}
              className={({ isHovered, isFocusVisible, isDisabled: off }) =>
                stylex.props(f.iconButton, isHovered && !off && f.iconButtonHovered, isFocusVisible && f.focused, off && f.disabled).className ?? ''
              }
            >
              <Chevron open={isOpen} />
            </Button>
          </Group>
          <Description>{description}</Description>
          <FieldError>{errorMessage}</FieldError>
          <Options items={items} empty={l.noResults} />
        </>
      )}
    </AriaComboBox>
  );
}
