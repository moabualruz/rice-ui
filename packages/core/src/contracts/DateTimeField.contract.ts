import type { DateTimeDraft, ZonedInstant } from '../fieldDateTime.js';
import type { FieldLabels, FieldOption, FieldProps } from './Field.contract.js';

// The DateTimeField contract: a wall-clock date and time with an explicit IANA zone, for the web
// (packages/web/src/forms/DateTimeField.tsx) and native (packages/native/src/forms/DateTimeField.tsx) renderers. A time
// that a daylight saving change skips or repeats is never resolved silently: the field asks for the earlier or later
// instant, and onCommit receives a value only when it is complete and decided.

export type DateTimeFieldLabels = {
  /** {label} is the field label. */
  date: string;
  time: string;
  zone: string;
  clockChange: string;
  chooseTime: string;
  /** The title of the time sheet. */
  chooseTimeTitle: string;
  chooseValidTime: string;
  /** One transition choice: {date}, {time} and {offset}. */
  option: string;
  gap: string;
  overlap: string;
  clear: string;
  incomplete: string;
  zoneInvalid: string;
  unavailable: string;
};
export const defaultDateTimeFieldLabels: DateTimeFieldLabels = {
  date: '{label} date',
  time: '{label} time',
  zone: '{label} time zone',
  clockChange: '{label} at the clock change',
  chooseTime: 'Choose a time',
  chooseTimeTitle: 'Choose {label} time',
  chooseValidTime: 'Choose the time you mean',
  option: '{date} {time} (UTC{offset})',
  gap: 'The clocks go forward at this time, so it does not exist in this zone. Choose the earlier or the later time.',
  overlap: 'This time happens twice because the clocks go back. Choose the earlier or the later time.',
  clear: 'Clear {label}',
  incomplete: 'Enter a full date and time.',
  zoneInvalid: 'Choose a valid time zone.',
  unavailable: 'This time cannot be checked on this device.',
};

export type DateTimeFieldProps = FieldProps & {
  value: DateTimeDraft;
  /** The zones to offer; id is the IANA name. */
  zones: ReadonlyArray<FieldOption>;
  /** Every edit, including an incomplete or undecided draft. */
  onChange: (value: DateTimeDraft) => void;
  /** A complete, decided instant, or null when cleared; never called for an invalid or undecided draft. */
  onCommit?: (value: ZonedInstant | null) => void;
  labels?: Partial<DateTimeFieldLabels & FieldLabels>;
};
