import { Button, type ThemeMode, type ThemeName, ThemeProvider, useTheme } from '@moabualruz/rice-ui-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import manifest from '../../../packages/web/src/manifest/components.json';

import { CASES } from './cases';
import { nativeComponents } from './coverage';
import META from './meta.json';
import screens from './screens.json';

// The owned native catalog (ticket rice-ui-v1/11, fallback B): lists the native components from the component manifest
// (components.json, ticket 09), with a theme and mode switcher and a case picker. Everything a Maestro flow needs is on
// screen as text: "Component: X", "Case: Y", "Theme: T", "Mode: M". Selected through EXPO_PUBLIC_RICE_SCREEN=catalog.
const THEMES: ThemeName[] = ['observatory', 'atelier', 'terminal'];
const MODES: ThemeMode[] = ['dark', 'light'];
const NATIVE = nativeComponents(manifest.components as Parameters<typeof nativeComponents>[0]);
const OWN_SCREEN = new Set(Object.values(screens).flat());
// The catalog lists the short components; the ones in screens.json have a screen of their own (the same Catalog over a list).
const DEFAULT_COMPONENTS = NATIVE.filter((name) => !OWN_SCREEN.has(name));
const caseNames = (name: string) => Object.keys(META[name as keyof typeof META] ?? {});

function Body({
  theme,
  mode,
  onTheme,
  onMode,
  components,
  title,
}: {
  theme: ThemeName;
  mode: ThemeMode;
  onTheme: () => void;
  onMode: () => void;
  components: string[];
  title: string;
}) {
  const t = useTheme();
  const [component, setComponent] = useState(components[0] as string);
  const [caseName, setCaseName] = useState(caseNames(components[0] as string)[0] as string);
  const cases = caseNames(component);
  const render = CASES[component]?.[caseName];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: t.sp6, gap: t.sp4 }}>
        <Text role="heading" style={{ color: t.fg, fontSize: t.fs5, fontWeight: '700' }}>
          {title}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
          <Button onPress={onTheme}>{`Theme: ${theme}`}</Button>
          <Button variant="ghost" onPress={onMode}>{`Mode: ${mode}`}</Button>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
          {components.map((name) => (
            <Button
              key={name}
              accessibilityLabel={name === 'Button' ? 'Button component' : name}
              variant={name === component ? 'primary' : 'default'}
              onPress={() => {
                setComponent(name);
                setCaseName(caseNames(name)[0] as string);
              }}
            >
              {name}
            </Button>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
          {cases.map((c) => (
            <Button key={c} variant={c === caseName ? 'primary' : 'ghost'} onPress={() => setCaseName(c)}>
              {`case ${c}`}
            </Button>
          ))}
        </View>
        <Text style={{ color: t.fg2 }}>{`Component: ${component}`}</Text>
        <Text style={{ color: t.fg2 }}>{`Case: ${caseName}`}</Text>
        <View key={`${component}/${caseName}`} testID="catalog-case" style={{ borderWidth: 1, borderColor: t.border, borderRadius: t.rMd, padding: t.sp6 }}>
          {render ? render() : <Text style={{ color: t.danger }}>No case</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function CatalogScreen({ screen }: { screen?: keyof typeof screens }) {
  const components = screen ? (screens[screen] as string[]).filter((name) => NATIVE.includes(name)) : DEFAULT_COMPONENTS;
  const title = screen ? `Rice UI native ${screen}` : 'Rice UI native catalog';
  const [theme, setTheme] = useState<ThemeName>('observatory');
  const [mode, setMode] = useState<ThemeMode>('dark');
  return (
    <SafeAreaProvider>
      <ThemeProvider theme={theme} mode={mode}>
        <Body
          theme={theme}
          mode={mode}
          components={components}
          title={title}
          onTheme={() => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] as ThemeName)}
          onMode={() => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length] as ThemeMode)}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export const Catalog = () => <CatalogScreen />;
// The catalog over the viewers (Diff, LogViewer, Timeline), selected with EXPO_PUBLIC_RICE_SCREEN=viewers.
export const ViewersCatalog = () => <CatalogScreen screen="viewers" />;
// The catalog over the graph components (GraphOutline, ExplainTree, ImpactPreview), selected with EXPO_PUBLIC_RICE_SCREEN=graph.
export const GraphCatalog = () => <CatalogScreen screen="graph" />;
export const FederationCatalog = () => <CatalogScreen screen="federation" />;
// The catalog over the authoring editors (WorkflowAuthoring, DecisionAuthoring), selected with EXPO_PUBLIC_RICE_SCREEN=editors.
export const EditorsCatalog = () => <CatalogScreen screen="editors" />;
