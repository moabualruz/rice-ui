import {
  arrangePalette,
  createPaletteSearch,
  defaultPaletteLabels,
  type PaletteItem,
  type PaletteLabels,
  type PaletteSearchState,
  type PaletteSection,
  paletteRowCount,
} from '@moabualruz/rice-ui-core/shell';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, SectionList, Text, TextInput, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// CommandPalette is the native counterpart of the web command palette (the palette itself is unavailable on touch): a full
// screen with a search field over the same headless model, so the rows are filtered, ranked, grouped and worded as on the
// web: recent items first with no query, the product's sections filtered by the query, a server search (debounced, the
// newest request wins) after them, and the states Searching, N results, No match and the failure. The app puts it in a
// route; choosing a row calls onSelect and the app navigates.

export type CommandPaletteProps = {
  sections: PaletteSection[];
  recent?: PaletteItem[];
  search?: (query: string, signal: AbortSignal) => Promise<readonly PaletteSection[]>;
  debounceMs?: number;
  emptyLimit?: number;
  onSelect: (item: PaletteItem) => void;
  autoFocus?: boolean;
  labels?: Partial<PaletteLabels> & { recent?: string };
};

const idle: PaletteSearchState = { status: 'idle', query: '', sections: [] };

export function CommandPalette({ sections, recent, search, debounceMs, emptyLimit, onSelect, autoFocus = true, labels }: CommandPaletteProps) {
  const t = useTheme();
  const l = { ...defaultPaletteLabels, recent: 'Recent', ...labels };
  const [query, setQuery] = useState('');
  const engine = useMemo(() => (search ? createPaletteSearch({ search, debounceMs }) : null), [search, debounceMs]);
  useEffect(() => () => engine?.dispose(), [engine]);
  const found = useSyncExternalStore(
    (listener) => engine?.subscribe(listener) ?? (() => {}),
    () => engine?.getState() ?? idle,
    () => idle,
  );
  const arranged = useMemo(
    () => arrangePalette({ query, sections, recent, recentTitle: l.recent, emptyLimit, found: found.status === 'idle' ? [] : found.sections }),
    [query, sections, recent, l.recent, emptyLimit, found],
  );
  const rows = paletteRowCount(arranged);
  const searching = found.status === 'loading';
  const failed = found.status === 'error' ? found.error : undefined;
  const status = failed ? l.error(failed.message) : searching ? l.searching : query.trim() === '' ? '' : rows === 0 ? l.empty : l.results(rows);

  return (
    <View style={{ flex: 1 }} testID="search-screen">
      <TextInput
        role="searchbox"
        accessibilityLabel={l.title}
        placeholder={l.placeholder}
        placeholderTextColor={t.fg3}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        value={query}
        onChangeText={(value) => {
          setQuery(value);
          engine?.setQuery(value);
        }}
        style={{
          minHeight: 48,
          margin: t.sp5,
          paddingHorizontal: t.sp5,
          borderWidth: 2,
          borderRadius: t.rMd,
          borderColor: t.borderStrong,
          backgroundColor: t.surfaceSunk,
          color: t.fg,
          fontSize: t.fs3,
        }}
      />
      {status ? (
        <Text
          role={failed ? 'alert' : 'status'}
          accessibilityLiveRegion={failed ? 'assertive' : 'polite'}
          style={{ color: failed ? t.danger : t.fg2, fontSize: t.fs2, paddingHorizontal: t.sp5, paddingBottom: t.sp3 }}
        >
          {status}
        </Text>
      ) : null}
      <SectionList
        sections={arranged.map((section) => ({ ...section, data: section.items }))}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text
            accessibilityRole="header"
            style={{ color: t.fg3, fontSize: t.fs1, fontWeight: '600', textTransform: 'uppercase', paddingHorizontal: t.sp5, paddingTop: t.sp5, paddingBottom: t.sp2 }}
          >
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => (
          <Pressable
            role="button"
            accessibilityLabel={item.description ? `${item.label}, ${item.description}` : item.label}
            onPress={() => onSelect(item)}
            style={({ pressed }) => ({ minHeight: 52, justifyContent: 'center', paddingHorizontal: t.sp5, backgroundColor: pressed ? t.surface2 : 'transparent' })}
          >
            <Text style={{ color: t.fg, fontSize: t.fs2 }}>{item.label}</Text>
            {item.description ? <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{item.description}</Text> : null}
          </Pressable>
        )}
      />
    </View>
  );
}
