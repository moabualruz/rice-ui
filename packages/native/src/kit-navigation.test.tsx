import type { AvatarProps, IconProps, IllustrationProps, PageHeadingProps, PageSectionProps, PageStatusProps, PageTextProps, TabsProps } from '@moabualruz/rice-ui-core/contracts';
import { keyboardInsetFor, revealOffset, subscribeKeyboardInset, subscribeSoftKeyboardHidden } from '@moabualruz/rice-ui-core/fields';
import { registerIcons } from '@moabualruz/rice-ui-core/icons';
import { backOwners, requestBack } from '@moabualruz/rice-ui-core/navigation';
import { nativeTheme } from '@moabualruz/rice-ui-tokens/native';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { type ComponentProps, createRef } from 'react';
import { AccessibilityInfo, BackHandler, Dimensions, I18nManager, Keyboard, Platform, processColor, StyleSheet, Text, TextInput } from 'react-native';
import { Avatar } from './Avatar';
import { Dialog } from './Dialog';
import { I18nProvider } from './I18nProvider';
import { Illustration } from './Illustration';
import { Icon, toneColor } from './icons/Icon';
import { Tabs, type TabsHandle } from './navigation/Tabs';
import { KEYBOARD_BACK_GRACE_MS } from './overlays/dismissal';
import { PageHeading, PageSection, PageStatus, PageText } from './page/Page';
import { useBlurOnSoftKeyboardHidden, useHardwareBack, useKeyboardInsetScroll, useTextScale } from './platform/hooks';
import { ThemeProvider } from './theme';

// A test renderer host has no native tag; its test id stands in, so a test sees which view gets the focus.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (view: { props: { testID?: string } }) => view.props.testID,
}));

// Icon, page roles, Tabs, Avatar, Illustration, the platform hooks and the overlay Back order on native. Every shared
// component is checked inside an Arabic I18nProvider as well (docs/i18n.md).

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: boolean[] = [
  true satisfies Equal<ComponentProps<typeof Icon>, IconProps>,
  true satisfies Equal<ComponentProps<typeof Tabs>, TabsProps>,
  true satisfies Equal<ComponentProps<typeof Avatar>, AvatarProps>,
  true satisfies Equal<ComponentProps<typeof Illustration>, IllustrationProps>,
  true satisfies Equal<ComponentProps<typeof PageHeading>, PageHeadingProps>,
  true satisfies Equal<ComponentProps<typeof PageText>, PageTextProps>,
  true satisfies Equal<ComponentProps<typeof PageSection>, PageSectionProps>,
  true satisfies Equal<ComponentProps<typeof PageStatus>, PageStatusProps>,
];
const hidden = { includeHiddenElements: true } as const;
const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);
type Host = { type: unknown; props: Record<string, unknown>; children: (Host | string)[] };
// hosts lists a rendered element and every host element below it (react-native-svg turns a transform into a matrix prop).
const hosts = (testID: string): Host[] => {
  const out: Host[] = [];
  const walk = (node: Host) => {
    out.push(node);
    for (const child of node.children) if (typeof child !== 'string') walk(child);
  };
  walk(screen.getByTestId(testID, hidden) as unknown as Host);
  return out;
};
// react-native-svg converts a paint color into a solid brush object before the host Path receives it.
const solidBrush = (color: string) => ({ type: 0, payload: processColor(color) });
const glyphStroke = (testID: string) => hosts(testID).find((node) => String(node.type) === 'RNSVGPath')?.props.stroke;

