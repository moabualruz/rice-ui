import { type NativeTheme, nativeTheme } from '@moabualruz/rice-ui-tokens/native';
import type { ThemeMode, ThemeName } from '@moabualruz/rice-ui-tokens/values';
import { createContext, type ReactNode, useContext, useMemo } from 'react';

// The native theme is the plain style object generated from the same token source as the web StyleX
// variables (packages/tokens). Components read it with useTheme(); a ThemeProvider picks the theme and mode.

const Context = createContext<NativeTheme>(nativeTheme('observatory', 'dark'));

export function ThemeProvider({ theme = 'observatory', mode = 'dark', children }: { theme?: ThemeName; mode?: ThemeMode; children: ReactNode }) {
  const value = useMemo(() => nativeTheme(theme, mode), [theme, mode]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useTheme = (): NativeTheme => useContext(Context);

export type { ThemeMode, ThemeName };
