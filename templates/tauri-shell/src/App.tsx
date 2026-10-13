import { Button } from '@moabualruz/rice-ui-web';
import { useState, useSyncExternalStore } from 'react';
import product from '../product.config.json';
import { session, signIn, signOut } from './auth';

export function App() {
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('No server access is enabled by default.');
  const [light, setLight] = useState(false);
  const authenticated = snapshot.state === 'authenticated';
  const configured = product.server.enabled && product.oidc.enabled;

  async function authenticate() {
    setPending(true);
    try {
      if (authenticated) await signOut();
      else await signIn();
      setNotice(authenticated ? 'Signed out. The local credential was cleared.' : 'Signed in. Product data is not loaded by this template.');
    } catch {
      setNotice('Authentication or secure storage is unavailable. No cached product data is displayed.');
    } finally {
      setPending(false);
    }
  }

  function toggleMode() {
    document.documentElement.dataset.mode = light ? 'dark' : 'light';
    setLight(!light);
  }

  return (
    <main>
      <h1>{product.name}</h1>
      <p>Vendor this shell, configure your product, then add its own screens and API types.</p>
      <p role="status">{notice}</p>
      <p>Session: {snapshot.state}</p>
      <div className="actions">
        <Button disabled={pending || (!authenticated && !configured)} onClick={() => void authenticate()}>
          {pending ? 'Please wait' : authenticated ? 'Sign out' : 'Sign in with system browser'}
        </Button>
        <Button onClick={toggleMode}>{light ? 'Use dark mode' : 'Use light mode'}</Button>
      </div>
    </main>
  );
}