test('the renderers take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});

describe('Icon', () => {
  const transform = (testID: string) => hosts(testID).filter((node) => Array.isArray(node.props.matrix) && node.props.matrix[0] === -1);

  test('a logical icon mirrors inside an Arabic provider, a physical one does not, and both are hidden from screen readers', async () => {
    await render(
      <I18nProvider locale="ar">
        <Icon name="back" testID="back" />
        <Icon name="chevron-left" testID="physical" />
      </I18nProvider>,
    );
    expect(transform('back').length).toBeGreaterThan(0);
    expect(transform('physical')).toHaveLength(0);
    expect(screen.getByTestId('back', hidden).props.accessibilityElementsHidden).toBe(true);
  });

  test('outside a provider I18nManager decides; a provider direction wins over it', async () => {
    const rtl = jest.replaceProperty(I18nManager, 'isRTL', true);
    await render(<Icon name="next" testID="next" />);
    expect(transform('next').length).toBeGreaterThan(0);
    await render(
      <I18nProvider locale="ar" direction="ltr">
        <Icon name="next" testID="forced" />
      </I18nProvider>,
    );
    expect(transform('forced')).toHaveLength(0);
    rtl.restore();
  });

  test('size falls back to 16, a tone paints from the theme, and an unregistered product name keeps its box', async () => {
    await render(
      <>
        <Icon name="alert" size={-4} tone="danger" testID="alert" />
        {/* @ts-expect-error a name outside IconRegistry does not type check */}
        <Icon name="k-missing" size={20} testID="missing" />
      </>,
    );
    expect(screen.getByTestId('alert', hidden).props.width).toBe(16);
    const t = nativeTheme('observatory', 'dark');
    expect(toneColor(t, 'danger')).toBe(t.danger);
    expect(toneColor(t)).toBe(t.fg);
    expect(style('missing')).toMatchObject({ width: 20, height: 20 });
  });

  test('a registered product glyph renders', async () => {
    const release = registerIcons({ ship: { viewBox: [0, 0, 20, 20], paths: [{ d: 'M1 1h18' }] } });
    // @ts-expect-error ship is registered at run time only in this test
    await render(<Icon name="ship" testID="ship" />);
    expect(screen.getByTestId('ship', hidden).props).toMatchObject({ vbWidth: 20, vbHeight: 20 });
    release();
  });
});

describe('page roles', () => {
  test('headings carry the header role at every level and the text sizes step down', async () => {
    await render(
      <>
        <PageHeading>Runs</PageHeading>
        <PageHeading level={2}>Failing</PageHeading>
        <PageHeading level={3}>Today</PageHeading>
      </>,
    );
    const [h1, h2, h3] = screen.getAllByRole('heading');
    const size = (node: typeof h1) => StyleSheet.flatten(node?.props.style).fontSize;
    expect(size(h1)).toBeGreaterThan(size(h2));
    expect(size(h2)).toBeGreaterThan(size(h3));
  });

  test('inside an Arabic provider the status speaks the catalog and every role lays out right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'pageStatus.name': 'الحالة' }}>
        <PageSection label="القسم" readable testID="section">
          <PageText testID="body">نص</PageText>
          <PageText variant="support" testID="support">
            ملاحظة
          </PageText>
          <PageStatus testID="status">آخر حفظ</PageStatus>
        </PageSection>
      </I18nProvider>,
    );
    expect(screen.getByLabelText('الحالة')).toBeOnTheScreen();
    expect(screen.getByLabelText('القسم')).toBeOnTheScreen();
    for (const id of ['section', 'body', 'support', 'status']) expect([id, style(id).direction]).toEqual([id, 'rtl']);
    expect(style('support').fontSize).toBeLessThan(style('body').fontSize);
  });

  test('without a provider the status is named in English and the direction is inherited; a labels prop wins', async () => {
    await render(
      <>
        <PageStatus testID="status">Saved</PageStatus>
        <PageStatus labels={{ name: 'Sync' }}>Now</PageStatus>
        <PageSection testID="plain">
          <Text>x</Text>
        </PageSection>
      </>,
    );
    expect(screen.getByLabelText('Status')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sync')).toBeOnTheScreen();
    expect(style('status').direction).toBe('inherit');
    expect(screen.getByTestId('plain', hidden).props.role).toBeUndefined();
  });
});

