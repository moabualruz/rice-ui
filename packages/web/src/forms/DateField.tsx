import { type CalendarDate, parseDate } from '@internationalized/date';
import type { DateFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { isLocalDate, useFocusTarget } from '@moabualruz/rice-ui-core/fields';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import * as stylex from '@stylexjs/stylex';
import { useId, useRef } from 'react';
import { DateField as AriaDateField, DateInput, DateSegment } from 'react-aria-components';

import { FieldError, Label, Words } from './Chrome';
import { f } from './styles';

// DateField on web is the React Aria date field: locale-ordered year, month and day segments, each a spin button that
// takes digits, arrows, Page Up and Down, Home and End, and Backspace. The value crossing the field is an ISO local date
// string; the CalendarDate stays inside this renderer, so the device time zone never moves the day. A partial entry
// stays in the segments; onChange receives a complete date, or "" when the field is cleared. The calendar picker and the
// separate year, month and day boxes are the native renderer's; on web the segments are the keyboard entry.

export const dateSegmentClass = ({ type, isPlaceholder, isFocused }: { type: string; isPlaceholder: boolean; isFocused: boolean }) =>
  stylex.props(f.segment, type === 'literal' && f.segmentLiteral, isPlaceholder && f.segmentPlaceholder, isFocused && f.segmentFocused).className ?? '';

export function dateGroupClass(readOnly: boolean | undefined) {
  return ({
    isHovered,
    isFocusWithin,
    isFocusVisible,
    isInvalid,
    isDisabled,
  }: {
    isHovered: boolean;
    isFocusWithin: boolean;
    isFocusVisible: boolean;
    isInvalid: boolean;
    isDisabled: boolean;
  }) =>
    stylex.props(
      f.input,
      f.segments,
      isHovered && !isDisabled && !readOnly && f.inputHovered,
      (isFocusWithin || isFocusVisible) && f.focused,
      isInvalid && f.invalid,
      readOnly && f.readOnly,
      isDisabled && f.disabled,
    ).className ?? '';
}

export function DateField(props: DateFieldProps) {
  const field = useLabels('field', props.labels);
  // The words are named in aria-describedby by id (see Words), so a reason that appears after mount is read too.
  const words = { id: useId(), description: props.description, reason: props.isReadOnly ? props.readOnlyReason : undefined };
  const group = useRef<HTMLDivElement>(null);
  useFocusTarget(props.focusId, () => group.current?.querySelector<HTMLElement>('[role="spinbutton"]')?.focus());
  const value: CalendarDate | null = isLocalDate(props.value) ? parseDate(props.value) : null;
  return (
    <AriaDateField
      value={value}
      onChange={(next) => {
        if (props.isReadOnly || props.isDisabled) return;
        props.onChange(next ? next.toString() : '');
      }}
      granularity="day"
      isInvalid={props.error ? true : undefined}
      isReadOnly={props.isReadOnly}
      isDisabled={props.isDisabled}
      isRequired={props.isRequired}
      onFocusChange={props.onFocusChange}
      validationBehavior="aria"
      aria-describedby={words.description || words.reason ? words.id : undefined}
      className={stylex.props(f.field).className ?? ''}
    >
      <Label required={props.isRequired} requiredLabel={field.required}>
        {props.label}
      </Label>
      <DateInput ref={group} data-testid={props.testID} className={dateGroupClass(props.isReadOnly)}>
        {(segment) => <DateSegment segment={segment} className={dateSegmentClass} />}
      </DateInput>
      <Words {...words} />
      <FieldError>{props.error}</FieldError>
    </AriaDateField>
  );
}
