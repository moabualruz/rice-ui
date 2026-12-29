import { AccountError, type AccountProfile, type AuthRealmSettings, createAccountClient, keycloakText, signInEntryView, useRealmSettings } from '@moabualruz/rice-ui-core/auth';
import type { AuthMessage } from '@moabualruz/rice-ui-core/contracts';
import { AuthLayout, AuthNotice, Button, defaultUserProfileFormLabels, IdentityProviderList, LocaleSwitcher, LoginForm, UserProfileForm } from '@moabualruz/rice-ui-web';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import product from '../product.config.json';
import { connection, type KeycloakIntent, session, signIn, signOut, trustedAccountUrl } from './auth';
import { boundedFetch, type Connection } from './product';

// The embedded screens of docs/auth.md: the sign-in entry built from the realm settings, the profile on the Account
// REST API and sign-out. Every button that needs a credential opens Keycloak in the system browser through signIn.
// Messages are plain words; a failure names its code, never a response body or a token.

const configured = connection();
const realmOptions = configured
  ? { issuer: configured.issuer, fetch: boundedFetch(configured), ...(configured.loginSettingsUrl ? { loginSettings: configured.loginSettingsUrl } : {}) }
  : null;

function codeOf(error: unknown, fallback: string): string {
  return error instanceof AccountError ? error.code : error instanceof Error && /^[a-z][a-z0-9-]*$/.test(error.message) ? error.message : fallback;
}