describe('Tabs', () => {
  const items = [
    { id: 'runs', label: 'Runs', content: <Text>Run list</Text> },
    { id: 'logs', label: 'Logs', content: <Text>Log list</Text> },
    { id: 'off', label: 'Archived', disabled: true, content: <Text>Old</Text> },
  ];

  test('tabs have the tab role, only the selected panel is mounted, and a press selects', async () => {
    const change = jest.fn();
    await render(<Tabs label="Views" value="runs" onChange={change} items={items} />);
    expect(screen.getByTestId('tabs', hidden).props.accessibilityLabel).toBe('Views');
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.getByText('Run list')).toBeOnTheScreen();
    expect(screen.queryByText('Log list')).toBeNull();
    expect(screen.getByTestId('tabs-tab-runs', hidden).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByTestId('tabs-tab-logs', hidden));
    expect(change).toHaveBeenCalledWith('logs');
    await fireEvent.press(screen.getByTestId('tabs-tab-off', hidden));
    expect(change).toHaveBeenCalledTimes(1);
  });

  test('a ref handle moves accessibility focus to the selected enabled tab and skips disabled tabs and lists', async () => {
    const setFocus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
    const ref = createRef<TabsHandle>();
    await render(<Tabs ref={ref} label="Views" value="logs" items={items} />);
    ref.current?.focus();
    expect(setFocus).toHaveBeenCalledWith('tabs-tab-logs');
    setFocus.mockClear();

    await render(<Tabs ref={ref} label="Views" value="off" items={items} />);
    ref.current?.focus();
    expect(setFocus).not.toHaveBeenCalled();

    await render(<Tabs ref={ref} label="Views" value="logs" items={items} isDisabled />);
    ref.current?.focus();
    expect(setFocus).not.toHaveBeenCalled();

    await render(<Tabs ref={ref} label="Views" defaultSelectedKey="logs" items={items} />);
    ref.current?.focus();
    expect(setFocus).toHaveBeenCalledWith('tabs-tab-logs');
    setFocus.mockRestore();
  });

  test('a disabled or read-only list does not change, and the read-only reason is shown', async () => {
    const change = jest.fn();
    await render(<Tabs label="Views" value="runs" onChange={change} items={items} readOnlyReason="Locked by a review" testID="ro" />);
    expect(screen.getByText('Locked by a review')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('ro-tab-logs', hidden));
    await render(<Tabs label="Views" value="runs" onChange={change} items={items} isDisabled testID="off" />);
    await fireEvent.press(screen.getByTestId('off-tab-logs', hidden));
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByTestId('off-tab-runs', hidden).props.accessibilityState).toMatchObject({ disabled: true });
  });

  test('inside an Arabic provider the row lays out right to left', async () => {
    await render(
      <I18nProvider locale="ar">
        <Tabs label="العروض" value="runs" onChange={() => {}} items={items} />
      </I18nProvider>,
    );
    const root = screen.getByTestId('tabs', hidden).parent;
    expect(StyleSheet.flatten(root?.props.style).direction).toBe('rtl');
  });
});

