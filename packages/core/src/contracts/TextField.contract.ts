import type { FieldLabels, FieldProps, TextCommitProps } from './Field.contract.js';

// The TextField contract: one props type for the web (packages/web/src/forms/TextField.tsx, React Aria) and native
// (packages/native/src/forms/TextField.tsx, React Native TextInput) renderers. Every prop means the same on both; a prop
// only one platform can honor says so here, and the other renderer ignores it. The control size and corner come from the
// density tokens (`control-md`, `r-field`), so a compact or comfortable density is a theme choice, not a prop.

export type TextFieldLabels = Pick<FieldLabels, 'required' | 'readOnly' | 'errorPrefix' | 'done'>;

/** The keyboard and input hints both platforms can map (web inputmode, native keyboardType). */
export type TextInputMode = 'text' | 'numeric' | 'decimal' | 'email' | 'tel' | 'url' | 'search';

/** The autofill hints both platforms share (web autocomplete, native autoComplete). */
export type TextAutoComplete = 'off' | 'name' | 'email' | 'username' | 'tel' | 'street-address' | 'postal-code' | 'one-time-code';

export type TextFieldProps = FieldProps &
  TextCommitProps & {
    /** The text; leave it out for an uncontrolled field that starts from `defaultValue`. */
    value?: string;
    defaultValue?: string;
    /** Every change of the text, untouched (pasted line breaks become spaces in a single-line field). */
    onChange?: (value: string) => void;
    placeholder?: string;
    /** A multi-line field: Enter is a new line and the field commits on blur only. */
    multiline?: boolean;
    /** Visible lines of a multi-line field on web; native sizes a multi-line field itself and ignores it. */
    rows?: number;
    inputMode?: TextInputMode;
    autoComplete?: TextAutoComplete;
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    /** False turns off autocorrect and spelling suggestions. */
    autoCorrect?: boolean;
    /** Hides the characters (web password input, native secure entry). A masked field has one line: `multiline` is ignored. */
    isMasked?: boolean;
    maxLength?: number;
    /** Marks the field invalid without a message of its own (a form that shows the reason elsewhere). */
    isInvalid?: boolean;
    /** Checks the text as it changes; a returned message is shown as the error until the text passes. */
    validate?: (value: string) => string | null | undefined;
    /** The form field name; web form submission and server errors (Form validationErrors) use it, native ignores it. */
    name?: string;
    labels?: Partial<TextFieldLabels>;
  };
