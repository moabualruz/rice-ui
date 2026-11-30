import type { TextCommit } from '../fieldText.js';

// The field error and description contract shared by the value fields (DateField, DateTimeField, MoneyField) and the
// commit behavior merged into TextField. Words are strings, not elements, because the native renderers put the
// description and the error into the control's accessibility hint.

export type FieldLabels = {
  /** Appended to the label of a required field. */
  required: string;
  /** Appended to the accessible name of a read-only field where the platform has no read-only state (native). */
  readOnly: string;
  /** The prefix a screen reader hears before an error message (native hint and announcement). */
  errorPrefix: string;
  /** The keyboard bar button that ends editing on an iPhone keyboard without a return key. */
  done: string;
  /** Closes a picker sheet without a change. */
  cancel: string;
};
export const defaultFieldLabels: FieldLabels = { required: 'required', readOnly: 'read only', errorPrefix: 'Error', done: 'Done', cancel: 'Cancel' };

/** An option of a field that offers a choice; the same shape as a Select option. */
export type FieldOption = { id: string; label: string; isDisabled?: boolean };

export type FieldProps = {
  label: string;
  /** Help text tied to the control (aria-describedby on web, the accessibility hint on native). */
  description?: string;
  /**
   * The message of an invalid field, from the product (server or form validation). It marks the field invalid, is
   * tied to the control and is announced; a field's own parse error shows when this is empty.
   */
  error?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  /** Focusable and announced as read only; the value cannot change. Distinct from disabled. */
  isReadOnly?: boolean;
  /** Why the field is read only; shown under the field and read with its description. */
  readOnlyReason?: string;
  /** Called when the field takes or loses focus; a field made of several controls reports the group. */
  onFocusChange?: (focused: boolean) => void;
  /** Registers the field in the nearest FocusRegistryProvider, so `request(focusId)` focuses it (an error summary link). */
  focusId?: string;
  /** Names the control for tests (data-testid on web, testID on native); parts add a suffix. */
  testID?: string;
};

/**
 * The commit behavior TextField adds to its platform props: the raw text is never rewritten while the person types,
 * pastes or composes (IME); normalization runs once, on blur or on Enter outside an IME composition.
 */
export type TextCommitProps = {
  /** Called at the commit boundary with the normalized value. */
  onCommit?: (value: string) => void;
  /** Commit-time normalizer; an error keeps the raw text and shows its message as the field error. */
  normalize?: (raw: string) => TextCommit;
  /** Registers the field in the nearest FocusRegistryProvider, so `request(focusId)` focuses it. */
  focusId?: string;
  /** Why the field is read only; shown with the description. */
  readOnlyReason?: string;
};
