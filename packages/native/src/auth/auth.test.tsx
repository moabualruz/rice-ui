import type { AuthLayoutProps, AuthNoticeProps, IdentityProviderListProps, LocaleSwitcherProps, LoginFormProps, UserProfileFormProps } from '@moabualruz/rice-ui-core/contracts';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { AccessibilityInfo, Dimensions, Linking, StyleSheet, Text } from 'react-native';

import { I18nProvider } from '../I18nProvider';
import { AuthLayout, AuthNotice, IdentityProviderList, LocaleSwitcher, LoginForm, type UserProfileForm } from './index';

// The native authentication renderers (docs/auth.md): the in-app sign-in entry, profile and notice screens.

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [
  Equal<ComponentProps<typeof AuthLayout>, AuthLayoutProps>,
  Equal<ComponentProps<typeof LoginForm>, LoginFormProps>,
  Equal<ComponentProps<typeof IdentityProviderList>, IdentityProviderListProps>,
  Equal<ComponentProps<typeof LocaleSwitcher>, LocaleSwitcherProps>,
  Equal<ComponentProps<typeof UserProfileForm>, UserProfileFormProps>,
  Equal<ComponentProps<typeof AuthNotice>, AuthNoticeProps>,
] = [true, true, true, true, true, true];

let open: jest.SpyInstance;
beforeEach(() => {
  open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  open.mockClear();
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

const directionOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).direction;

test('the auth renderers take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});

describe('AuthLayout', () => {
  test('a new save announces the same result again but a rerender is silent', async () => {
    const layout = (text: string) => (
      <AuthLayout title="Profile" message={{ tone: 'info', text }}>
        <Text>Fields</Text>
      </AuthLayout>
    );
    const { rerender } = await render(layout(''));
    for (const text of ['Saving', 'Saved.', 'Saved.', 'Saving', 'Saved.']) await rerender(layout(text));
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(4);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Saved.');
  });

  test('a header title, the realm name, an assertive error message, the attempted username and the slots', async () => {
    const restart = jest.fn();
    await render(
      <AuthLayout
        title="Sign in"
        realmName="Rice"
        message={{ tone: 'error', text: 'Invalid username or password.' }}
        attemptedUsername={{ username: 'ada', restart: { label: 'Restart login', onPress: restart } }}
        header={<Text>header slot</Text>}
        footer={<Text>footer slot</Text>}
      >
        <Text>content</Text>
      </AuthLayout>,
    );
    expect(screen.getByRole('header', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('Rice')).toBeTruthy();
    const message = screen.getByText('Invalid username or password.');
    expect(message.props.accessibilityLiveRegion).toBe('assertive');
    expect(message.props.role).toBe('alert');
    expect(screen.getByText('Signing in as ada')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Restart login' }));
    expect(restart).toHaveBeenCalled();
    for (const text of ['header slot', 'content', 'footer slot']) expect(screen.getByText(text)).toBeTruthy();
    expect(directionOf('auth-layout')).toBe('inherit');
  });

  test('an info message is polite, and the optional parts stay out', async () => {
    await render(
      <AuthLayout title="Profile" message={{ tone: 'info', text: 'Saved.' }} labels={{ signingInAs: 'As {username}' }} testID="layout">
        <Text>body</Text>
      </AuthLayout>,
    );
    expect(screen.getByText('Saved.').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.queryByTestId('auth-layout-realm')).toBeNull();
    expect(screen.queryByTestId('auth-layout-username')).toBeNull();
    expect(screen.queryByTestId('auth-layout-header')).toBeNull();
    expect(screen.getByTestId('layout')).toBeTruthy();
  });

  test('inside an Arabic provider it lays out right to left and speaks the catalog', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'authLayout.signingInAs': 'تسجيل الدخول باسم {username}' }}>
        <AuthLayout title="تسجيل الدخول" attemptedUsername={{ username: 'ada', restart: { label: 'إعادة', href: 'https://id.example.invalid/restart' } }}>
          <Text>x</Text>
        </AuthLayout>
      </I18nProvider>,
    );
    expect(directionOf('auth-layout')).toBe('rtl');
    expect(screen.getByText('تسجيل الدخول باسم ada')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'إعادة' }));
    expect(open).toHaveBeenCalledWith('https://id.example.invalid/restart');
  });
});

