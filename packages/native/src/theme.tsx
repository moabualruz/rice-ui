import { type BrandValues, NATIVE_TARGET_MIN, type NativeTheme, nativeTheme } from '@moabualruz/rice-ui-tokens/native';
import { type DensityName, densities, platforms, type ThemeMode, type ThemeName } from '@moabualruz/rice-ui-tokens/values';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// The native theme is the plain style object generated from the same token source as the web StyleX
// variables (packages/tokens). Components read it with useTheme(); a ThemeProvider picks the theme, mode and density,
// and may take a product brand (the values `rice-tokens brand` writes in <brand>.brand.values.ts), layered in the
// resolver order: base, theme, brand, mode, density. Changing any prop re-themes the tree at runtime.
//
// Reduced motion: the web zeroes the --dur-* tokens under prefers-reduced-motion; here the provider reads
// AccessibilityInfo (the system "reduce motion" setting, kept live through its change event) and the theme's
// durations are 0 while it is on. useReduceMotion() exposes the flag for animations that are not duration
// based (a spring, a Reanimated worklet).

const DURATIONS = ['durFast', 'durBase', 'durDrawer'] as const;

const Context = createContext<NativeTheme>(nativeTheme('observatory', 'dark'));
const MotionContext = createContext(false);

export function ThemeProvider({
  theme = 'observatory',
  mode = 'dark',
  density = 'comfortable',
  brand,
  reduceMotion,
  children,
}: {
  theme?: ThemeName;
  mode?: ThemeMode;
  density?: DensityName;
  brand?: BrandValues;
  // reduceMotion overrides the system setting (tests, or an in-app preference).
  reduceMotion?: boolean;
  children: ReactNode;
}) {
  const [system, setSystem] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (live) setSystem(on);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystem);
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  const reduce = reduceMotion ?? system;
  const value = useMemo(() => {
    // The native touch floor follows the platform: 44 pt on iOS, 48 dp on Android (NATIVE_TARGET_MIN in the tokens).
    const base = nativeTheme(theme, mode, { density, brand, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    return reduce ? { ...base, ...Object.fromEntries(DURATIONS.map((k) => [k, 0])) } : base;
  }, [theme, mode, density, brand, reduce]);
  return (
    <MotionContext.Provider value={reduce}>
      <Context.Provider value={value}>{children}</Context.Provider>
    </MotionContext.Provider>
  );
}

export const useTheme = (): NativeTheme => useContext(Context);

/**
 * DensityScope re-scopes the control size tokens of the enclosing theme to one density for its subtree (the web does the
 * same with data-density). Kit internal: PageDiagnostics renders its controls compact with it.
 */
export function DensityScope({ density, children }: { density: DensityName; children: ReactNode }) {
  const parent = useContext(Context);
  const value = useMemo(() => {
    // The same layers as nativeTheme: the density, its platform values, then the native touch floor.
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    const scoped = { ...parent, ...densities[density], ...platforms[density][platform] };
    return { ...scoped, targetMin: Math.max(Number(scoped.targetMin), NATIVE_TARGET_MIN[platform]) };
  }, [parent, density]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// useReduceMotion is true while the system (or the provider's override) asks for reduced motion.
export const useReduceMotion = (): boolean => useContext(MotionContext);

export type { BrandValues, DensityName, ThemeMode, ThemeName };