describe('Avatar', () => {
  test('initials from the name; an explicit null label makes the avatar decorative', async () => {
    await render(
      <>
        <Avatar name="Ada Lovelace" label="Ada Lovelace" testID="named" />
        <Avatar name="Ada Lovelace" label={null} testID="decor" />
      </>,
    );
    expect(screen.getByTestId('named-initials', hidden)).toHaveTextContent('AL');
    expect(screen.getByLabelText('Ada Lovelace').props.role).toBe('img');
    expect(screen.getByTestId('decor', hidden).props.accessibilityElementsHidden).toBe(true);
    expect(screen.getByTestId('named-initials', hidden).props.allowFontScaling).toBe(false);
  });

  test('a picture keeps the avatar name and falls back to initials when it fails', async () => {
    await render(<Avatar name="Grace Hopper" src="https://example.com/avatar.png" size="sm" />);
    const picture = screen.getByTestId('avatar-picture', hidden);
    expect(screen.getByLabelText('Grace Hopper')).toBeOnTheScreen();
    expect(style('avatar')).toMatchObject({ width: 24, height: 24 });
    await fireEvent(picture, 'error');
    expect(screen.getByTestId('avatar-initials', hidden)).toHaveTextContent('GH');
  });

  test('Arabic initials stay two letters, and no letter shows the person glyph at half the size', async () => {
    await render(
      <I18nProvider locale="ar">
        <Avatar name="محمد علي" size={0} testID="ar" />
        <Avatar name="123" size={80} testID="none" />
      </I18nProvider>,
    );
    expect(screen.getByTestId('ar-initials', hidden)).toHaveTextContent('م\u200cع');
    expect(style('ar')).toMatchObject({ width: 40, height: 40, borderRadius: 20 });
    expect(screen.queryByTestId('none-initials')).toBeNull();
    expect(hosts('none').filter((node) => node.props.width === 40 && node.props.vbWidth === 24).length).toBeGreaterThan(0);
  });

  test('default and Aqua brands keep the avatar fill, border, font, weight and foreground tokens', async () => {
    const aqua = {
      name: 'aqua',
      scales: { fontBody: 'Inter, sans-serif', avatarFont: 'Inter, sans-serif' },
      themes: { observatory: { light: { avatarBg: '#fcfdfd', fg: '#161b1c' }, dark: { avatarBg: '#262d2e', fg: '#eceff0' } } },
      densities: {},
    } as const;
    for (const [label, brand, font] of [
      ['default', undefined, 'Inter Variable'],
      ['aqua', aqua, 'Inter'],
    ] as const) {
      for (const mode of ['light', 'dark'] as const) {
        const theme = nativeTheme('observatory', mode, { brand });
        expect(theme).toMatchObject({ avatarBorderWidth: 1, avatarFw: 520, avatarFont: font });
        expect(theme.avatarFont).toBe(theme.fontBody);
        const id = `${label}-${mode}`;
        await render(
          <ThemeProvider mode={mode} brand={brand}>
            <Avatar name="Ada Lovelace" label="Ada Lovelace" testID={id} />
            <Avatar name="123" label="123" testID={`${id}-glyph`} />
          </ThemeProvider>,
        );
        expect(style(id)).toMatchObject({ backgroundColor: theme.avatarBg, borderWidth: 1, borderColor: theme.border });
        expect(style(`${id}-initials`)).toMatchObject({ color: theme.fg, fontFamily: theme.avatarFont, fontWeight: '500' });
        expect(glyphStroke(`${id}-glyph`)).toEqual(solidBrush(theme.fg));
      }
    }
  });

  test('AirFVR overrides the avatar fill, border, font and weight and keeps foreground, border and glyph tokens', async () => {
    const airfvr = {
      name: 'airfvr',
      scales: { avatarFont: 'Unbounded', avatarFw: 400, avatarBorderWidth: 0 },
      themes: { observatory: { light: { avatarBg: '#c4c4c4', fg: '#141414' }, dark: { avatarBg: '#2f405c', fg: '#ffffff' } } },
      densities: {},
    } as const;
    for (const mode of ['light', 'dark'] as const) {
      const theme = nativeTheme('observatory', mode, { brand: airfvr });
      expect(theme).toMatchObject({ avatarBg: mode === 'light' ? '#c4c4c4' : '#2f405c', avatarBorderWidth: 0, avatarFont: 'Unbounded', avatarFw: 400 });
      await render(
        <ThemeProvider mode={mode} brand={airfvr}>
          <Avatar name="Ada Lovelace" label="Ada Lovelace" testID={`air-${mode}`} />
          <Avatar name="123" label="123" testID={`air-${mode}-glyph`} />
        </ThemeProvider>,
      );
      expect(style(`air-${mode}`)).toMatchObject({ backgroundColor: theme.avatarBg, borderWidth: 0, borderColor: theme.border });
      expect(style(`air-${mode}-initials`)).toMatchObject({ color: theme.fg, fontFamily: 'Unbounded', fontWeight: '400' });
      expect(glyphStroke(`air-${mode}-glyph`)).toEqual(solidBrush(theme.fg));
    }
  });
});

test('Illustration draws the product drawing at its size or the given one, hidden from screen readers', async () => {
  const drawing = { size: [120, 80], viewBox: [0, 0, 120, 80], shapes: [{ d: 'M0 0h120v80H0Z', fill: 'none', stroke: 'currentColor' }] } as const;
  await render(
    <>
      <Illustration drawing={drawing} testID="own" />
      <Illustration drawing={drawing} width={60} height={40} testID="sized" />
    </>,
  );
  expect(screen.getByTestId('own', hidden).props).toMatchObject({ width: 120, height: 80, vbWidth: 120, vbHeight: 80, accessibilityElementsHidden: true });
  expect(screen.getByTestId('sized', hidden).props).toMatchObject({ width: 60, height: 40 });
});

