import type { IconButtonProps, PageDiagnosticsProps, PageNavigationProps, ScrollRegionProps } from '@moabualruz/rice-ui-core/contracts';
import { type IconGlyph, registerIcons } from '@moabualruz/rice-ui-core/icons';
import { requestBack } from '@moabualruz/rice-ui-core/navigation';
import { nativeTheme } from '@moabualruz/rice-ui-tokens/native';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { Keyboard, Platform, StyleSheet, Text } from 'react-native';

import multicolor from '../../core/test/fixtures/multicolor-icons.json';
import { I18nProvider } from './I18nProvider';
import { IconButton } from './IconButton';
import { Icon } from './icons/Icon';
import { ConfirmDialog } from './overlays/ConfirmDialog';
import { Drawer } from './overlays/Drawer';
import { Menu } from './overlays/Menu';
import { PageDiagnostics } from './page/PageDiagnostics';
import { PageNavigation } from './page/PageNavigation';
import { ScrollRegion } from './page/ScrollRegion';
import { ThemeProvider, useTheme } from './theme';

// The follow-up kit pieces on native: IconButton, PageNavigation, ScrollRegion, PageDiagnostics, density sizing, the
// keyboard-first Back of Drawer and Menu and the stale revision step of ConfirmDialog.

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: boolean[] = [
  true satisfies Equal<ComponentProps<typeof IconButton>, IconButtonProps>,
  true satisfies Equal<ComponentProps<typeof PageNavigation>, PageNavigationProps>,
  true satisfies Equal<ComponentProps<typeof ScrollRegion>, ScrollRegionProps>,
  true satisfies Equal<ComponentProps<typeof PageDiagnostics>, PageDiagnosticsProps>,
];
const hidden = { includeHiddenElements: true } as const;
const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);
// The ThemeProvider applies the touch floor of the platform the test runs as.
const platform = Platform.OS === 'ios' ? 'ios' : 'android';
const comfortable = nativeTheme('observatory', 'dark', { density: 'comfortable', platform });
const compact = nativeTheme('observatory', 'dark', { density: 'compact', platform });

test('the renderers take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});

describe('IconButton', () => {
  test('the ARIA attributes of the former web button report the same states', async () => {
    await render(
      <>
        <IconButton icon="eye" label="Show hidden" aria-pressed testID="toggle" />
        <IconButton icon="menu" label="Open navigation" aria-expanded={false} testID="menu" />
      </>,
    );
    expect(screen.getByTestId('toggle').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId('menu').props.accessibilityState).toMatchObject({ expanded: false });
  });

  test('named by its label; onPress wins over onClick; disabled does not fire; a toggle reports checked', async () => {
    const press = jest.fn();
    const click = jest.fn();
    await render(
      <>
        <IconButton icon="i-x" label="Close packet" onPress={press} onClick={click} testID="close" />
        <IconButton icon="i-x" label="Old" onClick={click} />
        <IconButton icon="eye" label="Show hidden" isPressed testID="toggle" />
        <IconButton icon="more" label="More" isDisabled onPress={press} testID="off" />
        <IconButton icon="more" label="Legacy off" disabled />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Close packet' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Old' }));
    expect(press).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('toggle').props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('off'));
    expect(press).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Legacy off').props.accessibilityState).toMatchObject({ disabled: true });
  });

  test('sized by the density tokens: compact is never larger than comfortable and never below the native touch floor', async () => {
    await render(
      <>
        <ThemeProvider density="comfortable">
          <IconButton icon="i-x" label="A" testID="comfortable" />
        </ThemeProvider>
        <ThemeProvider density="compact">
          <IconButton icon="i-x" label="B" testID="compact" />
        </ThemeProvider>
      </>,
    );
    const pressed = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(pressed('comfortable').width).toBe(Math.max(comfortable.controlMd, comfortable.targetMin));
    expect(pressed('compact').width).toBe(Math.max(compact.controlMd, compact.targetMin));
    expect(pressed('compact').width).toBeLessThanOrEqual(pressed('comfortable').width);
  });

  test('inside an Arabic provider the root is right to left', async () => {
    await render(
      <I18nProvider locale="ar">
        <IconButton icon="back" label="رجوع" testID="back" />
      </I18nProvider>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('back').props.style).direction).toBe('rtl');
  });
});

describe('PageNavigation', () => {
  const views = [
    { id: 'runs', label: 'Runs', testID: 'v-runs' },
    { id: 'logs', label: 'Logs', testID: 'v-logs' },
  ];
  test('a named toolbar; the selected view is marked and a press picks a view', async () => {
    const change = jest.fn();
    await render(<PageNavigation label="Run views" value="runs" views={views} onChange={change} focusOnMount />);
    expect(screen.getByLabelText('Run views').props.role).toBe('toolbar');
    expect(screen.getByTestId('v-runs').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('v-logs').props.accessibilityState).toMatchObject({ selected: false });
    await fireEvent.press(screen.getByTestId('v-logs'));
    expect(change).toHaveBeenCalledWith('logs');
  });

  test('inside an Arabic provider the row is right to left', async () => {
    await render(
      <I18nProvider locale="ar">
        <PageNavigation label="العروض" value="runs" views={views} onChange={() => {}} />
      </I18nProvider>,
    );
    expect(StyleSheet.flatten(screen.getByLabelText('العروض').props.style).direction).toBe('rtl');
  });
});

