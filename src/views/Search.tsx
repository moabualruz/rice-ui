import * as stylex from '@stylexjs/stylex';
import { useCallback, useState } from 'react';

import { type Item } from '../lib/api';
import { t } from '../tokens/tokens.stylex';
import { Button, x } from '../ui/kit';
import { ItemView } from './ItemView';

// SearchView is the search results page (#/search?q=): the query field in the head, then the search
// op's hits as the shared list screen with kind facets (a segment per kind with its count), so the
// table, the status segments and the row keys (arrows, Home, End, Enter) are the ones every list has.
// ArrowDown in the field moves into the results. The palette's "See all results" lands here.
const s = stylex.create({
  form: { display: 'flex', gap: t.sp4, alignItems: 'center' },
  input: { minWidth: '16rem' },
});

export function SearchView({
  q,
  onQuery,
  search,
  reload = 0,
  scopeTitle,
  selectedId,
  onSelect,
}: {
  q: string;
  // onQuery puts a new query in the URL, which renders this page again with it.
  onQuery: (q: string) => void;
  reload?: number;
  search: (q: string) => Promise<Item[]>;
  scopeTitle?: string;
  selectedId?: string;
  onSelect?: (it: Item, show?: boolean) => void;
}) {
  const [typed, setTyped] = useState(q);
  const query = q.trim();
  const load = useCallback(() => (query ? search(query) : Promise.resolve([])), [query, search, reload]);
  const form = (
    <form
      role="search"
      {...stylex.props(s.form)}
      onSubmit={(e) => {
        e.preventDefault();
        onQuery(typed.trim());
      }}
    >
      <input
        type="search"
        aria-label="Search"
        placeholder="Search items by title, id or field"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown') return;
          // The results table owns row movement: hand it the key, and it selects and focuses a row.
          const table = document.querySelector('main table');
          if (!table) return;
          e.preventDefault();
          table.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        }}
        {...stylex.props(x.input, s.input)}
      />
      <Button type="submit" variant="primary">
        Search
      </Button>
    </form>
  );
  return (
    <ItemView
      title={query ? `Results for "${query}"` : 'Search'}
      scopeTitle={scopeTitle}
      load={load}
      queryDeps={[query, search]}
      empty={query ? `No match for "${query}"` : 'Type a word to search'}
      selectedId={selectedId}
      onSelect={onSelect}
      actions={form}
      kindFacets
      selectFirst
    />
  );
}
