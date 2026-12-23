# rice-ui component standard

Owner decision of 2026-11-28. The decision record with its rationale and the option survey lives in rice-kb (effort
`wayfinder-rice-products`); this page is the rule set the repository enforces.

## The rule

1. **One public API per component.** A component has one name and one props contract on every platform. Variants are
   props, not new names. A platform that does not offer the component says so in the manifest (`unavailable` with a
   reason that names the alternative); it never ships the same capability under another name.
2. **Two renderers behind the contract.** Web and Tauri: React Aria Components for behavior, StyleX for styling
   (`packages/web`). iOS and Android: React Native core accessibility props first, then the native code paths of
   `@rn-primitives/*`, then `@expo/ui` where a platform control is the better answer (`packages/native`).
3. **One token source.** W3C Design Tokens Format Module 2025.10 JSON is the single token source,
   from which the generator emits the CSS variables, the StyleX constants and the React Native values. The source is
   `packages/tokens/design/rice.resolver.json` (see `packages/tokens/README.md`).
4. **React Strict DOM is not the base.** It is not a public dependency of any package. It may appear later only inside a
   private primitive implementation, and only with the StyleX version the kit pins.
5. **Kit-level i18n and RTL.** Components take user-visible words from a small message provider contract with English
   defaults; products supply their own catalogs. Components mirror in right-to-left layouts. Fonts carry an Arabic
   fallback (token work). The contract is `docs/i18n.md`.
6. **UI only.** Workflow and decision engines live in their own shared repository, not here.

## Files of a component

| File | Holds | May import |
| --- | --- | --- |
| `packages/core/src/contracts/X.contract.ts` | `XProps` (the props type), label types and English copy defaults | React types, core models; no platform module, no JSX |
| `packages/core/src/contractsEntry.ts` | re-exports every contract as `@moabualruz/rice-ui-core/contracts` | contract files |
| `packages/web/src/**/X.tsx` | the web renderer: `export function X(props: XProps)` | tokens, core, StyleX, React Aria |
| `packages/native/src/**/X.tsx` | the native renderer: `export function X(props: XProps)` | tokens, core, React Native, rn-primitives, Expo UI |

A renderer takes exactly `XProps`: it does not add, drop or retype a prop. A behavior that only one platform has is a
prop of the contract that the other renderer documents as ignored, or it is not part of the public API.

Each package index keeps exporting `X`, `XProps` and the label defaults, so products import from one package per
platform as before.

## The drift guard

`npm run check:manifest` (`scripts/manifest.mjs`, CI `ci` phase) fails when:

- a manifest `counterpart` names a component with another name;
- a component offered by both packages has no `contract` on either entry, or different ones, and is not listed in
  `packages/web/manifest/contract-baseline.json`;
- a contract file is missing, does not export its props type, or that type is not exported through
  `@moabualruz/rice-ui-core/contracts`;
- a renderer file does not import the props type from the contracts subpath or does not annotate its exported component
  with exactly that type (the TypeScript compiler then holds both renderers to the same props);
- the baseline grows, lists a converted or unpaired name, repeats a name or is unsorted.

The baseline lists the components that are offered by both packages and are not converted yet. Converting one means:
move the props type into a contract file, make both renderers take it, add `contract` to the component file in
`manifest/components/` (each implementation names its renderer file) and
remove the name from the baseline in the same change.

## Renames of 2026-11-28

Nine names drifted between the packages. Each now has one name; where both names were in use, the web name won.

| Native before | Web | One name | Note |
| --- | --- | --- | --- |
| `Button` (pointed at `ActionButton`) | `Button`, `ActionButton` | `Button` | Native `Button` pairs with web `Button` on one contract (`packages/core/src/contracts/Button.contract.ts`). `ActionButton` folded into `Button` and stays as a deprecated alias (see below). |
| `Sheet` | `Drawer` | `Drawer` | |
| `DataList` | `DataTable` | `DataTable` | `listColumnHelper` became `columnHelper`. |
| `Hint` | `Tooltip` | `Tooltip` | |
| `PagedList` | `VirtualList` | `VirtualList` | `PagedList` stays as a deprecated alias: four product mobile clients import it. |
| `ActionMenu` | `Menu` | `Menu` | |
| `SearchScreen` | `CommandPalette` | `CommandPalette` | |
| `ScreenContainer` | `AppShell` | `AppShell` | |
| `NavigationOptions` (pointed at `AppShell`) | none | `NavigationOptions` | A native-only router helper; web and Tauri are `unavailable` with the reason. |

The web-only fallbacks that pointed at another native name (`ComboBox`, `Empty`, `Failed`, `Popover`, `SearchField`,
`TextArea`) are now `unavailable` on native, with the native alternative named in the reason.

Status of the nine: seven were renamed, `NavigationOptions` was reclassified as native-only, and the `Button` pair is one
component on one contract.

### The Button fold

Coordinator decision of 2026-11-28. Web `Button` and `ActionButton` are one `Button`:

- Web: a plain HTML button on static StyleX classes, so it stays in the strict-CSP subset (docs/CSP.md). It takes the
  React Aria style props (`onPress`, `isDisabled`, `isPending`, `small`, `variant`, `aria-*`) and still accepts
  `onClick`, `disabled`, `type` and `title`.
- Overlays (`Dialog`, `Drawer`, `ConfirmDialog`, `Popover`, `Menu`, `Tooltip`) render a `Button` trigger as an internal,
  unexported React Aria button with the same look and props, and wrap a host element trigger in React Aria `Pressable`
  (or `Focusable` for a `Tooltip`), so open state, focus return and ARIA keep working.
