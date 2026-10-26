import { act, cleanup, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { NativeScreenBoundary } from './App';

let mockFederationLoaded = false;
let mockResolveFederation: (() => void) | undefined;
const mockFederationSuspension = new Promise<void>((resolve) => {
  mockResolveFederation = resolve;
});

function FederationCatalog() {
  if (!mockFederationLoaded) throw mockFederationSuspension;
  return <Text>Federation catalog loaded</Text>;
}

afterEach(() => {
  cleanup();
  mockFederationLoaded = false;
});

test('the native screen boundary shows its loading fallback while the linked-context catalog suspends', async () => {
  await render(
    <NativeScreenBoundary>
      <FederationCatalog />
    </NativeScreenBoundary>,
  );
  expect(screen.getByRole('progressbar')).toHaveTextContent('Loading screen');

  mockFederationLoaded = true;
  await act(async () => {
    mockResolveFederation?.();
    await mockFederationSuspension;
  });
  expect(screen.getByText('Federation catalog loaded')).toBeOnTheScreen();
});
