import { defaultSearchResultsLabels, type SearchResultsProps } from '@moabualruz/rice-ui-core/contracts';
import { describeCoverage } from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { Empty, x } from '../ui/kit';
import { bp } from '../ui/media.stylex';
import { CountText, PartialBanner } from './states';

// SearchResults is a result list that says what it searched and how much of it answered (carrier for CB-04). The header
// names the scope, the number of results (a number only when the owner counted; unknown otherwise), and the coverage; a
// partial answer shows a banner, and an empty list over a partial answer says that nothing was found in the sources that
// answered, never that nothing exists.

// SearchResults takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { SearchResult, SearchResultsLabels, SearchResultsName, SearchResultsProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultSearchResultsLabels };

const s = stylex.create({
  root: { display: 'grid', gap: t.sp5 },
  head: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: t.sp7,
    rowGap: t.sp2,
    paddingBlockEnd: t.sp3,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
    color: t.fg2,
  },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp4 },
  item: { display: 'grid', gap: t.sp2, paddingBlock: t.sp4, borderBlockEndWidth: '1px', borderBlockEndStyle: 'solid', borderBlockEndColor: t.border },
  title: { fontWeight: t.fwEmph, overflowWrap: 'anywhere', color: t.fg },
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: '28px',
    color: { default: t.accentText, [bp.hover]: { default: t.accentText, ':hover': t.accent } },
    textDecorationLine: { default: 'none', [bp.hover]: { default: 'none', ':hover': 'underline' } },
    textUnderlineOffset: '2px',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  snippet: { color: t.fg2, overflowWrap: 'anywhere' },
  meta: { display: 'flex', flexWrap: 'wrap', gap: t.sp5, color: t.fg3, fontSize: t.fs1 },
});

export function SearchResults(props: SearchResultsProps) {
  const { results, scope, total, coverage, labels } = props;
  const l = { ...defaultSearchResultsLabels, ...labels };
  const partial = coverage ? describeCoverage(coverage, labels) : null;
  return (
    <section aria-label={props['aria-label'] ?? props.accessibilityLabel} {...stylex.props(s.root)}>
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
