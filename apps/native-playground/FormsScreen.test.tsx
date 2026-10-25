import { ThemeProvider } from '@moabualruz/rice-ui-native';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FormsScreen } from './FormsScreen';

const app = () => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ThemeProvider reduceMotion>
      <FormsScreen />
    </ThemeProvider>
  </SafeAreaProvider>
);

afterEach(() => {
  cleanup();
  jest.clearAllTimers();
});

test('the probe runs both JSON Schema engines and both form libraries with a React Native input', async () => {
  await render(app());
  expect(screen.getByTestId('probe-ajv')).toHaveTextContent('ajv: ok');
  expect(screen.getByTestId('probe-cfworker')).toHaveTextContent('cfworker: ok');
  await fireEvent.changeText(screen.getByLabelText('TanStack name'), 'abc');
  expect(screen.getByTestId('probe-tanstack')).toHaveTextContent(/tanstack value: abc renders: \d+/);
  await fireEvent.changeText(screen.getByLabelText('Hook form name'), 'xyz');
  expect(screen.getByTestId('probe-rhf')).toHaveTextContent(/rhf value: xyz renders: \d+/);
});

test('the controls view reports their state', async () => {
  await render(app());
  await fireEvent.press(screen.getByRole('button', { name: 'Controls' }));
  await fireEvent.changeText(screen.getByLabelText('Display name, required'), 'x');
  expect(screen.getByText('Use at least 2 characters.')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Display name, required'), 'xy');
  await fireEvent.press(screen.getByRole('button', { name: /Report format/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'HTML' }));
  await fireEvent(screen.getByRole('switch', { name: 'Require TLS' }), 'valueChange', true);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Send me a summary' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Local' }));
  expect(screen.getByTestId('controls-state')).toHaveTextContent('state: name=xy format=html tls=on summary=yes profile=local');
});

test('the config and wizard views render the golden fixture', async () => {
  await render(app());
  await fireEvent.press(screen.getByRole('button', { name: 'Config' }));
  expect(screen.getByLabelText('Listen address')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Setup wizard' }));
  expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
  expect(screen.getByTestId('wizard-result')).toHaveTextContent('not finished');
});
