import { passwordPolicyChecks } from '@moabualruz/rice-ui-core/auth';
import { defaultPasswordUpdateFormLabels, type PasswordUpdateFormProps } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useId, useState } from 'react';

import { Checkbox } from '../forms/Checkbox';
import { PasswordField } from '../forms/PasswordField';
import { AuthForm, PolicyHints } from './shared';

// PasswordUpdateForm is a new password with its confirmation and the realm policy hints (Keycloak login-update-password
// and the reset flow; web only, a native app redirects with kc_action=UPDATE_PASSWORD). The hints say Met or Not met in
// words while the person types and are tied to the new password field. A mismatch is shown on leaving the confirmation
// and stops the primary submit; the server still decides the policy. Posted names: `password-new`, `password-confirm`
// and `logout-sessions` (`on`); an app-initiated action's Cancel is an action named `cancel-aia`.

export type { PasswordUpdateFormLabels, PasswordUpdateFormProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultPasswordUpdateFormLabels };

export function PasswordUpdateForm({
  policy,
  identity,
  errors,
  logoutOtherSessions,
  actions,
  isPending,
  onSubmit,
  formAction,
  hiddenFields,
  labels,
  testID,
}: PasswordUpdateFormProps) {
  const l = useLabels('passwordUpdateForm', labels);
  const field = useLabels('field');
  const hintsId = useId();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [logout, setLogout] = useState(logoutOtherSessions === 'checked');
  const checks = passwordPolicyChecks(policy, password, identity);
  const confirmError = errors?.passwordConfirm ?? (mismatch ? l.mismatch : undefined);
  const matches = () => password === confirm;
  return (
    <AuthForm
      formAction={formAction}
      hiddenFields={hiddenFields}
      isPending={isPending}
      submit={{ label: l.submit, pending: l.submitting }}
      actions={actions}
      check={() => {
        setMismatch(!matches());
        return matches();
      }}
      onSubmit={() => onSubmit?.({ password, logoutOtherSessions: logout })}
      testID={testID}
    >
      <PasswordField
        label={l.newPassword}
        name="password-new"
        purpose="new-password"
        value={password}
        onChange={setPassword}
        isRequired
        labels={{ required: field.required }}
        aria-describedby={checks.length ? hintsId : undefined}
        isInvalid={errors?.password ? true : undefined}
        errorMessage={errors?.password}
      />
      <PolicyHints id={hintsId} checks={checks} labels={l} />
      <PasswordField
        label={l.confirmPassword}
        name="password-confirm"
        purpose="new-password"
        value={confirm}
        onChange={(value) => {
          setConfirm(value);
          if (mismatch && value === password) setMismatch(false);
        }}
        onBlur={() => setMismatch(confirm !== '' && !matches())}
        isRequired
        labels={{ required: field.required }}
        isInvalid={confirmError ? true : undefined}
        errorMessage={confirmError}
      />
      {logoutOtherSessions ? (
        <Checkbox name="logout-sessions" value="on" isSelected={logout} onChange={setLogout}>
          {l.logoutOtherSessions}
        </Checkbox>
      ) : null}
    </AuthForm>
  );
}
