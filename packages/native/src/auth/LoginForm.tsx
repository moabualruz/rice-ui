import { defaultLoginFormLabels, type LoginFormProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '../Button.tsx';
import { Checkbox } from '../forms/Checkbox.tsx';
import { TextField } from '../forms/TextField.tsx';
import { useTheme } from '../theme.tsx';
import { AuthActionControl } from './actions.tsx';

// LoginForm is the native renderer of the shared LoginForm contract (docs/auth.md). On native it is the in-app sign-in
// entry: an optional identifier (labelled by `identifier`, hidden for `none`), an optional masked password, Remember me,
// the Forgot password action and the submit, which calls `onSubmit` with `{ username, password, rememberMe }`. A pending
// form shows the busy submit and ignores a second press. Native never posts to Keycloak: `formAction` and `hiddenFields`
// are accepted and ignored.

export type { LoginFormLabels, LoginFormProps, LoginFormValues, LoginIdentifier } from '@moabualruz/rice-ui-core/contracts';
export { defaultLoginFormLabels };

export function LoginForm(props: LoginFormProps) {
  const t = useTheme();
  const l = useLabels('loginForm', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const { identifier, isPending } = props;
  const [username, setUsername] = useState(props.defaultUsername ?? '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(props.rememberMe === 'checked');
  const submit = () => !isPending && props.onSubmit?.({ username, password: props.password ? password : '', rememberMe: props.rememberMe ? rememberMe : false });
  return (
    <View testID={props.testID ?? 'login-form'} style={{ direction, gap: t.sp5 }}>
      {identifier === 'none' ? null : (
        <TextField
          label={l[identifier]}
          value={username}
          onChange={setUsername}
          error={props.errors?.username}
          inputMode={identifier === 'email' ? 'email' : 'text'}
          autoComplete={identifier === 'email' ? 'email' : 'username'}
          autoCapitalize="none"
          autoCorrect={false}
          testID="login-username"
        />
      )}
      {props.password ? (
        <TextField
          label={l.password}
          value={password}
          onChange={setPassword}
          error={props.errors?.password}
          isMasked
          autoCapitalize="none"
          autoCorrect={false}
          testID="login-password"
        />
      ) : null}
      {props.rememberMe ? <Checkbox label={l.rememberMe} isSelected={rememberMe} onChange={setRememberMe} /> : null}
      {props.resetPassword ? (
        <View style={{ alignItems: 'flex-start' }}>
          <AuthActionControl action={{ variant: 'link', ...props.resetPassword }} />
        </View>
      ) : null}
      <Button variant="primary" isPending={isPending} onPress={submit} testID="login-submit">
        {isPending ? l.submitting : l.submit}
      </Button>
    </View>
  );
}
