# Navigation shell and command palette

Ticket rice-ui-v1/17. The web `AppShell`, `RailNav`, `TopBar`, `StatusLine` and `CommandPalette` with its shortcut registry; the
native `useNavigationOptions`, `AppShell` and `CommandPalette`. The headless parts are in `@moabualruz/rice-ui-core/shell`:
`createShortcutRegistry`, `parseShortcut`, `formatShortcut`, `arrangePalette`, `createPaletteSearch`. The router, the words and the
product's identity stay in the product: they arrive as props and slots (no `Whoami` and no `shortId` in the shell).

## What the shell does for accessibility

- Landmarks: `header`, `nav`, `main`, `aside` (a modal Drawer below 1440 px) and a status group; a skip link is the first tab stop and
  moves focus to `main`.
- On navigation (when `navigationKey` changes) the document title is set (`Frontier - Rice Observe`), the `PageHeading` takes focus (main
  when the page has none) and a polite status announces the new title. The first render is a load and moves nothing.
- In the narrow layout the closed rail is inert. Opening it makes the background inert and keeps Tab and Shift+Tab inside.
  Escape and a press on the backdrop return focus to the toggle. Choosing a destination focuses the new page.
- Logical properties only; at 320 px nothing scrolls sideways (the `reflow` gate runs over every shell story).
- `RailNav` is one tab stop (the current link) with Up, Down, Home and End; `aria-current="page"` marks the current destination.

## Command palette: React Aria Autocomplete, cmdk not needed

The ticket asked for a prototype on React Aria Components `Autocomplete` with a ListBox first, and `cmdk` 1.1.1 (MIT, last published
2025-08) only if the prototype failed a stated criterion. Criteria, all met by the prototype (`CommandPalette.tsx`):

| Criterion | Result |
| --- | --- |
| The input keeps focus while the arrows mark a row; Enter runs it; outside input composition, Escape closes at once and focus returns to the opener | `e2e/shell.spec.ts` (Chromium) and `palette.test.tsx`; the marked row is `aria-activedescendant` |
| Sections, recent items first, a per-section limit with no query | `arrangePalette` (core, table tests) |
| Async server results with loading, empty and error states, the newest request winning | `createPaletteSearch` with `usePaletteSearch` (core; a new `search` function keeps the running search) and the status line of the palette: Searching, N results, No match, an alert |
| Mod+K, conflict detection, the keyboard hint of the product on each row | `createShortcutRegistry`: identical keys, or a single key that is the first chord of a sequence, in one scope throw `shortcut-conflict` |
| axe clean in 3 themes x 2 modes at 320, 768 and 1280 px | the all-stories gate over the `shell-*` stories (Open, Closed, WithRecent, Searching, FoundOnServer, LongText, Dense) |
| No new dependency | React Aria Components is already pinned; cmdk brings four Radix packages (`@radix-ui/react-dialog`, `-id`, `-primitive`, `-compose-refs`) |

A new `search` function does not search again, because an inline one is new on every render; the next query asks the newest one. When
the scope of the search changes, for example another team, give the palette a new `key`, or the rows of the old scope stay.

Two behaviors needed code on top of the library: Escape in a React Aria search field first clears its text, so the palette captures
Escape outside input composition and closes at once, and an empty `ListBox` renders an unnamed `role="option"` when given
`renderEmptyState`, so the palette renders its own status line instead. The decision is recorded here; `cmdk` is not installed.

## Native

`useNavigationOptions` returns the `stack` and `tabs` option objects in the token colors for expo-router 57.0.25 or React Navigation; the
router is not a rice-ui dependency (it stays in the app). `AppShell` applies the safe-area insets the app reads from
`react-native-safe-area-context`. `CommandPalette` is the native command palette equivalent, over the same headless model; the manifest marks
the web palette `unavailable` on native and names it. The playground screen `NavScreen` (`EXPO_PUBLIC_RICE_SCREEN=nav`) shows the shape of
an app: a header, three tabs and the search route.

The native palette announces the result count, empty state or failure once per completed query.
A new query with the same count gets its own announcement. On Android the live region reads changed text.
The palette announces the result directly when the text stays the same and for all completed queries on iOS.

## Keyboard hints beside an action

`KeyboardHint` (web and native, one contract) shows the keys of an action only while the caller passes `evidence="physical"`. The default
`unknown`, and `touch`, render nothing. The component detects no device and adds no listener: the product decides what it knows and passes
it again when that changes. A wide screen, a user agent or an open software keyboard is no evidence of a physical keyboard.

