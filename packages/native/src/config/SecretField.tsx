import { isSecretRef } from '@moabualruz/rice-ui-core/config';

import { TextField, type TextFieldProps } from '../forms/TextField.tsx';

// SecretField is a text field for a secret REFERENCE, never for the secret. While the text is not a valid reference
// (including an empty one is allowed, and a raw credential pasted by mistake) the input is masked, so a credential in the
// wrong place is not shown on screen; a valid reference is shown. Autocorrect, autocapitalize and the keyboard's
// suggestions are off.
export type SecretFieldProps = Omit<TextFieldProps, 'secureTextEntry' | 'autoCorrect' | 'autoCapitalize' | 'autoComplete' | 'value'> & { value: string };

export function SecretField({ value, ...rest }: SecretFieldProps) {
  const masked = value !== '' && !isSecretRef(value);
  return <TextField {...rest} value={value} secureTextEntry={masked} autoCorrect={false} autoCapitalize="none" autoComplete="off" keyboardType="default" />;
}
