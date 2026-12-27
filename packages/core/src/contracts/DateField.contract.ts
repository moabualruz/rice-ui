import type { FieldLabels, FieldProps } from './Field.contract.js';

// The DateField contract: one props type for the web (packages/web/src/forms/DateField.tsx, React Aria date segments)
// and native (packages/native/src/forms/DateField.tsx, a calendar picker plus year, month and day entry) renderers. The
// value is an ISO local date string; no Date object or time zone crosses the field.

export type DateFieldLabels = {
  year: string;
  month: string;
  day: string;
  yearPlaceholder: string;
  monthPlaceholder: string;
  dayPlaceholder: string;
  /** The name of the button that opens the calendar; {label} is the field label. */
  calendar: string;
  /** The calendar button text while the field is empty. */
  chooseDate: string;
  /** The title of the calendar sheet; {label} is the field label. */
  chooseTitle: string;
  incomplete: string;
  invalid: string;
};
export const defaultDateFieldLabels: DateFieldLabels = {
  year: 'Year',
  month: 'Month',
  day: 'Day',
  yearPlaceholder: 'YYYY',
  monthPlaceholder: 'MM',
  dayPlaceholder: 'DD',
  calendar: 'Choose {label} on a calendar',
  chooseDate: 'Choose a date',
  chooseTitle: 'Choose {label}',
  incomplete: 'Enter a year, a month and a day.',
  invalid: 'This date does not exist.',
};

export type DateFieldProps = FieldProps & {
  /** ISO local date YYYY-MM-DD, or "" when empty. */
  value: string;
  /** Called with a complete valid local date, or "" when cleared or while the entry is not a complete date; the typed parts stay in the field. */
  onChange: (value: string) => void;
  labels?: Partial<DateFieldLabels & FieldLabels>;
};
