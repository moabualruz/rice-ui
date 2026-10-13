import { useSessionSnapshot } from '@moabualruz/rice-ui-core';
import { Button, useTheme } from '@moabualruz/rice-ui-native';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { session, sessionReady, signIn, signOut } from './auth';

export function AuthScreen() {
  const theme = useTheme();
  const snapshot = useSessionSnapshot(session);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Preparing secure session.');
  useEffect(() => {
    let active = true;
    void sessionReady.then(
      () => {
        if (active) {
          setReady(true);
          setMessage('Sign in with your product identity provider.');
        }
      },
      () => {
        if (active) setMessage('Secure storage is unavailable. Restart the app to retry.');
      },
    );
    return () => {
      active = false;
    };
  }, []);
  async function authenticate() {
    setBusy(true);
    try {
      setMessage((await signIn()) ? 'Signed in.' : 'Sign-in cancelled.');
    } catch {
      setMessage('Sign-in failed. Check your product configuration and try again.');
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      await signOut();
      setMessage('Signed out on this device.');
    } catch {
      setMessage('Secure storage could not be cleared. Restart the app before signing in.');
      setReady(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: theme.sp4 }}>
      <Text testID="session-state" style={{ color: theme.fg2 }}>{`Session: ${snapshot.state}`}</Text>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.fg }}>
        {message}
      </Text>
      {snapshot.state === 'authenticated' ? (
        <Button testID="sign-out" disabled={busy} onPress={() => void logout()}>
          Sign out
        </Button>
      ) : (
        <Button testID="sign-in" variant="primary" disabled={!ready || busy} accessibilityState={{ busy }} onPress={() => void authenticate()}>
          {busy ? 'Signing in' : 'Sign in'}
        </Button>
      )}
    </View>
  );
}
