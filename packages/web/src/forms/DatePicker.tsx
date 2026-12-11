import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import {
  DatePicker as AriaDatePicker,
  type DatePickerProps as AriaDatePickerProps,
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  DateInput,
  DateSegment,
  type DateValue,
  Dialog,
  Group,
  Heading,
} from 'react-aria-components';

import { IconGlyph } from '../ui/Icon';
import { Description, type ErrorMessage, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { Popover } from './Popover';
import { f } from './styles';

// DatePicker is a React Aria date picker on the tokens: a segmented date input (each part is a spin button: arrows step
// it, digits type it, Backspace clears it) and a button that opens a calendar dialog in a Popover. In the calendar the
// arrow keys move by day and week, Page Up and Page Down by month, Enter chooses, Escape closes and returns focus to the
// button. granularity 'minute' adds the hour and minute segments, so one name covers a date and a date with a time.
// Values are @internationalized/date objects; minValue and maxValue bound both the input and the calendar.

const s = stylex.create({
  group: { display: 'flex', alignItems: 'center', gap: t.sp2, paddingInlineEnd: t.sp1 },
  input: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', flex: 1, minWidth: 0 },
  // Each editable segment is a pointer target of at least 24 by 24 px (WCAG 2.5.8); literals stay narrow.
  segment: { paddingInline: '1px', borderRadius: t.rXs, outlineStyle: 'none', fontVariantNumeric: 'tabular-nums' },
  editable: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: t.targetMin, minHeight: t.targetMin, boxSizing: 'border-box' },
  segmentPlaceholder: { color: t.fg3 },
  segmentFocused: { backgroundColor: t.accent, color: t.accentFg },
  literal: { color: t.fg3 },
  calendar: { display: 'grid', gap: t.sp3, padding: t.sp2 },
  dialog: { outlineStyle: 'none' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: t.sp3 },
  heading: { margin: 0, fontSize: t.fs2, fontWeight: t.fwEmph },
  grid: { borderCollapse: 'collapse' },
  weekday: { color: t.fg3, fontSize: t.fs0, fontWeight: t.fwEmph, paddingBlockEnd: t.sp2 },
  cell: {
    display: 'grid',
    placeItems: 'center',
    width: t.targetMin,
    height: t.targetMin,
    minWidth: '32px',
    minHeight: '32px',
    borderRadius: t.rSm,
    cursor: 'pointer',
    outlineStyle: 'none',
    fontVariantNumeric: 'tabular-nums',
  },
  cellHovered: { backgroundColor: t.surface2 },
  cellToday: { boxShadow: `inset 0 0 0 1px ${t.accent}` },
  cellSelected: { backgroundColor: t.accent, color: t.accentFg, fontWeight: t.fwEmph },
  cellOutside: { color: t.fg3 },
  cellUnavailable: { opacity: 0.45, cursor: 'not-allowed', textDecorationLine: 'line-through' },
});

export type DatePickerLabels = Pick<FormLabels, 'required'> & {
  /** The name of the button that opens the calendar. */
  openCalendar: string;
  /** The name of the calendar dialog. */
  calendar: string;
  previousMonth: string;
  nextMonth: string;
};

export const defaultDatePickerLabels: DatePickerLabels = {
  required: defaultFormLabels.required,
  openCalendar: 'Open calendar',
  calendar: 'Calendar',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
};

export type DatePickerProps = Omit<AriaDatePickerProps<DateValue>, 'className' | 'style' | 'children' | 'granularity'> & {
  label: string;
  /** day picks a date; minute adds the hour and minute. Defaults to day. */
  granularity?: 'day' | 'minute';
  description?: ReactNode;
  errorMessage?: ErrorMessage;
  labels?: Partial<DatePickerLabels>;
};

const Icon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <rect x="1.5" y="2.5" width="11" height="10" rx="1.5" />
    <path d="M1.5 5.5h11M4.5 1v3M9.5 1v3" />
  </svg>
);

const iconButton = ({ isFocusVisible, isHovered, isDisabled }: { isFocusVisible: boolean; isHovered: boolean; isDisabled: boolean }) =>
  stylex.props(f.iconButton, isHovered && f.iconButtonHovered, isFocusVisible && f.focused, isDisabled && f.disabled).className ?? '';

export function DatePicker({ label, granularity = 'day', description, errorMessage, labels, validationBehavior = 'aria', ...rest }: DatePickerProps) {
  const l = { ...defaultDatePickerLabels, ...labels };
  return (
    <AriaDatePicker {...rest} granularity={granularity} validationBehavior={validationBehavior} className={stylex.props(f.field).className ?? ''}>
      {({ isInvalid, isDisabled }) => (
        <>
          <Label required={rest.isRequired} requiredLabel={l.required}>
            {label}
          </Label>
          <Group
            className={({ isHovered, isFocusWithin }) =>
              stylex.props(f.input, s.group, isHovered && !isDisabled && f.inputHovered, isFocusWithin && f.focused, isInvalid && f.invalid, isDisabled && f.disabled).className ??
              ''
            }
          >
            <DateInput className={stylex.props(s.input).className ?? ''}>
              {(segment) => (
                <DateSegment
                  segment={segment}
                  className={({ isPlaceholder, isFocused }) =>
                    stylex.props(s.segment, segment.type === 'literal' ? s.literal : s.editable, isPlaceholder && s.segmentPlaceholder, isFocused && s.segmentFocused).className ??
                    ''
                  }
                />
              )}
            </DateInput>
            <Button aria-label={l.openCalendar} className={iconButton}>
              <Icon />
            </Button>
          </Group>
          <Description>{description}</Description>
          <FieldError>{errorMessage}</FieldError>
          <Popover>
            <Dialog aria-label={l.calendar} className={stylex.props(s.dialog).className ?? ''}>
              <Calendar className={stylex.props(s.calendar).className ?? ''}>
                <header {...stylex.props(s.header)}>
                  <Button slot="previous" aria-label={l.previousMonth} className={iconButton}>
                    <IconGlyph name="previous" size={14} />
                  </Button>
                  <Heading {...stylex.props(s.heading)} />
                  <Button slot="next" aria-label={l.nextMonth} className={iconButton}>
                    <IconGlyph name="next" size={14} />
                  </Button>
                </header>
                <CalendarGrid className={stylex.props(s.grid).className ?? ''}>
                  {(date) => (
                    <CalendarCell
                      date={date}
                      className={({ isSelected, isHovered, isFocusVisible, isOutsideMonth, isUnavailable, isDisabled: off, isToday }) =>
                        stylex.props(
                          s.cell,
                          isHovered && !off && s.cellHovered,
                          isToday && !isSelected && s.cellToday,
                          isSelected && s.cellSelected,
                          isOutsideMonth && s.cellOutside,
                          (isUnavailable || off) && s.cellUnavailable,
                          isFocusVisible && f.focused,
                        ).className ?? ''
                      }
                    />
                  )}
                </CalendarGrid>
              </Calendar>
            </Dialog>
          </Popover>
        </>
      )}
    </AriaDatePicker>
  );
}
