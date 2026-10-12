import type { NativeTheme } from '@moabualruz/rice-ui-tokens/native';
import { type ReactNode, useMemo } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme.tsx';

// Navigation styling for the native apps (ticket rice-ui-v1/17). The router stays the app's: expo-router 57.0.25 (MIT) is not
// a rice-ui dependency, so nothing here imports it. rice-ui returns plain option objects in the shape expo-router's Stack and
// Tabs layouts take (and React Navigation's, which it wraps), already in the token colors, plus a container that applies the
// safe-area insets the app reads from react-native-safe-area-context.
//
//   <Stack screenOptions={useNavigationOptions().stack} />
//   <Tabs screenOptions={useNavigationOptions().tabs} />

export type StackOptions = {
  headerStyle: { backgroundColor: string };
  headerTintColor: string;
  headerTitleStyle: { color: string; fontWeight: '700'; fontSize: number };
  headerShadowVisible: false;
  contentStyle: { backgroundColor: string };
  /** The back button keeps its platform label; the title is what a screen reader hears first. */
  headerBackButtonDisplayMode: 'minimal';
};

export type TabsOptions = StackOptions & {
  tabBarStyle: { backgroundColor: string; borderTopColor: string; borderTopWidth: 1 };
  tabBarActiveTintColor: string;
  tabBarInactiveTintColor: string;
  tabBarLabelStyle: { fontSize: number; fontWeight: '600' };
};

export function navigationOptions(t: NativeTheme): { stack: StackOptions; tabs: TabsOptions } {
  const stack: StackOptions = {
    headerStyle: { backgroundColor: t.surface },
    headerTintColor: t.fg,
    headerTitleStyle: { color: t.fg, fontWeight: '700', fontSize: t.fs3 },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: t.bg },
    headerBackButtonDisplayMode: 'minimal',
  };
  return {
    stack,
    tabs: {
      ...stack,
      tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.border, borderTopWidth: 1 },
      tabBarActiveTintColor: t.accentText,
      tabBarInactiveTintColor: t.fg3,
      tabBarLabelStyle: { fontSize: t.fs1, fontWeight: '600' },
    },
  };
}

/** useNavigationOptions returns the stack and tab options for the current theme and mode; it changes only when they do. */
export function useNavigationOptions() {
  const t = useTheme();
  return useMemo(() => navigationOptions(t), [t]);
}

// convention-ok: safe area insets are the device's physical edges, as react-native-safe-area-context reports them
export type Insets = { top: number; right: number; bottom: number; left: number };

export type ScreenContainerProps = {
  /** From useSafeAreaInsets (react-native-safe-area-context), which stays in the app. */
  insets?: Partial<Insets>;
  /** False leaves the top inset to a header the router draws. */
  withTopInset?: boolean;
  children: ReactNode;
  testID?: string;
};

/** ScreenContainer fills the screen in the theme background and keeps the content out of the notch, the home indicator and the system bars. */
export function ScreenContainer({ insets, withTopInset = true, children, testID }: ScreenContainerProps) {
  const t = useTheme();
  return (
    <View
      testID={testID ?? 'screen'}
      style={{
        flex: 1,
        backgroundColor: t.bg,
        paddingTop: withTopInset ? (insets?.top ?? 0) : 0,
        paddingBottom: insets?.bottom ?? 0,
        // convention-ok: the notch and the system bars are physical edges, not the reading direction
        paddingLeft: insets?.left ?? 0,
        // convention-ok: see paddingLeft
        paddingRight: insets?.right ?? 0,
      }}
    >
      {children}
    </View>
  );
}
