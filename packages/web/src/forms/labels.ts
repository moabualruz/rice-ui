// The words the form controls say themselves. A product replaces them through the `labels` prop of a control.
export type FormLabels = {
  /** Appended to the label of a required field. */
  required: string;
  /** The name of the button that clears a search field. */
  clear: string;
  /** Shown in an open combo box when nothing matches. */
  noResults: string;
  /** The placeholder of a select with no choice made. */
  selectPlaceholder: string;
};

export const defaultFormLabels: FormLabels = {
  required: 'required',
  clear: 'Clear',
  noResults: 'No results',
  selectPlaceholder: 'Select an option',
};