describe('LoginForm', () => {
  test('the password stays masked on one line with enlarged system text', async () => {
    const size = (fontScale: number) => ({ window: { width: 390, height: 844, scale: 3, fontScale }, screen: { width: 390, height: 844, scale: 3, fontScale } });
    await act(() => Dimensions.set(size(1.3)));
    await render(<LoginForm identifier="usernameOrEmail" password onSubmit={() => {}} />);
    expect(screen.getByLabelText('Password').props).toMatchObject({ secureTextEntry: true, multiline: false });
    await act(() => Dimensions.set(size(1)));
  });

  test('submits the identifier, password and remember me; the form target is ignored', async () => {
    const onSubmit = jest.fn();
    await render(<LoginForm identifier="usernameOrEmail" password rememberMe formAction="https://id.example.invalid/login" hiddenFields={{ a: 'b' }} onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByLabelText('Username or email'), 'ada');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret-value');
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Remember me' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(onSubmit).toHaveBeenCalledWith({ username: 'ada', password: 'secret-value', rememberMe: true });
  });

  test('identifier none hides the field and submits the default username; no password, no remember me', async () => {
    const onSubmit = jest.fn();
    await render(<LoginForm identifier="none" password={false} defaultUsername="ada" onSubmit={onSubmit} />);
    expect(screen.queryByLabelText('Username')).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(onSubmit).toHaveBeenCalledWith({ username: 'ada', password: '', rememberMe: false });
  });

  test('email identifier, a checked remember me, field errors, the reset action and a busy submit', async () => {
    const onSubmit = jest.fn();
    await render(
      <LoginForm
        identifier="email"
        password
        rememberMe="checked"
        errors={{ username: 'Unknown email.' }}
        resetPassword={{ label: 'Forgot password?', href: 'https://id.example.invalid/reset', name: 'ignored', value: 'x' }}
        isPending
        onSubmit={onSubmit}
      />,
    );
    const email = screen.getByLabelText('Email');
    expect(email.props.keyboardType).toBe('email-address');
    expect(email.props.accessibilityHint).toBe('Error: Unknown email.');
    expect(screen.getByRole('checkbox', { name: 'Remember me' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('link', { name: 'Forgot password?' }));
    expect(open).toHaveBeenCalledWith('https://id.example.invalid/reset');
    const submit = screen.getByRole('button', { name: 'Signing in' });
    expect(submit.props.accessibilityState.busy).toBe(true);
    await fireEvent.press(submit);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('labels override the words and the catalog; Arabic lays out right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'loginForm.username': 'اسم المستخدم', 'loginForm.submit': 'دخول' }}>
        <LoginForm identifier="username" password={false} labels={{ submit: 'Go' }} />
      </I18nProvider>,
    );
    expect(screen.getByLabelText('اسم المستخدم')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go' })).toBeTruthy();
    expect(directionOf('login-form')).toBe('rtl');
  });
});

describe('IdentityProviderList', () => {
  const providers = [
    { alias: 'github', displayName: 'GitHub' },
    { alias: 'corp', displayName: 'Corporate SSO', href: 'https://id.example.invalid/broker/corp' },
  ];

  test('text-named buttons with an accessible name; onSelect without href, Linking with href', async () => {
    const onSelect = jest.fn();
    await render(<IdentityProviderList providers={providers} onSelect={onSelect} />);
    expect(screen.getByRole('header', { name: 'Or sign in with' })).toBeTruthy();
    expect(screen.getByText('GitHub')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in with GitHub' }));
    expect(onSelect).toHaveBeenCalledWith('github');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in with Corporate SSO' }));
    expect(open).toHaveBeenCalledWith('https://id.example.invalid/broker/corp');
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  test('an empty list renders nothing and a disabled list blocks presses', async () => {
    const { rerender } = await render(<IdentityProviderList providers={[]} />);
    expect(screen.queryByTestId('identity-providers')).toBeNull();
    const onSelect = jest.fn();
    await rerender(<IdentityProviderList providers={providers} onSelect={onSelect} isDisabled />);
    expect(screen.getByRole('button', { name: 'Sign in with GitHub' }).props.accessibilityState.disabled).toBe(true);
  });

  test('inside an Arabic provider the catalog names the buttons and the list is right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'identityProviders.heading': 'أو سجّل الدخول عبر', 'identityProviders.continueWith': 'الدخول عبر {provider}' }}>
        <IdentityProviderList providers={providers} />
      </I18nProvider>,
    );
    expect(screen.getByRole('header', { name: 'أو سجّل الدخول عبر' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'الدخول عبر GitHub' })).toBeTruthy();
    expect(directionOf('identity-providers')).toBe('rtl');
  });
});

describe('LocaleSwitcher', () => {
  const locales = [
    { tag: 'en', label: 'English' },
    { tag: 'de', label: 'Deutsch' },
    { tag: 'ar', label: 'العربية', href: 'https://id.example.invalid/?kc_locale=ar' },
  ];
  // The sheet hands focus back to the trigger on a timer; flush it before the spies are restored.
  beforeEach(() => jest.useFakeTimers());
  afterEach(async () => {
    await act(() => jest.runAllTimers());
    jest.useRealTimers();
  });

  test('the Select sheet: onSelect without href, Linking with href', async () => {
    const onSelect = jest.fn();
    await render(<LocaleSwitcher locales={locales} current="en" onSelect={onSelect} />);
    const trigger = screen.getByRole('button', { name: 'Language, English' });
    await fireEvent.press(trigger);
    await fireEvent.press(screen.getByRole('radio', { name: 'Deutsch' }));
    expect(onSelect).toHaveBeenCalledWith('de');
    await fireEvent.press(screen.getByRole('button', { name: 'Language, English' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'العربية' }));
    expect(open).toHaveBeenCalledWith('https://id.example.invalid/?kc_locale=ar');
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  test('a single locale renders nothing; a label override names the trigger', async () => {
    const { rerender } = await render(<LocaleSwitcher locales={[locales[0] as (typeof locales)[0]]} current="en" />);
    expect(screen.queryByTestId('locale-switcher')).toBeNull();
    await rerender(<LocaleSwitcher locales={locales} current="de" labels={{ label: 'Sprache' }} />);
    expect(screen.getByRole('button', { name: 'Sprache, Deutsch' })).toBeTruthy();
  });
});

describe('AuthNotice', () => {
  test('paragraphs as text, an items list, children and actions (onPress and href)', async () => {
    const proceed = jest.fn();
    await render(
      <AuthNotice
        tone="warning"
        paragraphs={['You need to verify your email.\nCheck your inbox.', '<b>not markup</b>']}
        items={['Verify email', 'Update password']}
        actions={[
          { label: 'Continue', onPress: proceed, variant: 'primary', name: 'ignored' },
          { label: 'Back to app', href: 'https://app.example.invalid/', variant: 'secondary' },
          { label: 'Help', href: 'https://app.example.invalid/help', variant: 'link' },
        ]}
        formAction="https://id.example.invalid/x"
      >
        <Text>extra</Text>
      </AuthNotice>,
    );
    expect(screen.getByText('You need to verify your email.\nCheck your inbox.')).toBeTruthy();
    expect(screen.getByText('<b>not markup</b>')).toBeTruthy();
    expect(screen.getByTestId('auth-notice-items').props.role).toBe('list');
    expect(screen.getByText('Update password')).toBeTruthy();
    expect(screen.getByText('extra')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(proceed).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to app' }));
    expect(open).toHaveBeenCalledWith('https://app.example.invalid/');
    await fireEvent.press(screen.getByRole('link', { name: 'Help' }));
    expect(open).toHaveBeenCalledWith('https://app.example.invalid/help');
  });

  test('without tone, items or actions only the paragraphs show; Arabic is right to left', async () => {
    await render(
      <I18nProvider locale="ar">
        <AuthNotice paragraphs={['تم تسجيل الخروج.']} actions={[{ label: 'noop' }]} />
      </I18nProvider>,
    );
    expect(screen.getByText('تم تسجيل الخروج.')).toBeTruthy();
    expect(screen.queryByTestId('auth-notice-items')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'noop' }));
    expect(open).not.toHaveBeenCalled();
    expect(directionOf('auth-notice')).toBe('rtl');
  });
});
