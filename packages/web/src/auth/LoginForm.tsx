import { defaultLoginFormLabels, type LoginFormProps } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useState } from 'react';

import { Checkbox } from '../forms/Checkbox';
import { PasswordField } from '../forms/PasswordField';
import { TextField } from '../forms/TextField';
import { AuthActionView, AuthForm } from './shared';

// LoginForm is the identifier, password and remember-me form of the Keycloak login, username and password pages, and the
// in-app sign-in entry (identifier only, or just the button). Posted names are Keycloak's: `username`, `password` and
// `rememberMe` with the value `on`. Without a formAction it calls onSubmit with the values instead of posting.

export type { LoginFormLabels, LoginFormProps, LoginFormValues, LoginIdentifier } from '@moabualruz/rice-ui-core/contracts';
export { defaultLoginFormLabels };

export function LoginForm({
  identifier,
  password,
  rememberMe,
  defaultUsername,
  errors,
  resetPassword,
  isPending,
  onSubmit,
  formAction,
  hiddenFields,
  labels,
  testID,
}: LoginFormProps) {
  const l = useLabels('loginForm', labels);
  const [username, setUsername] = useState(defaultUsername ?? '');
  const [secret, setSecret] = useState('');
  const [remember, setRemember] = useState(rememberMe === 'checked');
  const usernameLabel = identifier === 'email' ? l.email : identifier === 'usernameOrEmail' ? l.usernameOrEmail : l.username;
  return (
    <AuthForm
      formAction={formAction}
      hiddenFields={hiddenFields}
      isPending={isPending}
      submit={{ label: l.submit, pending: l.submitting }}
      onSubmit={() => onSubmit?.({ username, password: secret, rememberMe: remember })}
      testID={testID}
    >
      {identifier === 'none' ? null : (
        <TextField
          label={usernameLabel}
          name="username"
          value={username}
          onChange={setUsername}
          error={errors?.username}
          inputMode={identifier === 'email' ? 'email' : 'text'}
          autoComplete={identifier === 'email' ? 'email' : 'username'}
          autoCapitalize="none"
          autoCorrect={false}
          testID={testID ? `${testID}-username` : undefined}
        />
      )}
      {password ? (
        <PasswordField
          label={l.password}
          name="password"
          purpose="current-password"
          value={secret}
          onChange={setSecret}
          isInvalid={errors?.password ? true : undefined}
          errorMessage={errors?.password}
        />
      ) : null}
      {resetPassword ? (
        <div>
          <AuthActionView action={{ variant: 'link', ...resetPassword }} />
        </div>
      ) : null}
      {rememberMe ? (
        <Checkbox name="rememberMe" value="on" isSelected={remember} onChange={setRemember}>
          {l.rememberMe}
        </Checkbox>
      ) : null}
    </AuthForm>
  );
}