export function App() {
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const realm = useRealmSettings(realmOptions);
  const logoutGeneration = useRef(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<AuthMessage | null>(null);
  const [locale, setLocale] = useState<string | undefined>(undefined);
  const [light, setLight] = useState(false);
  const authenticated = snapshot.state === 'authenticated';
  const view = realm.settings ? signInEntryView(realm.settings) : null;
  const currentLocale = locale ?? realm.settings?.locales?.defaultTag ?? view?.locales[0]?.tag;

  async function run(intent: KeycloakIntent) {
    const generation = logoutGeneration.current;
    setPending(true);
    try {
      await signIn(intent, currentLocale);
      if (generation !== logoutGeneration.current) return;
      setMessage(
        intent.kind === 'action'
          ? { tone: 'success', text: 'Done. Your session was renewed.' }
          : { tone: 'success', text: 'Signed in. Product data is not loaded by this template.' },
      );
    } catch (error) {
      if (generation !== logoutGeneration.current) return;
      setMessage({ tone: 'error', text: `Sign-in did not finish (${codeOf(error, 'product-login')}). No cached product data is displayed.` });
    } finally {
      if (generation === logoutGeneration.current) setPending(false);
    }
  }

  async function logout() {
    logoutGeneration.current++;
    setPending(true);
    try {
      await signOut();
      setMessage({ tone: 'info', text: 'Signed out. The local credential was cleared.' });
    } catch {
      setMessage({ tone: 'error', text: 'Secure storage is unavailable (session-storage). No cached product data is displayed.' });
    } finally {
      setPending(false);
    }
  }

  function toggleMode() {
    document.documentElement.dataset.mode = light ? 'dark' : 'light';
    setLight(!light);
  }

  // A realm that could not be read still signs in: the hosted page offers every part this screen hides.
  const realmNotice: AuthMessage | null = !configured
    ? { tone: 'info', text: 'No server access is enabled by default. Configure product.config.json to sign in.' }
    : realm.loading
      ? { tone: 'info', text: 'Loading sign-in options.' }
      : realm.error
        ? { tone: 'warning', text: `Sign-in options are unavailable (${realm.error}). Sign in still opens your identity provider.` }
        : null;
  const shown = message?.text ? message : realmNotice;

  return (
    <AuthLayout
      title={authenticated ? 'Your profile' : (view?.title ?? product.name)}
      realmName={product.name}
      {...(shown ? { message: shown } : {})}
      header={
        <>
          {!authenticated && view && currentLocale ? <LocaleSwitcher locales={view.locales} current={currentLocale} onSelect={setLocale} /> : null}
          <Button onClick={toggleMode}>{light ? 'Use dark mode' : 'Use light mode'}</Button>
        </>
      }
      footer={
        !authenticated && configured && view?.register ? (
          <AuthNotice paragraphs={['New here?']} actions={[{ label: 'Create an account', variant: 'link', testID: 'register', onPress: () => void run({ kind: 'register' }) }]} />
        ) : (
          <p>Session: {snapshot.state}</p>
        )
      }
    >
      {authenticated && configured ? (
        <Profile
          key={snapshot.epoch}
          epoch={snapshot.epoch}
          current={configured}
          settings={realm.settings}
          locale={currentLocale}
          busy={pending}
          notify={setMessage}
          onChangePassword={() => void run({ kind: 'action', action: 'UPDATE_PASSWORD' })}
          onSignOut={() => void logout()}
        />
      ) : authenticated ? (
        <AuthNotice paragraphs={[]} actions={[{ label: 'Sign out', testID: 'sign-out', onPress: () => void logout() }]} />
      ) : configured ? (
        <>
          <LoginForm
            identifier="none"
            password={false}
            isPending={pending}
            onSubmit={() => void run({ kind: 'sign-in' })}
            testID="sign-in"
            {...(view?.resetPassword ? { resetPassword: { label: 'Forgot password?', testID: 'reset-password', onPress: () => void run({ kind: 'reset-password' }) } } : {})}
          />
          <IdentityProviderList
            providers={(view?.identityProviders ?? []).map((provider) => ({ alias: provider.alias, displayName: keycloakText(provider.displayName) || provider.alias }))}
            isDisabled={pending}
            onSelect={(alias) => void run({ kind: 'identity-provider', alias })}
          />
        </>
      ) : (
        <p>Vendor this shell, configure your product, then add its own screens and API types.</p>
      )}
    </AuthLayout>
  );
}

function Profile(props: {
  epoch: number;
  current: Connection;
  settings: AuthRealmSettings | null;
  locale?: string;
  busy: boolean;
  notify: (message: AuthMessage) => void;
  onChangePassword: () => void;
  onSignOut: () => void;
}) {
  const { notify, current } = props;
  const accountUrl = trustedAccountUrl(props.settings?.accountUrl, current);
  const client = useMemo(() => {
    if (!accountUrl) return null;
    try {
      return createAccountClient({ accountUrl, getToken: () => session.getToken(), fetch: boundedFetch(current), ...(props.locale ? { locale: props.locale } : {}) });
    } catch {
      return null;
    }
  }, [accountUrl, current, props.locale]);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [values, setValues] = useState<Record<string, string[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(client ? null : 'account-unavailable');
  const [saving, setSaving] = useState(false);
  const submitted = useRef(false);

  useEffect(() => {
    if (!client) {
      setProblem('account-unavailable');
      return;
    }
    let active = true;
    setProblem(null);
    client.getProfile().then(
      (loaded) => {
        if (!active) return;
        setProfile(loaded);
        setValues(loaded.values);
      },
      (error: unknown) => {
        if (active) setProblem(codeOf(error, 'account-unavailable'));
      },
    );
    return () => {
      active = false;
    };
  }, [client]);

  async function save(attributes: Record<string, string[]>) {
    if (!client || props.epoch !== session.getSnapshot().epoch) return;
    setSaving(true);
    submitted.current = true;
    notify({ tone: 'info', text: defaultUserProfileFormLabels.submitting });
    setErrors({});
    try {
      await client.updateProfile(attributes);
      if (!submitted.current || props.epoch !== session.getSnapshot().epoch) return;
      notify({ tone: 'success', text: 'Profile saved.' });
    } catch (error) {
      if (!submitted.current || props.epoch !== session.getSnapshot().epoch) return;
      const code = codeOf(error, 'account-unavailable');
      const fieldErrors = error instanceof AccountError ? error.fieldErrors : [];
      setErrors(Object.fromEntries(fieldErrors.filter((item) => item.field).map((item) => [item.field, `Not accepted (${item.messageKey}).`])));
      const general = fieldErrors.filter((item) => !item.field).map((item) => item.messageKey);
      notify({ tone: 'error', text: `The profile was not saved (${[code, ...general].join(', ')}).` });
    } finally {
      if (props.epoch === session.getSnapshot().epoch) setSaving(false);
    }
  }

  const actions = [
    { label: 'Change password', testID: 'change-password', onPress: props.onChangePassword },
    { label: 'Sign out', testID: 'sign-out', onPress: props.onSignOut },
  ];
  return (
    <>
      {profile ? (
        <UserProfileForm
          fields={profile.fields}
          values={values}
          onChange={(next) => {
            setValues(next);
            if (submitted.current) {
              submitted.current = false;
              setErrors({});
              notify({ tone: 'info', text: '' });
            }
          }}
          errors={errors}
          isPending={saving || props.busy}
          onSubmit={(submitted) => void save(submitted.attributes)}
          testID="profile-form"
        />
      ) : (
        <AuthNotice tone={problem ? 'warning' : 'info'} paragraphs={[problem ? `Your profile is unavailable (${problem}).` : 'Loading your profile.']} testID="profile-status" />
      )}
      <AuthNotice paragraphs={[]} actions={actions} testID="account-actions" />
    </>
  );
}
