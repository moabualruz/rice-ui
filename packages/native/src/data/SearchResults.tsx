import { defaultSearchResultsLabels, type SearchResultsProps } from '@moabualruz/rice-ui-core/contracts';
import { describeCoverage } from '@moabualruz/rice-ui-core/data';
import { Linking, Pressable, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { CountText, EmptyState, PartialBanner } from './states.tsx';

// SearchResults is a result list that says what it searched and how much of it answered (carrier for CB-04), the native side
// of the web SearchResults: the header names the scope, the result count (a number only when counted) and the coverage; a
// partial answer shows a banner, and an empty list over a partial answer says nothing was found in the sources that answered.

// SearchResults takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { SearchResult, SearchResultsLabels, SearchResultsName, SearchResultsProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultSearchResultsLabels };

export function SearchResults(props: SearchResultsProps) {
  const { results, scope, total, coverage, labels } = props;
  const t = useTheme();
  const l = { ...defaultSearchResultsLabels, ...labels };
  const partial = coverage ? describeCoverage(coverage, labels) : null;
  return (
    <View accessibilityLabel={props.accessibilityLabel ?? props['aria-label']} testID="search-results" style={{ gap: t.sp5 }}>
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
            {typeof r.snippet === 'string' || typeof r.snippet === 'number' ? (
              r.snippet === '' ? null : (
                <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{r.snippet}</Text>
              )
            ) : (
              (r.snippet ?? null)
            )}
            <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{[`${l.source}: ${r.source}`, r.scope].filter(Boolean).join(', ')}</Text>
          </View>
        ))
      )}
    </View>
  );
}