```tsx
<Button onPress={openSearch}>{words.openSearch}</Button>
<KeyboardHint shortcut="Mod+K" platform={platform} evidence={evidence} spoken={{ apple: words.commandK, other: words.controlK }} />
```

- Put the hint beside the action, never inside it and never as its condition: the action stays, with the same name and press, on touch.
- `spoken` is the product's translation of the same keys for both platforms. Screen readers read it once and never the key caps, so do not
  repeat the keys in the action's name or in `aria-keyshortcuts`.
- The caps of a combination keep their left to right order in a right to left page; the hint itself follows the page.
- Registering the keys stays with `createShortcutRegistry`. `Kbd` and `Hints` are unchanged and always visible.

## Observe parity (read-only checkout at e72ad69)

Sources: `web/src/shell/Rail.tsx`, `TopBar.tsx`, `StatusLine.tsx`, `web/src/views/Palette.tsx`, `web/src/App.tsx`, and the palette behaviors
of rice-observe-build issue 48.

| Observe behavior | rice-ui | Status |
| --- | --- | --- |
| Palette opens on / and Cmd+K | `useCommandPalette` binds Mod+K; "/" is registered by the product with the same registry (single keys are ignored while typing) | matched |
| Groups with caps labels (Items, Scopes, People, Go to) | sections with caps headers; the sections themselves are the product's | matched |
| A visible selected row | surface ring on the marked row | matched |
| Hint footer (move, open, close) and scrim | footer with Kbd hints, scrim from the modal | matched |
| Focus returns to what opened it; Esc closes | modal overlay restores focus; Escape closes at once outside input composition | matched |
| Items found by the search op as you type, "See all results" row | `search` prop, debounced, newest wins, rows after the local ones; "See all" is a row the product adds | matched |
| Opens on the ready work (an async `suggest` for an empty query) | `recent` and the product's sections only; an async empty-query suggestion is not a prop | gap: a product passes suggestions as sections it fetched itself |
| A kind icon on each row and the group name right-aligned | label, description and the product's key hint; no icon, the section header names the group | gap: no row icon yet |
| Rail: scope tree with twisty, kind badges and counts | `RailNav` has groups, links, icons, counts; the scope tree stays the product's (`header` slot) | gap by design |
| Rail: nav groups with icon and count, the active entry as a ring, not an accent fill | same | matched |
| Rail overlay under 900 px | overlay, inert while closed, focus in and back, Esc | matched, and better (inert) |
| Top bar: toggle, wordmark, breadcrumb (hidden under 900 px), search that opens the palette | toggle in the shell; brand, breadcrumb and `SearchButton` slots | matched |
| Top bar: theme select, mode toggle, identity chip | the product's actions slot | gap by design: no shared theme controls yet |
| Status line: mode chip, readout, key hints, hidden under 900 px | `StatusLine` | matched |
| Drawer: standing column at 1440 px and wider, overlay below | standing aside, modal Drawer below (focus trap) | matched |
| Bottom fleet strip | the `statusLine` slot | gap by design: product content |
| Skip link, page heading focus, title announcement | present | new in rice-ui; Observe has none |

## Evidence

All local, 2026-10-13, this MacBook.

- Core: `shortcuts.test.ts` and `palette.test.ts`.
- Web unit and axe (jsdom): `packages/web/src/shell/shell.test.tsx` and `palette.test.tsx` (19 tests).
- Web real browser: `packages/web/e2e/shell.spec.ts` (8 specs: skip link, rail roving and heading focus with the title, 320 px with no
  horizontal scroll, the overlay rail and Escape, the detail drawer trap and focus return, the palette from the button and from
  Mod+K, a server search) and the all-stories gate over the `shell-*` stories with `STORY_FILTER='^shell-'` (axe, reflow, target size,
  forced colors, reduced motion). Three layout defects were found by the gate and fixed: a long label scrolling the palette list
  sideways, the rail grid not shrinking, and the search button's shortcut overflowing the bar at 320 px.
- Native unit (RNTL): `packages/native/src/shell/shell.test.tsx` (6 tests).
- Maestro navigation flow `apps/native-playground/.maestro/navigation.yaml` on the nav screen (release builds): Android emulator exit 0, 29
  steps; iPhone 17 simulator exit 0, 27 steps; logs and screenshots in `docs/prototype-evidence/shell/`. The flow opens the search route,
  filters, navigates by a row, switches tabs by a row, and shows the no-match state. Earlier attempts failed on flow details, not on the
  components: a text match on the field's own value, the Android keyboard covering the tab bar, and an iOS selection callout over a row.
