import { type Count, type Coverage, type CoverageLabels, describeCoverage } from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { Empty, x } from '../ui/kit';
import { CountText, PartialBanner, type PartialLabels } from './states';

// SearchResults is a result list that says what it searched and how much of it answered (carrier for CB-04). The header
// names the scope, the number of results (a number only when the owner counted; unknown otherwise), and the coverage; a
// partial answer shows a banner, and an empty list over a partial answer says that nothing was found in the sources that
// answered, never that nothing exists.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp5 },
  head: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.sp7, rowGap: t.sp2, color: t.fg2 },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp4 },
  item: { display: 'grid', gap: t.sp2, paddingBlock: t.sp4, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: t.border },
  title: { fontWeight: t.fwEmph, overflowWrap: 'anywhere', color: t.fg },
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: '28px',
    color: t.accentText,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  snippet: { color: t.fg2, overflowWrap: 'anywhere' },
  meta: { display: 'flex', flexWrap: 'wrap', gap: t.sp5, color: t.fg3, fontSize: t.fs1 },
});

export type SearchResult = { id: string; title: string; href?: string; snippet?: ReactNode; source: string; scope?: string };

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
  /** Names the results region, for example "Search results". */
  'aria-label': string;
  results: SearchResult[];
  /** What was searched, in the product's words ("Project Alpha, all branches"). */
  scope: string;
  /** The number of matches, when the owner could count; unavailable otherwise. */
  total: Count;
  coverage?: Coverage;
  labels?: Partial<SearchResultsLabels & PartialLabels & CoverageLabels>;
};

export function SearchResults({ results, scope, total, coverage, labels, ...rest }: SearchResultsProps) {
  const l = { ...defaultSearchResultsLabels, ...labels };
  const partial = coverage ? describeCoverage(coverage, labels) : null;
  return (
    <section aria-label={rest['aria-label']} {...stylex.props(s.root)}>
      <div {...stylex.props(s.head)}>
        <span>{l.scope(scope)}</span>
        <span>
          <CountText count={total} unit={total.state === 'observed' ? l.results : undefined} />
        </span>
        {partial ? <span {...stylex.props(x.muted)}>{partial.text}</span> : null}
      </div>
      {coverage ? <PartialBanner coverage={coverage} labels={labels} /> : null}
      {results.length === 0 ? (
        partial?.partial ? (
          <Empty title={l.nonePartialTitle}>{l.nonePartialBody}</Empty>
        ) : (
          <Empty title={l.noneTitle} />
        )
      ) : (
        <ol {...stylex.props(s.list)}>
          {results.map((r) => (
            <li key={r.id} {...stylex.props(s.item)}>
              <span {...stylex.props(s.title)}>
                {r.href ? (
                  <a href={r.href} {...stylex.props(s.link)}>
                    {r.title}
                  </a>
                ) : (
                  r.title
                )}
              </span>
              {r.snippet ? <span {...stylex.props(s.snippet)}>{r.snippet}</span> : null}
              <span {...stylex.props(s.meta)}>
                <span>{`${l.source}: ${r.source}`}</span>
                {r.scope ? <span>{r.scope}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
