# Upgrade to 3.0.0

For a product on 1.0.x or 2.0.x. All five packages move together, at exactly 3.0.0.

## What 3.0.0 is

The components of 3.0.0 are those of 2.0.10, plus one repair of `IconButton` (section 3). 2.0.10 was packed on 2026-12-17
from a source that already held the changes listed in the changelog under 3.0.0, and its changelog entry did not name
them. They break the 1.0.x and 2.0.8 contracts, so they get a major version. A product on 2.0.10 changes the version numbers and nothing else.

Compared by the exported names of every typed entry point:

| From | tokens | core | web | native | editors |
| --- | --- | --- | --- | --- | --- |
| 1.0.3 | nothing gone | nothing gone | nothing gone | 18 names gone, see below | new package |
| 2.0.10 | same | same | same | same | same |

A name that stays can still have changed props. Sections 3 to 7 list the changes that a comparison of the typed props
of 1.0.3 and 3.0.0 found.

## 1. Versions and peers

- Set every `@moabualruz/rice-ui-*` dependency to `3.0.0`, exactly, and write the lock again.
- `@internationalized/date` 3.12.4, `marked` 18.1.2 and `react-aria` 3.53.1 come along with the web package. A strict
  bundle allow-list has to name them.
- A native product installs one new peer, `@react-native-community/datetimepicker` 9.1.0. `@rn-primitives/tabs` 1.5.2
  comes along and ships JSX: a Jest setup with `transformIgnorePatterns` adds `@rn-primitives` to the packages it
  transforms, or every test that imports the native package stops with `Unexpected token`.

## 2. Native names

Rename the import. The types follow the component (`SheetProps` is `DrawerProps`).

| 1.0.x | 3.0.0 |
| --- | --- |
| `ActionMenu`, `ActionMenuItem`, `ActionMenuSection` | `Menu`, `MenuItem`, `MenuSection` |
| `DataList`, `DataListColumns`, `DataListLabels` | `DataTable`, `DataTableColumns`, `DataTableLabels` |
| `dataListFeatures`, `listColumnHelper` | `dataTableFeatures`, `columnHelper` |
| `Hint` | `Tooltip` |
| `ScreenContainer` | `AppShell` |
| `SearchScreen` | `CommandPalette` |
| `Sheet` | `Drawer` |

`PagedList` stays as a deprecated alias of `VirtualList`. The changed props of `DataTable` are in
[STANDARD.md](STANDARD.md#datatable-contract-of-2026-11-28).

## 3. Icons (web)

`Icon` takes `name`, `size`, `tone` and `testID`. It has no `xstyle`, and `name` is the type `IconName`.

- A color is a `tone`: `current` (the default), `fg`, `muted`, `accent`, `success`, `warn`, `danger` or `info`. Any other
  style goes on an element around the icon; the glyph inherits its color.
- A product's own symbols still draw from `IconSprite`. For the type checker, declare the names:

  ```ts
  declare module '@moabualruz/rice-ui-core/icons' {
    interface IconRegistry {
      'k-Issue': true;
    }
  }
  ```

- A product with many call sites keeps them with one wrapper that takes a string and an `xstyle` and puts the style on a
  `span`. Rice Observe had 27 type errors after the upgrade; all were icons, and this wrapper resolved 25 of them.

`IconButton` has no `xstyle` and passes no other button attributes. `onClick`, `disabled`, `aria-pressed` and
`aria-expanded` still work and are deprecated: use `onPress`, `isDisabled`, `isPressed` and `isExpanded`. `aria-controls`
stays.

## 4. Buttons

- **No event argument, on web and native.** `Button`, `IconButton` and `ActionButton` call `onPress` and the deprecated
  `onClick` with nothing, and `onFocus` and `onBlur` of `Button` get nothing either. In 1.0.3 they got the event.
  `onClick={(e) => e.stopPropagation()}` is a type error now, and in a file with `any` it fails when the button is
  pressed. Handle the event on an element around the button.
- Web `Button` has no `xstyle`, no `className` and no arbitrary HTML attributes; put layout on the parent. The names
  `onClick`, `disabled`, `type` and `title` still work.
- `aria-pressed` and `aria-expanded` take only `true` and `false`, not `"mixed"` and not the text forms.
- `ActionButton` stays as a deprecated alias.

## 5. Text fields

| Before | Now |
| --- | --- |
| web `errorMessage` | `error`, a string; a function goes to `validate` |
| web `validate` that returns `true` or a list | returns a string, or nothing when the value is valid |
| web `description` as any node | a string |
| web `autoCorrect="off"` | `autoCorrect={false}` |
| web `type="password"` | `isMasked` |
| web `type="email"`, `"tel"`, `"url"` | `inputMode` with the same word |
| native `onChangeText` | `onChange` |
| native `keyboardType` | `inputMode` |
| native `secureTextEntry` | `isMasked` |
| native `onFocus`, `onBlur` | `onFocusChange` |

Other props of React Aria or of the native `TextInput` are no longer passed through. `SecretField` follows the same rules.

## 6. Charts

Native `LineChart` and `BarChart` need `yTitle` and `xTitle`, and `Histogram` needs `xTitle`. The native `LineChart` input
`values` with `accessibilityLabel` still works and is deprecated.

## 7. Explain tree

Native `ExplainTree` takes `expandedKeys` instead of `expandedIds`.

## 8. Check the result

1. Type check. Changed props show up there, with two exceptions: files with `any`, and attributes with a hyphen. TypeScript
   does not report an unknown `aria-*` or `data-*` attribute on a component, and the component drops it. Search for them on
   kit components and compare each with the contract in `@moabualruz/rice-ui-core/contracts`.
2. Unit tests, then the production build with your bundle limits.
3. Compare screenshots. Form fields take their height from the density tokens now: 44 px comfortable, 34 px compact.
4. Keyboard and screen reader checks for the screens with changed controls.

To go back, revert the product's pins and lock. Published versions stay available.
