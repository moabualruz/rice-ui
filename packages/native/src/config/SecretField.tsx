import { TextField, type TextFieldProps } from '../forms/TextField.tsx';

// SecretField is a text field for a secret REFERENCE, never for the secret: the form refuses a string that is not a
// reference with a message that does not repeat it, and keeps it out of the plan, the draft, the callbacks and the logs.
// Autocorrect, autocapitalize, autofill and the keyboard's suggestions are off. The input is NOT masked on native, unlike
// the web field: an iOS secure text field clears its text when it is edited again, which would destroy a reference being
// corrected, and toggling secureTextEntry while typing misbehaves the same way (measured on the iPhone 17 simulator,
// docs/forms.md). A reference is not a secret; a credential pasted by mistake stays on screen only until it is cleared.
export type SecretFieldProps = Omit<TextFieldProps, 'secureTextEntry' | 'autoCorrect' | 'autoCapitalize' | 'autoComplete' | 'value'> & { value: string };

export function SecretField({ value, ...rest }: SecretFieldProps) {
  return (
    <TextField
      {...rest}
      value={value}
      secureTextEntry={false}
      autoCorrect={false}
      autoCapitalize="none"
      autoComplete="off"
      textContentType="none"
      importantForAutofill="no"
      spellCheck={false}
      keyboardType="default"
    />
  );
}
