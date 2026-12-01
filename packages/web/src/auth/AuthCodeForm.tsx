import { type AuthCodeFormProps, defaultAuthCodeFormLabels } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useState } from 'react';

import { Radio, RadioGroup } from '../forms/RadioGroup';
import { TextField } from '../forms/TextField';
import { AuthForm } from './shared';

// AuthCodeForm is one code field with an optional choice of the credential it belongs to (Keycloak login-otp, recovery
// code input, device verification and login-reset-otp; web only). An OTP gets the numeric keypad and one-time-code
// autofill; a recovery or device code is free text. More than one credential is a radio group posted under
// `credentialFieldName` (default `selectedCredentialId`); a single credential travels as a hidden field. The code field
// posts under `fieldName` and is left out when `fieldName` is absent (the reset OTP page chooses a credential only).

export type { AuthCodeFormLabels, AuthCodeFormProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultAuthCodeFormLabels };

export function AuthCodeForm({
  fieldName,
  kind,
  credentials = [],
  credentialFieldName = 'selectedCredentialId',
  defaultCredentialId,
  error,
  actions,
  isPending,
  onSubmit,
  formAction,
  hiddenFields,
  labels,
  testID,
}: AuthCodeFormProps) {
  const l = useLabels('authCodeForm', labels);
  const field = useLabels('field');
  const [code, setCode] = useState('');
  const [credentialId, setCredentialId] = useState(defaultCredentialId ?? credentials[0]?.id);
  const single = credentials.length === 1 ? credentials[0] : undefined;
  return (
    <AuthForm
      formAction={formAction}
      hiddenFields={hiddenFields}
      isPending={isPending}
      submit={{ label: l.submit, pending: l.submitting }}
      actions={actions}
      onSubmit={() => onSubmit?.({ code, ...(credentialId === undefined ? {} : { credentialId }) })}
      testID={testID}
    >
      {single ? <input type="hidden" name={credentialFieldName} value={single.id} /> : null}
      {credentials.length > 1 ? (
        <RadioGroup
          label={l.credential}
          name={credentialFieldName}
          value={credentialId ?? null}
          onChange={setCredentialId}
          labels={{ required: field.required }}
          isInvalid={!fieldName && error ? true : undefined}
          errorMessage={fieldName ? undefined : error}
        >
          {credentials.map((credential) => (
            <Radio key={credential.id} value={credential.id}>
              {credential.label}
            </Radio>
          ))}
        </RadioGroup>
      ) : null}
      {fieldName ? (
        <TextField
          label={l.code}
          name={fieldName}
          value={code}
          onChange={setCode}
          error={error}
          isRequired
          inputMode={kind === 'otp' ? 'numeric' : 'text'}
          autoComplete={kind === 'otp' ? 'one-time-code' : 'off'}
          autoCapitalize="none"
          autoCorrect={false}
          testID={testID ? `${testID}-code` : undefined}
        />
      ) : null}
    </AuthForm>
  );
}
