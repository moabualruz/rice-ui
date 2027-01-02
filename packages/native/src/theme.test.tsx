import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { DensityScope, ThemeProvider, useReduceMotion, useTheme } from './theme';

function Probe() {
  const theme = useTheme();
  const reduce = useReduceMotion();
  return <Text testID="probe">{`${theme.durFast}|${theme.durBase}|${theme.durDrawer}|${reduce}`}</Text>;
}

afterEach(() => jest.restoreAllMocks());

test('durations come from the shared tokens when motion is not reduced', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('probe')).toHaveTextContent('150|200|260|false');
});

test('the system reduce-motion setting zeroes the durations and useReduceMotion reports it', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await render(
    <ThemeProvider theme="terminal" mode="light">
      <Probe />
    </ThemeProvider>,
  );
  await act(async () => {});
  expect(screen.getByTestId('probe')).toHaveTextContent('0|0|0|true');
});

test('a change of the system setting is followed live, and unsubscribed on unmount', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  let listener: ((on: boolean) => void) | undefined;
  const remove = jest.fn();
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, handler: (on: boolean) => void) => {
    expect(name).toBe('reduceMotionChanged');
    listener = handler;
    return { remove };
  }) as never);
  const view = await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('probe')).toHaveTextContent('150|200|260|false');
  await act(async () => listener?.(true));
  expect(screen.getByTestId('probe')).toHaveTextContent('0|0|0|true');
  await act(async () => listener?.(false));
  expect(screen.getByTestId('probe')).toHaveTextContent('150|200|260|false');
  await view.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

test('the reduceMotion prop overrides the system setting', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  await render(
    <ThemeProvider reduceMotion>
      <Probe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('probe')).toHaveTextContent('0|0|0|true');
});

test('a component outside any provider sees the default theme and no reduced motion', async () => {
  await render(<Probe />);
  expect(screen.getByTestId('probe')).toHaveTextContent('150|200|260|false');
});

function SizeProbe() {
  const theme = useTheme();
  return <Text testID="size">{`${theme.controlMd}|${theme.targetMin}|${theme.rAction}|${theme.accent}`}</Text>;
}

test('a nested density scope keeps brand controls and native touch floors', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const brand = { name: 'probe', scales: {}, themes: {}, densities: { compact: { controlMd: 48, targetMin: '3.5rem' } } };
  await render(
    <ThemeProvider brand={brand}>
      <DensityScope density="compact">
        <SizeProbe />
      </DensityScope>
    </ThemeProvider>,
  );
  expect(screen.getByTestId('size')).toHaveTextContent(/^48\|56\|/);
});

test('density and a brand re-theme the tree at runtime, in resolver order', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const brand = { name: 'probe', scales: { rAction: 8 }, themes: { observatory: { light: { accent: '#4255ff' } } }, densities: { comfortable: { controlMd: 58 } } } as const;
  const view = await render(
    <ThemeProvider mode="light">
      <SizeProbe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('size')).toHaveTextContent(/^44\|44\|7\|rgba\(/);
  await view.rerender(
    <ThemeProvider mode="light" density="compact">
      <SizeProbe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('size')).toHaveTextContent(/^34\|44\|7\|/); // the web compact floor (24) never reaches native
  await view.rerender(
    <ThemeProvider mode="light" brand={brand}>
      <SizeProbe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('size')).toHaveTextContent('58|44|8|#4255ff');
});

test('the native target floor follows the platform: 44 on iOS, 48 on Android, in every density', async () => {
  const { Platform } = require('react-native');
  const seen: number[] = [];
  function Probe() {
    seen.push(useTheme().targetMin);
    return null;
  }
  const original = Platform.OS;
  try {
    for (const os of ['ios', 'android'] as const) {
      Platform.OS = os;
      for (const density of ['comfortable', 'compact'] as const)
        await render(
          <ThemeProvider density={density}>
            <Probe />
          </ThemeProvider>,
        );
    }
  } finally {
    Platform.OS = original;
  }
  expect(seen.slice(-4)).toEqual([44, 44, 48, 48]);
});

test('a late initial read cannot reverse a reduced motion change', async () => {
  let finish!: (on: boolean) => void;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise((resolve) => (finish = resolve)));
  let change!: (on: boolean) => void;
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, handler: typeof change) => {
    if (name === 'reduceMotionChanged') change = handler;
    return { remove: jest.fn() };
  }) as never);
  await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  await act(async () => change(true));
  await act(async () => finish(false));
  expect(screen.getByTestId('probe')).toHaveTextContent('0|0|0|true');
});
