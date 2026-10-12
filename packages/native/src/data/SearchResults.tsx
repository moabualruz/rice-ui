import { type Count, type Coverage, type CoverageLabels, describeCoverage } from '@moabualruz/rice-ui-core/data';
import { Linking, Pressable, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { CountText, EmptyState, PartialBanner, type PartialLabels } from './states.tsx';

// SearchResults is a result list that says what it searched and how much of it answered (carrier for CB-04), the native side
// of the web SearchResults: the header names the scope, the result count (a number only when counted) and the coverage; a
// partial answer shows a banner, and an empty list over a partial answer says nothing was found in the sources that answered.

export type SearchResult = { id: string; title: string; href?: string; snippet?: string; source: string; scope?: string };

export type SearchResultsLabels = {
  scope: (scope: string) => string;
  results: string;
  source: string;
  noneTitle: string;
  nonePartialTitle: string;
  nonePartialBody: string;
};
export const defaultSearchResultsLabels: SearchResultsLabels = {
  scope: (scope) => `Searched in ${scope}`,
  results: 'results',
  source: 'Source',
  noneTitle: 'No results',
  nonePartialTitle: 'No results in the sources that answered',
  nonePartialBody: 'Some sources did not answer, so a result may exist there.',
};

export type SearchResultsProps = {
  accessibilityLabel: string;
  results: SearchResult[];
  scope: string;
  total: Count;
  coverage?: Coverage;
  labels?: Partial<SearchResultsLabels & PartialLabels & CoverageLabels>;
};

export function SearchResults({ accessibilityLabel, results, scope, total, coverage, labels }: SearchResultsProps) {
  const t = useTheme();
  const l = { ...defaultSearchResultsLabels, ...labels };
  const partial = coverage ? describeCoverage(coverage, labels) : null;
  return (
    <View accessibilityLabel={accessibilityLabel} testID="search-results" style={{ gap: t.sp5 }}>
      <View style={{ gap: t.sp2 }}>
        <Text style={{ color: t.fg2, fontSize: t.fs2 }}>{l.scope(scope)}</Text>
        <CountText count={total} unit={total.state === 'observed' ? l.results : undefined} />
        {partial ? <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{partial.text}</Text> : null}
      </View>
      {coverage ? <PartialBanner coverage={coverage} labels={labels} /> : null}
      {results.length === 0 ? (
        partial?.partial ? (
          <EmptyState title={l.nonePartialTitle}>{l.nonePartialBody}</EmptyState>
        ) : (
          <EmptyState title={l.noneTitle} />
        )
      ) : (
        results.map((r) => (
          <View key={r.id} testID="search-result" style={{ gap: t.sp2, paddingBottom: t.sp4, borderBottomWidth: 1, borderBottomColor: t.border }}>
            {r.href ? (
              <Pressable role="link" accessibilityLabel={r.title} onPress={() => r.href && void Linking.openURL(r.href)} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: t.accentText, fontSize: t.fs2, fontWeight: '600' }}>{r.title}</Text>
              </Pressable>
            ) : (
              <Text style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>{r.title}</Text>
            )}
            {r.snippet ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{r.snippet}</Text> : null}
            <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{[`${l.source}: ${r.source}`, r.scope].filter(Boolean).join(', ')}</Text>
          </View>
        ))
      )}
    </View>
  );
}