describe('ScrollRegion and PageDiagnostics', () => {
  test('ScrollRegion names the box, keeps a role on it and caps the nested scroll view', async () => {
    await render(
      <>
        <ScrollRegion label="Recent runs" maxHeight={120} testID="runs">
          <Text>Run 1</Text>
        </ScrollRegion>
        <ScrollRegion label="Runners" maxHeight={80} role="listbox">
          <Text>Runner</Text>
        </ScrollRegion>
        <ScrollRegion label="Picks" maxHeight={80} role="radiogroup">
          <Text>Pick</Text>
        </ScrollRegion>
      </>,
    );
    expect(screen.getByLabelText('Recent runs').props.role).toBeUndefined();
    expect(style('runs-scroll').maxHeight).toBe(120);
    expect(screen.getByLabelText('Runners').props.role).toBe('list');
    expect(screen.getByLabelText('Picks').props.role).toBe('radiogroup');
  });

  test('PageDiagnostics renders its controls in the compact density whatever the app density is', async () => {
    let inside = comfortable;
    function Probe() {
      inside = useTheme();
      return <Text>probe</Text>;
    }
    await render(
      <ThemeProvider density="comfortable" mode="light">
        <PageDiagnostics label="Fixture controls" testID="diag">
          <Probe />
        </PageDiagnostics>
      </ThemeProvider>,
    );
    expect(screen.getByLabelText('Fixture controls').props.role).toBe('group');
    expect(screen.getByText('Fixture controls')).toBeOnTheScreen();
    expect(inside.controlMd).toBe(compact.controlMd);
    expect(inside.targetMin).toBe(compact.targetMin);
    expect(inside.bg).toBe(nativeTheme('observatory', 'light').bg);
  });
});

describe('keyboard-first Back of Drawer and Menu', () => {
  afterEach(() => jest.restoreAllMocks());

  test('Drawer: Back with the keyboard open closes only the keyboard, then closes the sheet; in-app Back reaches it', async () => {
    const close = jest.fn();
    const visible = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    await render(
      <Drawer visible title="Filters" onClose={close}>
        <Text>Body</Text>
      </Drawer>,
    );
    await act(async () => screen.getByTestId('sheet', hidden).props.onAccessibilityEscape());
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
    visible.mockReturnValue(false);
    await act(async () => screen.getByTestId('sheet', hidden).props.onAccessibilityEscape());
    expect(close).toHaveBeenCalledTimes(1);
    const navigate = jest.fn();
    expect(requestBack(navigate)).toBe(false);
    expect(close).toHaveBeenCalledTimes(2);
  });

  test('Menu registers as a menu owner and the Close button still closes directly', async () => {
    const close = jest.fn();
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    await render(<Menu visible title="Row actions" sections={[{ id: 'row', items: [{ id: 'copy', label: 'Copy' }] }]} onAction={() => {}} onRequestClose={close} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledTimes(1);
    const navigate = jest.fn();
    expect(requestBack(navigate)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
});

test('ConfirmDialog: a revision change while open asks for a review before Confirm returns', async () => {
  const confirm = jest.fn();
  const view = (revision: number) => (
    <ConfirmDialog visible title="Delete generation" revision={revision} onConfirm={confirm} onRequestClose={() => {}}>
      Removes generation 42.
    </ConfirmDialog>
  );
  const { rerender } = await render(view(1));
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeOnTheScreen();
  await rerender(view(2));
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  expect(screen.getByText(/This changed while the dialog was open/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Review changes' }));
  expect(confirm).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
  expect(confirm).toHaveBeenCalledTimes(1);
  const { result } = await renderHook(() => useTheme());
  expect(result.current.controlMd).toBe(comfortable.controlMd);
});

test('Icon draws a multi-color product set with gradients and a clip; an explicit tone repaints it', async () => {
  const release = registerIcons(multicolor.glyphs as unknown as Record<string, IconGlyph>);
  type Host = { type: unknown; props: Record<string, unknown>; children: (Host | string)[] };
  const all = (testID: string): Host[] => {
    const out: Host[] = [];
    const walk = (node: Host) => {
      out.push(node);
      for (const child of node.children) if (typeof child !== 'string') walk(child);
    };
    walk(screen.getByTestId(testID, hidden) as unknown as Host);
    return out;
  };
  await render(
    <>
      {/* @ts-expect-error fixture names are registered at run time only in this test */}
      <Icon name="fixture-badge" testID="badge" />
      {/* @ts-expect-error fixture names are registered at run time only in this test */}
      <Icon name="fixture-badge" tone="muted" testID="muted" />
    </>,
  );
  const types = (id: string) => all(id).map((node) => String(node.type));
  expect(types('badge')).toEqual(expect.arrayContaining(['RNSVGLinearGradient', 'RNSVGRadialGradient', 'RNSVGClipPath']));
  expect(types('muted')).not.toContain('RNSVGLinearGradient');
  release();
});
