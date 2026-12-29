import type { PaletteSection } from '@moabualruz/rice-ui-core/shell';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, Text } from 'react-native';

import { ThemeProvider, useTheme } from '../theme';
import { CommandPalette } from './CommandPalette';
import { AppShell, navigationOptions, useNavigationOptions } from './navigation';

function Probe() {
  const t = useTheme();
  const o = useNavigationOptions();
  return <Text testID="probe">{`${o.stack.headerStyle.backgroundColor}|${t.surface}|${o.tabs.tabBarActiveTintColor}|${o.tabs.tabBarStyle.borderTopColor}`}</Text>;
}

describe('navigation options', () => {
  test('stack and tab options use the token colors of the current theme and change with it', async () => {
    const { rerender } = await render(
      <ThemeProvider theme="observatory" mode="dark">
        <Probe />
      </ThemeProvider>,
    );
    const dark = screen.getByTestId('probe').props.children as string;
    const [header, surface] = dark.split('|');
    expect(header).toBe(surface);
    await rerender(
      <ThemeProvider theme="atelier" mode="light">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('probe').props.children).not.toBe(dark);
  });

  test('the options have the shape the routers take: header, content, tab bar, no shadow and a minimal back button', () => {
    const t = { surface: '#111', bg: '#000', fg: '#fff', fg3: '#888', border: '#333', accentText: '#0ff', fs1: 12, fs3: 18 } as never;
    const o = navigationOptions(t);
    expect(o.stack).toMatchObject({ headerTintColor: '#fff', headerShadowVisible: false, contentStyle: { backgroundColor: '#000' }, headerBackButtonDisplayMode: 'minimal' });
    expect(o.tabs).toMatchObject({ tabBarActiveTintColor: '#0ff', tabBarInactiveTintColor: '#888', tabBarStyle: { backgroundColor: '#111', borderTopColor: '#333' } });
    expect(o.tabs.headerTintColor).toBe('#fff');
  });
});

describe('AppShell', () => {
  const flat = (style: unknown): Record<string, unknown> => (Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : ((style as Record<string, unknown>) ?? {}));

  test('it applies the safe area insets, leaves the top to a router header when asked, and defaults to none', async () => {
    const { rerender } = await render(
      <AppShell insets={{ top: 47, bottom: 34, left: 0, right: 0 }}>
        <Text>x</Text>
      </AppShell>,
    );
    expect(flat(screen.getByTestId('screen').props.style)).toMatchObject({ paddingTop: 47, paddingBottom: 34, flex: 1 });
    await rerender(
      <AppShell insets={{ top: 47, bottom: 34 }} withTopInset={false} testID="s2">
        <Text>x</Text>
      </AppShell>,
    );
    expect(flat(screen.getByTestId('s2').props.style)).toMatchObject({ paddingTop: 0, paddingBottom: 34 });
    await rerender(
      <AppShell>
        <Text>x</Text>
      </AppShell>,
    );
    expect(flat(screen.getByTestId('screen').props.style)).toMatchObject({ paddingTop: 0, paddingBottom: 0 });
  });
});