- Native: the same `ButtonProps`, with the props products pass today (`disabled` as an alias of `isDisabled`,
  `onLongPress`, `accessibilityLabel`, `accessibilityHint`, `accessibilityState`, `testID`, `ref`). A prop only one
  platform can honour is documented in the contract and ignored by the other renderer.
- `ActionButton` and `ActionButtonProps` are deprecated aliases of `Button` and `ButtonProps`, kept because products
  import them. 3.0.0 still has them; they go in a later major version.

Migration for a product: rename the native imports per the table; props and behavior are unchanged. Historical evidence
records under `docs/prototype-evidence/` keep the names they were recorded with. Removing six native exports is a
breaking change; they went with 2.0.10, and 3.0.0 is the major version that names them (docs/upgrade-3.0.0.md).

Migration notes per affected product (checked on 2026-11-28 against the main checkouts of the product repositories):

| Product | Uses | Action on the next rice-ui upgrade |
| --- | --- | --- |
| Rice Observe mobile, Rice Catalog mobile, Rice Index mobile, Rice Edit mobile | native `PagedList` | None required: the alias stays; move to `VirtualList` when convenient. |
| Competitive carriers CB-02 (review), CB-05 (index), CB-11 and CB-13 (observe, review), CB-14, CB-16, CB-18, CB-26, CB-27 | native `DataList` as the carrier | The carrier is now native `DataTable` (same component, renamed atomically in `packages/web/manifest/competitive.json`). A product that imports `DataList` or `listColumnHelper` renames them to `DataTable` and `columnHelper`; no product main checkout imports them today. |
| Any product | native `ActionMenu`, `Hint`, `Sheet`, `SearchScreen`, `ScreenContainer` | Rename to `Menu`, `Tooltip`, `Drawer`, `CommandPalette`, `AppShell`; no product main checkout imports them today. |
| Rice Catalog web (36 files), Rice Review web (41), Rice Edit web (19), Rice Observe web (1) | web `Button` with `onClick`, `disabled`, `type`, `variant`, `small`, `aria-label`, `autoFocus`; `ActionButton` with `onPress`, `isDisabled` | None required: every prop in use is in the contract. Prefer `onPress` and `isDisabled`, and `Button` over `ActionButton`, when touching a call site. |
| Rice Index web (13 files) | web `Button` with `onClick`, `disabled`, `type`, `variant`, `small`, `aria-label`, and one `className` (`BuildsPanel.tsx`, `generation-select`) | Move the `generation-select` styling to a wrapper or a product class on the parent: the contract has no `className` (the StyleX classes are the look). Everything else is unchanged. |
| Rice Catalog, Rice Observe, Rice Index, Rice Edit and Rice Review mobile | native `Button` with `onPress`, `disabled`, `variant`, `testID`, `accessibilityLabel`, `accessibilityState` | None required. `disabled` stays an alias of `isDisabled`; `accessibilityState.busy` also blocks presses now, like `isPending`. A handler typed with a press event parameter must drop the parameter: the contract handler takes none. |
| Any web product using `xstyle` or other HTML attributes on `Button` | none found in the main checkouts | `xstyle` and arbitrary HTML attributes are gone: one contract on both platforms. |

## DataTable contract of 2026-11-28

`DataTable` is converted: `DataTableProps<T>` in `packages/core/src/contracts/DataTable.contract.ts`, with columns as
TanStack Table v9 column definitions over one shared feature set (`DataTableFeatures`). Core imports the TanStack types
only, as an optional peer dependency. The web names won where the two packages differed.

| Native before | Now | Note |
| --- | --- | --- |
| `accessibilityLabel` | `aria-label` | The root still sets the accessibility label. |
| `emptyLabel` (string) | `empty` (node; a string renders as text) | Defaults to `labels.empty`. |
| `refreshing` | `isRefreshing` | Same pull to refresh spinner. |
| `selectionLabels.selectAll`, `selectionLabels.selectRow(label)` | `labels.selectAll`, `labels.selectRow` (`Select {label}`) | `selectionLabels` keeps the summary words. |
| `labels.row(n)`, `labels.column(n)`, `labels.announceSorted(column, direction)` | templates `row {n}`, `column {n}`, `Sorted by {column}, {direction}` | Message keys must be strings (docs/i18n.md). |
| Skeleton name `Loading` | `labels.loading` (`Loading rows`) | The same word as on web. |

Web callers keep their props; `initialSorting` is typed as `SortEntry[]` (the same `{ id, desc }` shape). New on both
platforms: `selectionMode="single"`, `onRowAction`, `reveal`, `layout` (`table`, `cards`, `auto`), `processing` and the opt-in
search over `view.search` (a column sets `enableGlobalFilter: true`). Then `restricted`, `coverage` (a PartialBanner), `freshness` (a FreshnessBadge line), `rowActions` with `deniedReason`, `page` with `onPageChange` and `totalRows`, and `columnToggles` (a column opts out with `enableHiding: false`); on Android the revealed row stays above the soft keyboard. No product main checkout imports the native
`DataTable` today.

## Look-alike components that stay separate

One name per job (rule 1). Two components that draw a row of toggle buttons stay separate when their jobs and
semantics differ; this table records the decision so a later change does not fold them by appearance.

| Components | Job | Semantics | Decision |
| --- | --- | --- | --- |
| `Seg` (web) and `PageNavigation` (web and native) | `Seg` filters the content of one view (a status filter with counts); `PageNavigation` switches between the named views of a page | `Seg` is a `group` of independent `aria-pressed` buttons, each its own tab stop, inside the content; `PageNavigation` is a `nav` landmark holding a `toolbar` with one tab stop and arrow-key focus | Separate, checked on 2026-11-29. A filter inside a `nav` landmark would announce navigation that is not there, and a view switch without the landmark would hide page navigation from landmark lists. `Tabs` is the third relative: it owns its panels. |
