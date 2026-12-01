import { Button, type ThemeMode, type ThemeName, ThemeProvider, useTheme } from '@moabualruz/rice-ui-native';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthScreen } from './AuthScreen';
import { product } from './auth';

const themes: ThemeName[] = ['observatory', 'atelier', 'terminal'];

function Home({ name, mode, onTheme, onMode }: { name: ThemeName; mode: ThemeMode; onTheme: () => void; onMode: () => void }) {
  const theme = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* AuthScreen is the scroll view (AuthLayout); the home controls sit in its header slot. */}
      <AuthScreen
        header={
          <View style={{ gap: theme.sp4 }}>
            <Text testID="home-title" role="heading" style={{ color: theme.fg, fontSize: theme.fs5, fontWeight: '700' }}>
              Rice product home
            </Text>
            <Text style={{ color: theme.fg2 }}>Replace this shell with your product screens and its own API contract.</Text>
            <Text testID="theme-state" style={{ color: theme.fg }}>{`Theme: ${name}, ${mode}`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.sp4 }}>
              <Button testID="change-theme" onPress={onTheme}>
                Change theme
              </Button>
              <Button testID="change-mode" variant="ghost" onPress={onMode}>
                Change mode
              </Button>
            </View>
            <Text style={{ color: theme.fg2 }}>{`Product server: ${product.serverUrl}`}</Text>
          </View>
        }
      />
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    </SafeAreaView>
  );
}

export default function App() {
  const [name, setName] = useState<ThemeName>('observatory');
  const [mode, setMode] = useState<ThemeMode>('dark');
  return (
    <SafeAreaProvider>
      <ThemeProvider theme={name} mode={mode}>
        <Home
          name={name}
          mode={mode}
          onTheme={() => setName(themes[(themes.indexOf(name) + 1) % themes.length] as ThemeName)}
          onMode={() => setMode(mode === 'dark' ? 'light' : 'dark')}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
