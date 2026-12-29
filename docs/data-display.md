# Data display, empty, error and loading states

Ticket rice-ui-v1/18. Web `DataTable`, `FilterBar`, `SavedViewMenu`, `Pagination`, `LoadMore`, `EmptyState`, `ErrorState`,
`PartialBanner`, `CountText`, `RedactedValue`, `DownloadAction`, `SearchResults`; native `DataTable` (selection, pull to
refresh, load more, states) and the native counterparts of the state components. The headless vocabulary is
`@moabualruz/rice-ui-core/data`.

## The vocabulary (core)

- `ViewState`: search, filters, sort, columns (order, hidden, widths) and density. `serializeView` writes versioned JSON with
  a fixed key order, `parseView` checks every field, `restoreView` fits a stored view to the columns a table has now and
  names the ones it lost. `createSavedViews` keeps named views in any storage (browser localStorage, AsyncStorage, a test
  double); every storage call is inside try and catch and answers a stable error code (`storage-unavailable`, `corrupt`,
  `invalid-name`, `not-found`) instead of throwing.
- Selection helpers (`selectionState`, `toggleSelection`, `toggleSelectAll`, `describeSelection`): select all selects the rows
  loaded, and "All 50 loaded rows selected" is never worded as all rows while more exist on the server.
- `Count` and `describeCount`: zero only for an observed zero; an unavailable count is the unknown word (doc 50).
- Cursor paging for the api/v1 page object (`pageTotal`, `firstPage`, `pagerNext`, `pagerPrevious`, `pageWindow`): the total
  is an integer or "unknown", never an invented number, and the text says "total: unknown" when it cannot count.
- `ApiError`, `describeError`: the api/v1 error object shown as returned (message verbatim, class, code, correlation id as the
  request id, required scopes, offending fields); `describeCoverage` (partial coverage, built on `formatRatio`);
  `describeRedaction`; `describeExport`.

## Virtualization: React Aria Virtualizer, measured

`node bench/virtual-scroll.mjs [runs] [cpu throttle]` opens the web `Virtualized` story (React Aria `Virtualizer` with
`TableLayout`, 10,000 rows) and the bench-only `TanStackVirtualGrid` story (`@tanstack/react-virtual` 3.14.15, MIT, a hand
written `role="grid"`, kept as a dev dependency for this measurement) and scrolls each top to bottom in 400 animation
frames. Chromium 1280x800 on this MacBook, 5 runs, medians:

| | React Aria Virtualizer | TanStack Virtual |
| --- | --- | --- |
| 1x CPU: frame median, p95 | 16.7 ms, 16.8 ms | 16.7 ms, 16.7 ms |
| 1x CPU: frames over 33 ms, long tasks | 2, 0 | 0, 0 |
| 4x CPU throttle: frame median, p95 | 50.1 ms, 83.4 ms | 16.7 ms, 16.8 ms |
| 4x CPU throttle: long tasks | 232 (16.4 s) | 0 |
| rows in the DOM at the end, aria-rowcount, last row reached | 12, 10001, job-10000 | 19, 10001, job-10000 |

A raw React Aria `Table` in a `Virtualizer` (no rice-ui code) gives the same 4x result, so the cost is the library's
layout over 10,000 rows, not the wrapper; at 2,000 rows it is 16.7 ms with no long task at 4x.

Decision: the web `DataTable` uses React Aria's `Virtualizer`. Equal at 1x; it brings arrow, Home and End navigation,
selection, sorting and a true `aria-rowindex` from the library, which the TanStack grid would have to get from code owned
here. Its cost shows only above a few thousand rows on a slow device; api/v1 caps a page at 1000 rows, so 10,000 rows exist
only through load more, and a product that accumulates more than about 5,000 rows on slow hardware should page instead of
append. The numbers are measurements on this host, not targets. `TanStackVirtualGrid` stays as a bench story (axe passes on
it too) and is not a component.

Windowed rows keep the fixed height for their density. When a cell contains multiple actions or a reason for a
disabled action, the web table measures that cell and expands its row to fit.

## Components

| Web | Native | Notes |
| --- | --- | --- |
| `DataTable` | `DataTable` | One contract (`DataTableProps` in `@moabualruz/rice-ui-core/contracts`). Sort, single or multiple selection with select-all, a row action, an opt-in search (`enableGlobalFilter: true` on a column) with a matching status, `processing="remote"` for rows the owner already sorted and filtered, reveal by row id, a card layout for phones (`layout`), restricted and partial states, a freshness line, row actions with denial reasons, pages and column toggles, view state. Web adds resize, column visibility and order, sticky header, density and windowing. Native adds pull to refresh. |
| `FilterBar`, `SavedViewMenu` | none | Native shares the view state and the saved view store; its filters live in a Drawer of the product's own screen. |
| `Pagination`, `LoadMore` | `Pagination`, `LoadMore` | With `onLoadMore`, the `DataTable` footer offers a button when more rows are available, even if a search hides every loaded row. Set `autoLoadMore={false}` for manual paging. Pass `loadMoreError` to show a retry button and `loadMoreLabels` to customize the text. |
| `EmptyState`, `ErrorState`, `PartialBanner`, `Skeleton` | same names | Empty is an observed zero; an unavailable source is unknown or an error, never empty. |
| `CountText`, `RedactedValue`, `DownloadAction` | same names | Carriers for CB-11 (redacted export and its download). |
| `SearchResults` | `SearchResults` | Carrier for CB-04: scope, count, coverage, partial banner, honest empty state. |

