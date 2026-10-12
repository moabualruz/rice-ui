// The words the native form controls say themselves. A product replaces them through the `labels` prop.
export type FormLabels = {
  /** Appended to the label of a required field. */
  required: string;
  /** The placeholder of a select with no choice made. */
  selectPlaceholder: string;
  /** The name of the button that closes a select sheet. */
  close: string;
  /** The hint of a select trigger. */
  selectHint: string;
  /** The prefix a screen reader hears before an error message. */
  errorPrefix: string;
};

export const defaultFormLabels: FormLabels = {
  required: 'required',
  selectPlaceholder: 'Select an option',
  close: 'Close',
  selectHint: 'Opens a list of options',
  errorPrefix: 'Error',
};
