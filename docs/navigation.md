# Page layout, tabs and Back

The page layout roles, `Tabs`, `Avatar`, the `Illustration` slot, Back ownership and the native platform hooks. Each
component has one contract in `@moabualruz/rice-ui-core/contracts` taken by the web and the native renderer
(`docs/STANDARD.md`).

## Page roles

| Component | Web | Native |
| --- | --- | --- |
| `PageHeading` (`level` 1 to 3) | `h1` to `h3`; level 1 carries `data-page-heading` and `tabIndex -1`, so `AppShell` moves focus to it after a navigation | `Text` with the header role at every level (React Native exposes no heading level) |
| `PageText` (`variant` body or support) | `p` that wraps anywhere | `Text` |
| `PageSection` (`label`, `readable`) | a named `section` (a region landmark) or a `div`; `readable` caps the width at the `measure` token | a `View`, a labelled group with a label; `readable` is ignored (a phone column is narrower than the measure) |
| `PageStatus` | a named `aside` with support text; the name is the `pageStatus.name` message ("Status") | a labelled summary |
| `PageNavigation` (`views`, `value`, `onChange`) | a named `nav` holding a toolbar of toggle buttons: one tab stop, arrow keys mirrored in right-to-left, Home and End; it selects and owns no panels (use `Tabs` for panels, `Seg` to filter a list) | a toolbar of buttons with the selected state |
| `ScrollRegion` (`label`, `maxHeight`, `role`) | a capped `section`, `article` or `div` that scrolls and takes focus while it scrolls; a `listbox` or `radiogroup` role stays on it | a labelled view around a nested `ScrollView` that owns the cap |
| `PageDiagnostics` (`label`) | a named section with `data-density="compact"` for fixture or debug controls | a labelled group inside a compact `DensityScope` (kit internal) |

Native roots set `direction` from the `I18nProvider` (`docs/i18n.md`). Sizes come from the density tokens (`controlSm`, `controlMd`, `targetMin`, `rAction`): the theme density (`data-density` on the web, `ThemeProvider density` on native) switches comfortable and compact, so no component takes a density prop.

## Tabs

`Tabs` owns its panels: only the selected one is mounted, selection can be controlled (`value`, `onChange`) or initialized with `defaultSelectedKey`. A tab can be
disabled, `isDisabled` disables the list and `readOnlyReason` shows the reason and ignores a selection.

- Web: React Aria `Tabs` with manual activation by default when `value` is set. Set `keyboardActivation` to choose either mode. Tab reaches the selected tab, arrow keys move focus (mirrored in
  right-to-left, Home and End to the ends), Enter or Space selects, so moving focus never swaps a panel under a draft.
- Native: `@rn-primitives/tabs` 1.5.2 on its native path (React Native views with the tablist, tab and tabpanel roles
  and the selected and disabled states).
- `@rn-primitives/tabs` ships JSX in its `dist`. Metro transforms it; a product running the native components under Jest adds `@rn-primitives/.*` to the `transformIgnorePatterns` allow-list, as `packages/native/jest.config.cjs` does.

### PortalHost

`Tabs` needs no `PortalHost`: `@rn-primitives/tabs` portals nothing (checked in its 1.5.2 native source). rice-ui's native
`Select`, `Menu` and `Dialog` are owned React Native components on `Modal` and need none either. Adopting a portalled
`@rn-primitives` part later (`select`, `dropdown-menu`, `dialog`, `popover`, `tooltip`) would require the product to mount
`<PortalHost />` from `@rn-primitives/portal` once at the app root, after its navigator; without it those parts render
nothing visible.

## Avatar and Illustration

`Avatar` displays the optional picture `src`. Without a loaded picture it draws up to two initials from the display name
(first and last word, with adjacent Arabic initials kept apart), or the `profile` glyph. Pass a pixel diameter or select
`sm`, `md` or `lg` (24, 32 or 40 pixels). It uses `name` as its accessible name unless `label` overrides it. Pass
`label={null}` for decoration inside an already named control. Native initials ignore system font scaling so they fit.

`Illustration` is the slot for a product drawing given as path data (`IllustrationDrawing`): hidden decoration at the
drawing's size or a given one. The kit ships no drawings.

## Back ownership

`@moabualruz/rice-ui-core/navigation` routes one Back request (the Android back button, an in-app Back control) to one
owner.

- `backOwners.reserve(kind, onBack)` and the hook `useBackOwner(kind, active, onBack)`: `overlay` and `menu` owners are in
  the foreground (the newest first); a `protected-draft` (unsaved work that asks before it is discarded) only takes Back
  when nothing is in front of it.
- `requestBack(navigate)`: an in-app Back control calls it; an owner takes the request, otherwise `navigate` runs.
- `startsAtBackEdge(x0, width, direction)` and `backSwipeTravel(dx, direction)`: the edge Back swipe starts at the
  leading edge (right in right-to-left).
- Native `Dialog` reserves Back while it is open and dismisses keyboard first: a Back with the keyboard open closes only
  the keyboard, and the Back that closed a keyboard within 500 ms does not also close the dialog.
- Native `Drawer` (an `overlay` owner) and `Menu` (a `menu` owner) follow the same keyboard-first order for Back and the
  escape gesture; their Close button and the backdrop still close them directly.
- `ConfirmDialog` (web and native) takes `revision`: when the identity of what is confirmed changes while it is open,
  Confirm becomes Review changes and a status says why, so a stale confirmation never commits (moved from AirFVR's
  `Confirmation`).
- Native `useHardwareBack()`: mount once near the app root; the Android back button closes an open keyboard, then goes
  to the foreground owner, and otherwise falls through to the navigator.

## Native platform hooks

| Hook | What it does |
| --- | --- |
| `useTextScale()` | The system text size factor (1 at the default size). |
| `useKeyboardInsetScroll()` | `ScrollView` props: on Android (edge-to-edge, where `adjustResize` no longer shrinks the view) bottom padding the height of the keyboard and a scroll that lifts the focused field above it; on iOS only the soft hide blur below. |
| `useBlurOnSoftKeyboardHidden()` | iOS: ends editing when a full software keyboard collapses to the shortcuts bar, so the next press is not swallowed by a re-inset. |
| `useHardwareBack()` | See Back ownership. |

The web has no counterparts: the browser owns text zoom and keyboard avoidance and has no hardware Back.

## Free open source checked first

Versions and licenses read from the npm registry on 2026-11-28.

| Need | Library | License | Decision |
| --- | --- | --- | --- |
| Tabs on the web | React Aria Components 1.22.1 `Tabs` | Apache-2.0 | Adopted. |
| Tabs on native | @rn-primitives/tabs 1.5.2 | MIT | Adopted; it pulls `@radix-ui/react-tabs` for its web path, which native never loads. |
| Avatar | @radix-ui/react-avatar 1.3.1, @rn-primitives/avatar 1.5.2 | MIT | Not adopted: the kit uses image primitives with its shared initials and sizing logic. |
| Back ownership | React Navigation 7.5.2 (`@react-navigation/native`) `usePreventRemove`, React Native `BackHandler` | MIT | Complementary, not a replacement: they stop a screen removal, not the order between an open overlay, a menu and a draft. Products keep using them for screen removal; `useHardwareBack` sits on `BackHandler`. |
| Keyboard insets | react-native-keyboard-controller 1.24.0 | MIT | Not adopted: a native module with its own build step; the kit needs only the Android edge-to-edge padding and the reveal offset. A product that already uses it can skip `useKeyboardInsetScroll`. |