describe('platform hooks', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('useTextScale reads the system font scale', async () => {
    const { result } = await renderHook(() => useTextScale());
    expect(result.current).toBe(2);
  });

  test('useHardwareBack closes the keyboard first, then hands Back to the foreground owner, else lets it through', async () => {
    let handler: ((event: never) => boolean | null | undefined) | undefined;
    const remove = jest.fn();
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
      handler = listener;
      return { remove };
    });
    const visible = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    const { unmount } = await renderHook(() => useHardwareBack());
    expect(handler?.(undefined as never)).toBe(true);
    expect(dismiss).toHaveBeenCalledTimes(1);
    visible.mockReturnValue(false);
    expect(handler?.(undefined as never)).toBe(false);
    const onBack = jest.fn();
    const release = backOwners.reserve('menu', onBack);
    expect(handler?.(undefined as never)).toBe(true);
    expect(onBack).toHaveBeenCalledTimes(1);
    release();
    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  test('useKeyboardInsetScroll pads by the Android keyboard and drops the padding when it hides; iOS blurs at a soft hide', async () => {
    const listeners = new Map<string, (event: { endCoordinates: { height: number; screenY: number } }) => void>();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      listeners.set(event, listener as never);
      return { remove: () => undefined } as ReturnType<typeof Keyboard.addListener>;
    });
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    jest.useFakeTimers();
    const focused = jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(null as never);
    const { result, unmount } = await renderHook(() => useKeyboardInsetScroll());
    await act(async () => listeners.get('keyboardDidShow')?.({ endCoordinates: { height: 300, screenY: 0 } }));
    expect(result.current.contentContainerStyle).toEqual({ paddingBottom: 300 });
    await act(async () => jest.advanceTimersByTime(150));
    expect(focused).toHaveBeenCalled();
    await act(async () => listeners.get('keyboardDidHide')?.({ endCoordinates: { height: 0, screenY: 0 } }));
    expect(result.current.contentContainerStyle).toBeUndefined();
    await unmount();
    os.restore();

    listeners.clear();
    const ios = jest.replaceProperty(Platform, 'OS', 'ios');
    const input = {} as never;
    focused.mockReturnValue(input);
    const blur = jest.spyOn(TextInput.State, 'blurTextInput').mockImplementation(() => undefined);
    const second = await renderHook(() => useBlurOnSoftKeyboardHidden());
    const height = Dimensions.get('screen').height;
    await act(async () => listeners.get('keyboardDidShow')?.({ endCoordinates: { height: 300, screenY: height - 300 } }));
    await act(async () => listeners.get('keyboardDidChangeFrame')?.({ endCoordinates: { height: 50, screenY: height - 50 } }));
    expect(blur).toHaveBeenCalledWith(input);
    await second.unmount();
    ios.restore();
  });

  test('useKeyboardInsetScroll returns scroll props and tracks the offset', async () => {
    const { result } = await renderHook(() => useKeyboardInsetScroll());
    expect(result.current.scrollEventThrottle).toBe(16);
    expect(result.current.contentContainerStyle).toBeUndefined();
    await act(async () => result.current.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 30 } } } as never));
  });
});

