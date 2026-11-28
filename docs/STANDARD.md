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
3. **One token source.** W3C Design Tokens Format Module 2025.10 JSON is the single token source; the generator emits the
   CSS variables, the StyleX constants and the React Native values from it (`packages/tokens`, see its README).
4. **React Strict DOM is not the base.** It is not a public dependency of any package. It may appear later only inside a
   private primitive implementation, and only with the StyleX version the kit pins.
5. **Kit-level i18n and RTL.** Components take user-visible words from a small message provider contract with English
   defaults; products supply their own catalogs. Components mirror in right-to-left layouts. Fonts carry an Arabic
   fallback (token work).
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
move the props type into a contract file, make both renderers take it, add `contract` to both manifest entries and
remove the name from the baseline in the same change.

## Renames of 2026-11-28

Nine names drifted between the packages. Each now has one name; where both names were in use, the web name won.

| Native before | Web | One name | Note |
| --- | --- | --- | --- |
| `Button` (pointed at `ActionButton`) | `Button`, `ActionButton` | `Button` | Native `Button` now pairs with web `Button`. `ActionButton` (the React Aria button) is still a second web button; folding it into `Button` changes the most used web props (`onClick` to `onPress`) and is tracked as follow-up work. |
| `Sheet` | `Drawer` | `Drawer` | |
| `DataList` | `DataTable` | `DataTable` | `listColumnHelper` became `columnHelper`. |
| `Hint` | `Tooltip` | `Tooltip` | |
| `PagedList` | `VirtualList` | `VirtualList` | `PagedList` stays as a deprecated alias: Rice Observe mobile imports it. |
| `ActionMenu` | `Menu` | `Menu` | |
| `SearchScreen` | `CommandPalette` | `CommandPalette` | |
| `ScreenContainer` | `AppShell` | `AppShell` | |
| `NavigationOptions` (pointed at `AppShell`) | none | `NavigationOptions` | A native-only router helper; web and Tauri are `unavailable` with the reason. |

The web-only fallbacks that pointed at another native name (`ComboBox`, `Empty`, `Failed`, `Popover`, `SearchField`,
`TextArea`) are now `unavailable` on native, with the native alternative named in the reason.

Migration for a product: rename the native imports per the table; props and behavior are unchanged. Historical evidence
records under `docs/prototype-evidence/` keep the names they were recorded with.
