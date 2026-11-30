import { isSecretRef } from '@moabualruz/rice-ui-core/config';
import type { TextFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { TextField } from '../forms';

// SecretField is a text field for a secret REFERENCE, never for the secret. While the text is not a valid reference
// (including while it is empty or a raw credential was pasted by mistake) the input is masked, so a credential
// typed or pasted into the wrong place is not shown on screen; once the text is a valid reference it is shown. The
// browser is told not to remember, correct or offer it.
export type SecretFieldProps = Omit<TextFieldProps, 'isMasked' | 'autoComplete' | 'autoCorrect'>;

export function SecretField(props: SecretFieldProps) {
  const text = typeof props.value === 'string' ? props.value : '';
  const valid = isSecretRef(text);
  return <TextField {...props} isMasked={text !== '' && !valid} autoComplete="off" autoCorrect={false} />;
}