describe('keyboard inset model', () => {
  const source = () => {
    const listeners = new Map<string, (event: { endCoordinates: { height: number; screenY: number } }) => void>();
    const removed: string[] = [];
    return {
      removed,
      emit: (event: string, height: number, screenY: number) => listeners.get(event)?.({ endCoordinates: { height, screenY } }),
      keyboard: {
        addListener: (
          event: 'keyboardDidShow' | 'keyboardDidHide' | 'keyboardDidChangeFrame',
          listener: (event: { endCoordinates: { height: number; screenY: number } }) => void,
        ) => {
          listeners.set(event, listener);
          return { remove: () => removed.push(event) };
        },
      },
    };
  };

  test('Android pads by the keyboard height and reports the hide; other platforms report nothing', () => {
    const s = source();
    const frames: unknown[] = [];
    const stop = subscribeKeyboardInset(s.keyboard, 'android', (frame) => frames.push(frame));
    s.emit('keyboardDidShow', 300, 500);
    s.emit('keyboardDidHide', 0, 800);
    expect(frames).toEqual([{ height: 300, screenY: 500 }, null]);
    stop();
    expect(s.removed).toEqual(['keyboardDidShow', 'keyboardDidHide']);
    expect(subscribeKeyboardInset(s.keyboard, 'ios', () => {})).toBeInstanceOf(Function);
    expect(keyboardInsetFor('android', { height: 300, screenY: 500 })).toBe(300);
    expect(keyboardInsetFor('ios', { height: 300, screenY: 500 })).toBe(0);
    expect(keyboardInsetFor('android', null)).toBe(0);
  });

  test('iOS ends editing when a full keyboard collapses to a bar, not for a bar that never followed one', () => {
    const s = source();
    const hidden = jest.fn();
    const stop = subscribeSoftKeyboardHidden(s.keyboard, 'ios', () => 1000, hidden);
    s.emit('keyboardDidShow', 50, 950);
    expect(hidden).not.toHaveBeenCalled();
    s.emit('keyboardDidShow', 300, 700);
    s.emit('keyboardDidChangeFrame', 50, 950);
    expect(hidden).toHaveBeenCalledTimes(1);
    s.emit('keyboardDidHide', 0, 1000);
    expect(hidden).toHaveBeenCalledTimes(1);
    stop();
    expect(s.removed).toHaveLength(3);
    expect(subscribeSoftKeyboardHidden(s.keyboard, 'android', () => 1000, hidden)).toBeInstanceOf(Function);
  });

  test('revealOffset lifts a covered field without pushing its top out of view', () => {
    expect(revealOffset({ fieldTop: 600, fieldBottom: 640, viewportTop: 100, keyboardTop: 600, scrollOffset: 10, margin: 72 })).toBe(122);
    expect(revealOffset({ fieldTop: 120, fieldBottom: 700, viewportTop: 100, keyboardTop: 600, scrollOffset: 0, margin: 0 })).toBe(20);
    expect(revealOffset({ fieldTop: 100, fieldBottom: 200, viewportTop: 100, keyboardTop: 600, scrollOffset: 0, margin: 0 })).toBeNull();
    expect(revealOffset({ fieldTop: 100, fieldBottom: 700, viewportTop: 100, keyboardTop: 600, scrollOffset: 0, margin: 0 })).toBeNull();
  });
});

describe('Dialog Back order', () => {
  afterEach(() => jest.restoreAllMocks());

  test('Back with the keyboard open closes only the keyboard; then Back closes the dialog, and in-app Back reaches it too', async () => {
    const close = jest.fn();
    const visible = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    await render(
      <Dialog visible title="Rename" onRequestClose={close} testID="dialog">
        <Text>Body</Text>
      </Dialog>,
    );
    await fireEvent(screen.getByTestId('dialog', hidden), 'requestClose');
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
    visible.mockReturnValue(false);
    await fireEvent(screen.getByTestId('dialog', hidden), 'requestClose');
    expect(close).toHaveBeenCalledTimes(1);
    const navigate = jest.fn();
    expect(requestBack(navigate)).toBe(false);
    expect(close).toHaveBeenCalledTimes(2);
    expect(navigate).not.toHaveBeenCalled();
  });

  test('the Back that hid the keyboard a moment ago does not also close the dialog', async () => {
    let onHide: (() => void) | undefined;
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      if (event === 'keyboardDidHide') onHide = listener as () => void;
      return { remove: () => undefined } as ReturnType<typeof Keyboard.addListener>;
    });
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
    const close = jest.fn();
    await render(
      <Dialog visible title="Rename" onRequestClose={close} testID="dialog">
        Body
      </Dialog>,
    );
    await act(async () => onHide?.());
    now.mockReturnValue(1000 + KEYBOARD_BACK_GRACE_MS - 1);
    await fireEvent(screen.getByTestId('dialog', hidden), 'requestClose');
    expect(close).not.toHaveBeenCalled();
    now.mockReturnValue(1000 + KEYBOARD_BACK_GRACE_MS);
    await fireEvent(screen.getByTestId('dialog', hidden), 'requestClose');
    expect(close).toHaveBeenCalledTimes(1);
  });

  test('a closed dialog releases in-app Back', async () => {
    await render(
      <Dialog visible={false} title="Rename" onRequestClose={() => {}}>
        Body
      </Dialog>,
    );
    const navigate = jest.fn();
    expect(requestBack(navigate)).toBe(true);
  });
});
