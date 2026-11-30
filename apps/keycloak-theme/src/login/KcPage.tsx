import '@moabualruz/rice-ui-tokens/themes.css';
import '@moabualruz/rice-ui-web/stylex.css';
import { Button, Checkbox, Form, PasswordField, TextField, ThemeRoot } from '@moabualruz/rice-ui-web';
import DefaultPage from 'keycloakify/login/DefaultPage';
import Template from 'keycloakify/login/Template';
import UserProfileFormFields from 'keycloakify/login/UserProfileFormFields';
import { useI18n } from './i18n';
import type { KcContext } from './KcContext';

export default function KcPage({ kcContext }: { kcContext: KcContext }) {
  const { i18n } = useI18n({ kcContext });
  if (kcContext.pageId === 'login.ftl') {
    const { realm, url, login } = kcContext;
    return (
      <ThemeRoot theme="observatory" mode="light" paint>
        <main>
          <h1>{i18n.msgStr('loginAccountTitle')}</h1>
          <Form action={url.loginAction} method="post">
            <TextField
              name="username"
              label={realm.loginWithEmailAllowed ? i18n.msgStr('usernameOrEmail') : i18n.msgStr('username')}
              defaultValue={login.username ?? ''}
              autoComplete="username"
            />
            <PasswordField name="password" label={i18n.msgStr('password')} />
            {realm.rememberMe ? (
              <Checkbox name="rememberMe" value="on">
                {i18n.msgStr('rememberMe')}
              </Checkbox>
            ) : null}
            <Button type="submit" variant="primary">
              {i18n.msgStr('doLogIn')}
            </Button>
          </Form>
        </main>
      </ThemeRoot>
    );
  }
  return <DefaultPage kcContext={kcContext} i18n={i18n} classes={{}} Template={Template} doUseDefaultCss UserProfileFormFields={UserProfileFormFields} doMakeUserConfirmPassword />;
}