describe('CommandPalette', () => {
  const sections: PaletteSection[] = [
    {
      id: 'go',
      title: 'Go to',
      items: [
        { id: 'f', label: 'Frontier', section: 'go' },
        { id: 'r', label: 'Reports', section: 'go' },
      ],
    },
    { id: 'cmd', title: 'Commands', items: [{ id: 'reload', label: 'Reload data', section: 'cmd', keywords: ['refresh'] }] },
  ];

  test('with no query it lists recent first and the sections; typing filters and says how many; choosing a row calls onSelect', async () => {
    const onSelect = jest.fn();
    await render(<CommandPalette sections={sections} recent={[{ id: 'i1', label: 'Fix the build', section: 'items', description: 'Issue in repo-a' }]} onSelect={onSelect} />);
    expect(screen.getByRole('header', { name: 'Recent' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Fix the build, Issue in repo-a' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Go to' })).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Command palette'), 'refresh');
    expect(screen.getByText('1 result')).toBeOnTheScreen();
    expect(screen.queryByText('Frontier')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Reload data' }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'reload' }));
  });

  test('announces each completed query once even when counts match', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockClear()
      .mockImplementation(() => {});
    const palette = () => <CommandPalette sections={sections} onSelect={() => {}} labels={{ empty: 'No items' }} />;
    const { rerender } = await render(palette());
    for (const query of ['refresh', 'reports', 'zzzz', '', 'zzzz']) {
      await fireEvent.changeText(screen.getByLabelText('Command palette'), query);
      await rerender(palette());
    }
    expect(announce.mock.calls).toEqual([['1 result'], ['1 result'], ['No items'], ['No items']]);
    announce.mockRestore();
  });

  test('a second equal count gets one announcement when the live region text stays the same', async () => {
    const platform = Platform.OS;
    Platform.OS = 'android';
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockClear()
      .mockImplementation(() => {});
    try {
      const palette = () => <CommandPalette sections={sections} onSelect={() => {}} />;
      const { rerender } = await render(palette());
      await fireEvent.changeText(screen.getByLabelText('Command palette'), 'refresh');
      expect(screen.getByText('1 result').props.accessibilityLiveRegion).toBe('polite');
      expect(announce).not.toHaveBeenCalled();
      await fireEvent.changeText(screen.getByLabelText('Command palette'), 'reports');
      await rerender(palette());
      expect(announce.mock.calls).toEqual([['1 result']]);
    } finally {
      Platform.OS = platform;
      announce.mockRestore();
    }
  });

  test('a query with no match says so', async () => {
    await render(<CommandPalette sections={sections} onSelect={() => {}} labels={{ empty: 'Keine Treffer' }} />);
    await fireEvent.changeText(screen.getByLabelText('Command palette'), 'zzzz');
    expect(screen.getByText('Keine Treffer')).toBeOnTheScreen();
  });

  test('a server search shows Searching, its rows after the local ones, and a failure as an alert', async () => {
    jest.useFakeTimers();
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockClear()
      .mockImplementation(() => {});
    const search = jest.fn(async (q: string): Promise<PaletteSection[]> => {
      if (q === 'boom') throw new Error('offline');
      return [{ id: 'items', title: 'Items', items: [{ id: `i-${q}`, label: `Item about ${q}`, section: 'items' }] }];
    });
    await render(<CommandPalette sections={sections} search={search} debounceMs={50} onSelect={() => {}} />);
    await fireEvent.changeText(screen.getByLabelText('Command palette'), 'fron');
    expect(screen.getByText('Searching')).toBeOnTheScreen();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60);
    });
    expect(screen.getByRole('header', { name: 'Items' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Item about fron' })).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Command palette'), 'boom');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60);
    });
    expect(screen.getByText('Search failed: offline')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(announce.mock.calls).toEqual([['2 results'], ['Search failed: offline']]);
    announce.mockRestore();
    jest.useRealTimers();
  });

  test('a render with a new search function neither loses the running search nor its rows', async () => {
    jest.useFakeTimers();
    const palette = () => (
      <CommandPalette
        sections={sections}
        search={async (q) => [{ id: 'items', title: 'Items', items: [{ id: q, label: `Item about ${q}`, section: 'items' }] }]}
        debounceMs={50}
        onSelect={() => {}}
      />
    );
    const view = await render(palette());
    await fireEvent.changeText(screen.getByLabelText('Command palette'), 'zz');
    await view.rerender(palette());
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60);
    });
    expect(screen.getByRole('button', { name: 'Item about zz' })).toBeOnTheScreen();
    await view.rerender(palette());
    expect(screen.getByRole('button', { name: 'Item about zz' })).toBeOnTheScreen();
    jest.useRealTimers();
  });
});