On the web, when the final page replaces a focused Load more or retry button, `LoadMore` focuses the end message.
`DataTable` focuses the first new row in display order if one is available, otherwise the end message.
When a search hides every result, the matching count receives focus instead.
Loading a page while focus is elsewhere leaves focus in place.

## The view in the route

`viewRouteParams(view, selected, { prefix })` and `readViewRouteParams(params, { prefix })` in `@moabualruz/rice-ui-core/data` carry
the search, sort, product filters, column order, hidden columns, density and the selected row ids as query parameters, so
a link or a reload returns to the same rows. Column widths stay in the saved view. A malformed parameter falls back to the
empty value of that field only.

## Evidence

Filled from the runs below (local, one device image each; hosted CI runs no device flows).

All local, 2026-10-12 and 2026-10-13, this MacBook.

- Core: `packages/core/src/dataView.test.ts` and `listStates.test.ts`, 58 tests (view round trip and refusal table, saved views over a
  throwing, rejecting and corrupt storage, selection, counts, page windows, cursor paging, API error, coverage, redaction).
- Web unit and axe (jsdom): `packages/web/src/aria/DataTable.features.test.tsx` and `packages/web/src/data/*.test.tsx`.
- Web real browser: `packages/web/e2e/data.spec.ts` (8 specs: windowed 10,000 rows with `aria-rowcount` 10001 and 12 rows in the DOM,
  arrow keys through rows that were not in the DOM, select all by pointer and by Space, a column resized by dragging with the
  width in the view, hidden and ordered columns, a sticky header, the filter bar landmark and the Columns panel, a saved view
  stored and applied) and the all-stories gate over the new stories with `STORY_FILTER` (axe in 3 themes x 2 modes at 320, 768
  and 1280 px, reflow, target size, forced colors, reduced motion).
- Native unit (RNTL): `packages/native/src/data/data.test.tsx` and `DataTable.features.test.tsx`.
- Maestro list flow `apps/native-playground/.maestro/list.yaml` on the list screen (`EXPO_PUBLIC_RICE_SCREEN=list`, release builds):
  Android emulator exit 0, 24 steps, 28 s; iPhone 17 simulator exit 0, 24 steps, 29 s; logs and screenshots in
  `docs/prototype-evidence/data-display/`. The flow sorts by a header, selects a row, selects all (worded "All 6 loaded rows
  selected" while more exist), clears, loads the next page by the footer button, and pulls to refresh. The iOS pull needs a slow
  long drag (1800 ms, 45 percent to 95 percent of the screen); a 600 ms drag did not trigger the refresh control, which is the
  XCUITest gesture, not the component. The loading, error, partial and search result states are in the catalog flow (the
  catalog cases `DataTable/loading`, `DataTable/failed`, `PartialBanner`, `SearchResults/partial`, `SearchResults/emptyPartial`).
- TalkBack 16 (`apps/native-playground/a11y/android-list-scenarios.sh`, 5 checks, 0 failures): the traversal is the status lines,
  the summary, "Select all, Check box, not checked", the column headers, then for each row the box ("Select job-1, Check box"), the
  name with its row and column and the value; choosing a row speaks "1 selected" and the select-all box then reads "mixed".
  Verbosity preset `pref_verbosity_preset_value_high` before and after.
- VoiceOver (`ios-list-scenarios.sh`, 1 check, 0 failures): heading, status lines, summary, select all, the two headers, then box, name
  and value per row. Focus targets only (label and frame).
- Regression of the ticket 01 oracles after the DataTable change (component screen, release builds): TalkBack
  `android-scenarios.sh` 0 failures; VoiceOver `ios-scenarios.sh` one failure on the first run and every other check passing, S1 "focus order is
  heading, five buttons, chart, three column headers, then row cells": the 13th stop was `2210` instead of `420`, in a run that
  overlapped other host work. The same walk rerun alone (`ios-voiceover.sh walk 12`) gives exactly the expected 13 stops
  (`regression-ios/ios-s1-walk-rerun.tsv`), the two XCUITest audits exit 0, and the S3 row order oracles pass. The failed run
  is kept in `regression-ios/ios-s1-walk.tsv`; it is a VoiceOver cursor timing result, not a changed order.
