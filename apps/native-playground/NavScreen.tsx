import { Button, type PaletteItem, type PaletteSection, ScreenContainer, SearchScreen, useNavigationOptions, useTheme } from '@moabualruz/rice-ui-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// The navigation screen (ticket rice-ui-v1/17), selected with EXPO_PUBLIC_RICE_SCREEN=nav: the shape of an app with a header,
// three tabs and a search route, built with ScreenContainer, useNavigationOptions and SearchScreen. The router here is plain
// state because the playground does not carry expo-router (an app keeps it and passes the same options to its Stack and Tabs).
// The Maestro navigation flow (.maestro/navigation.yaml) drives it on the simulator and the emulator.
type Tab = 'work' | 'search' | 'settings';

const SECTIONS: PaletteSection[] = [
  {
    id: 'go',
    title: 'Go to',
    items: [
      { id: 'tab-work', label: 'Work', section: 'go' },
      { id: 'tab-settings', label: 'Settings', section: 'go' },
    ],
  },
  { id: 'items', title: 'Recent work', items: [{ id: 'item-42', label: 'Fix the flaky build', section: 'items', description: 'Issue in rice-ui' }] },
];

export function NavScreen() {
  const t = useTheme();
  const options = useNavigationOptions();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('work');
  const [opened, setOpened] = useState('nothing');
  const title = tab === 'work' ? 'Work' : tab === 'search' ? 'Search' : 'Settings';
  const choose = (item: PaletteItem) => {
    if (item.id === 'tab-work') setTab('work');
    else if (item.id === 'tab-settings') setTab('settings');
    else {
      setOpened(item.label);
      setTab('work');
    }
  };
  return (
    <ScreenContainer insets={insets} withTopInset testID="nav-screen">
      <View style={{ ...options.stack.headerStyle, paddingHorizontal: t.sp6, paddingVertical: t.sp5 }}>
        <Text accessibilityRole="header" style={options.stack.headerTitleStyle}>
          {title}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        {tab === 'work' ? (
          <View style={{ padding: t.sp6, gap: t.sp4 }}>
            <Text style={{ color: t.fg }}>{`Opened: ${opened}`}</Text>
            <Text style={{ color: t.fg2 }}>The work list of the product goes here.</Text>
          </View>
        ) : null}
        {tab === 'search' ? <SearchScreen sections={SECTIONS} onSelect={choose} autoFocus={false} /> : null}
        {tab === 'settings' ? (
          <View style={{ padding: t.sp6 }}>
            <Text style={{ color: t.fg }}>Settings of the product go here.</Text>
          </View>
        ) : null}
      </View>
      <View style={{ ...options.tabs.tabBarStyle, flexDirection: 'row', justifyContent: 'space-around', paddingVertical: t.sp4 }}>
        {(['work', 'search', 'settings'] as const).map((id) => (
          <Button key={id} variant={tab === id ? 'primary' : 'ghost'} accessibilityLabel={`Tab ${id}`} accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)}>
            {id === 'work' ? 'Work' : id === 'search' ? 'Search' : 'Settings'}
          </Button>
        ))}
      </View>
    </ScreenContainer>
  );
}
