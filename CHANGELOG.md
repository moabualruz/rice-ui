# Changelog

All five packages (`@moabualruz/rice-ui-tokens`, `-core`, `-web`, `-native`, `-editors`) are versioned in lockstep and published
privately to the Nexus npm-hosted repository (`docs/publishing.md`).

## 3.8.0

Take this version if your product has its own brand file, compares counts, shows keyboard shortcuts, or is a site without React. No peer version changes.

**Generate your brand files again with this version** (`rice-tokens brand` or `rice-tokens preset`). A brand file from an older version does
not set the new roles: avatar, primary button hover and pressed, and danger button. They show the Rice values, or in a `ThemeRoot` the colors of the
page around it. A brand overlay that gives a fixed scale, such as a font size or a space, another value per theme or mode is refused. If you write
native brand values by hand, `targetMin` must be a number or a `rem` value; a text such as `"56"` now throws.

- Shared themes: the tokens package brings the brands `aqua` and `airfvr`. `rice-tokens preset aqua --out src/theme` writes the style sheet, the StyleX
  themes and the native values, and writes nothing when a contrast is too low. `airfvr` names the fonts Poppins and Unbounded, which your product must
  bring itself. See the [tokens guide](packages/tokens/README.md).
- New component `CountRows` (web and native): a few counts in rows, each with its label, the count itself and a bar. See [charts](docs/charts.md).
- New component `KeyboardHint` (web and native): the keys of an action, shown only when your product says that a physical keyboard is in use.
  See [the shell guide](docs/shell.md).
- A brand can fill the danger button, and Aqua does. Without a brand it stays outlined. **The Aqua hover and pressed colors and its black label in dark
  mode are candidates, not approved brand values.**
- Static style packages for sites without React: `rice-tokens static <skin>` writes one style sheet for `aurora`, `docs-aqua`, `atlas` or `graphite`.
  **The link hover, action hover and action pressed colors of `docs-aqua` are candidates, not approved brand
  values.** If you pass a sheet on, keep its header and add our `LICENSE` and `NOTICE`.
- `Button` takes a `leadingIcon`, a `Tabs` ref can focus the selected tab, and `ProgressIndicator` takes a size in pixels.
- The native package exports `useAnnounceStatus` and `useAnnounceError`. On Android your text must be in a live region; they speak only a repeated status there.
- Native buttons are at least 48 high and wide on Android (44 before) and do not shrink on press when reduced motion is on.
- A `ThemeRoot` without a brand inside a branded page sets the Rice font, size and space tokens again. Use `paint` if plain text in it must change its
  font too. On native, a compact part of a branded page keeps the brand.

## 3.7.1

Take this version if your product shows tables with pages, or serves its built files with `rice-ui-serve-static`. No peer version changes.

- When a refresh or a search leaves fewer rows, a table shows the last page that has rows and reports it. It said "No rows match" beside a total
  above zero.
- `rice-ui-serve-static` refuses a link that leads out of the served folder.

## 3.7.0

Take this version if your product shows an impact preview before a change, imports workflows, or keeps its own check for buttons that switch themselves
off. No peer version changes.

- `@moabualruz/rice-ui-web/catalog-checks` exports `switchedOffButtons`: it names every button that is disabled because its own call runs and so
  loses the keyboard focus.
- `ImpactPreview` empties the acknowledgement and the typed phrase when the impact on the screen changes.
- The preview of a workflow import and of a recovered draft calls a removal a removal; it named it an addition.

## 3.6.1

Take this version if your product reads live events, lets people type amounts, or saves views. No peer version changes.

- An `onStateChange` or `onError` that throws no longer ends the live connection. A very long retry delay is kept instead of being asked again at once.
- `useRealmSettings` stops loading when its settings are taken away, and `useLive` stops polling after a switch to `never`.
- `fieldMoney` reads `1,234` as a grouped number only when the groups fit. `0,5` and `1234,5` keep their value.
- `useConfigForm` no longer renders for ever with server problems. An object with its keys in another order is no change.
- A saved view gets an id of its own, also after a reload.
- Log search marks the right characters, the palette finds letters written with a combining mark and shows an error when its search throws,
  and a cut never splits a character.
- Forms show an error of the server beside a warning with the same code. An array is refused where an object is expected.
- The workflow editors show the restored value after undo and redo, and an import preview goes away when its text changes.
- A histogram keeps a given range whose edges are equal. A table stays reachable by keyboard after a change from cards.
- Phone: toasts go on after their region was removed while it was touched. A failed first read of an accessibility setting is handled.
- The published catalog checks tell the browser which mode to prefer. Before, `openStory` waited for ever in a product that follows the browser.
- Workspace dependencies: minimatch 11.0.28 (GHSA-p9q2-3w37-w9wr). The packages do not ship it.

## 3.6.0

Take this version if your product draws charts with values below zero, shows long diffs or timelines, or keeps its own copy of the catalog checks. No peer version changes.

- New export `@moabualruz/rice-ui-web/catalog-checks`: read the Storybook index, open a story in a theme and mode, and repeat an accessibility
  run once after the known race. Products can delete their copies. See [adoption](docs/ADOPTION.md).
- Several series below zero stay inside a diverging bar chart and stand beside each other. Before, they were stacked past the lower edge or hid
  one another.
- The native progress indicator says 100 percent only when the work is done.
- `maxPoints` counts the points of each series on its own. A changed limit of a diff or a timeline applies to the pages that are already open,
  and a limit below 1 gives the default.

## 3.5.1

Take this version for keyboard and screen reader use, and if people keep two windows open. No peer version changes.

- Narrow navigation keeps keyboard focus inside until dismissal returns it to the opener. On the web,
  moving between wizard steps or entering review focuses the new heading.
- Virtual tables allow extra height for action explanations and wrapped actions. When the focused
  Load more button disappears, focus moves to the first new table row or the completion message.
  If a search hides every row, focus moves to the match count.
- Rejected profile submissions on the web announce errors and focus the first invalid control.
  Removing a value keeps focus in the same group.
- Both app templates clear save feedback on edit and report each new save attempt. The native
  command palette announces completed searches even when consecutive queries have the same count.
- Workflow diagnostic buttons on the web include the visible explanation in their accessible names.
  Long web notifications scroll within the viewport and are reachable by keyboard.
- Native dialogs scroll above the keyboard. Dialogs, drawers and menus respect reduced motion.
- A refresh drops its result if another window cleared or replaced the stored credential. The final read and write
  are separate operations. See [shared session storage](docs/auth.md#shared-session-storage).
- Both app templates ignore account actions that finish after sign-out. A replacement session loads its own profile,
  and a late profile save cannot replace the sign-out message.
- Wizards reset when the draft key or backing storage changes. A store that you implement yourself must be one stable
  object per draft: a new object on every render restarts the wizard. Stores from `createDraftStore` are compared by key and storage. After a successful write, loading a draft sees
  later saves and removals from other windows.
- Capture the draft recovery callback `clear` at submission. Acceptance keeps later edits. Conflict review preserves
  unrelated typing and asks again when a reviewed value changes.
- Pagination stops after a failed refresh until the retained pages refresh successfully.
- Workflow undo and redo keep independent layout changes and restore the layout of returning nodes.
- After a pause or disconnection, live data stays stale until a new read succeeds.
- Escape during text composition keeps the command palette open and preserves the query.
- Changes to reduced motion and screen reader settings take precedence over delayed initial reads on native devices.

## 3.5.0

Take this version if your product shows times without a zone, pages through tables or keeps an event stream open. No peer version changes.

- Money fields keep incomplete amounts for correction. Blank numeric settings stay empty, and integer fields reject
  unsafe values. Forms and drafts preserve fields named `__proto__`;
  the value objects they hand over have no prototype, so ask them with `Object.hasOwn`.
- Overlapping saves and removals keep their order within a saved view store. Pagination stops on a repeated cursor
  even after its page has been evicted.
- A session-bound `useLive` pauses loading on sign-out. Late requests no longer affect another account or query.
- `subscribe` now reports a terminal `protocol` failure if a resume ID cannot be sent unchanged in `Last-Event-ID`.
  Use header-safe IDs on both ends.
- Freshness and timelines now treat timestamps without a zone as unknown. Federation sources with such timestamps
  are unavailable. Supply `Z` or a numeric offset for instants. Local date fields are unchanged.
- Tables keep paging and retry available when a search hides every row. Web tables now offer the paging button,
  and each denied action names its own reason. Native tables distinguish selected rows in view from the total.

## 3.4.1

Take this version if people change the account in your product, or if your clients renew their sign-in. No peer version changes.

- core: a session keeps its account. A late renewal of an earlier sign-in could store its token after the next person had signed in,
  and a refused renewal could sign that person out. Both belong to their own sign-in now, also with a slow token store.
- core: a stream that was refused while another request renewed the sign-in connects again. Before, live updates stopped for good.
- core: `invalidatePagedQueries` during the first load reads once more after the change. Before, the old answer stayed. A list whose
  server repeats a cursor ends with an error; its `hasNextPage` is false then.
- core: `subscribe` takes an `id` without data, and an empty one resets it.
- editors: typing does not replace a stored draft that is in conflict, and a draft of another revision cannot be restored. In Strict
  Mode an opened rule comes into view on a phone.
- web, native: `ConfirmDialog` asks again when it was closed from outside and opens for something else.
- native: the return of the screen reader focus is dropped when the overlay opened again or is gone.
- web: `PageNavigation` stays reachable with Tab when the focused view is removed, and forced colors underline the selected view.

## 3.4.0

Products on 3.3.0: raise the exact peers together with this version, npm refuses the others: `@tanstack/react-query` 5.108.9,
`shiki` 4.8.2, `@cfworker/json-schema` 4.2.0 and `ajv` 8.21.0; with the editors also `@stylexjs/stylex` 0.19.2, `@xyflow/react` 12.12.1
and `react-aria-components` 1.23.0. Take this version if a page keeps drafts or listens to an event stream.

- core: `subscribe` loses no event when `onEvent` fails: the ones that arrived together with it come again. Before, the whole
  packet counted as seen. A 401 on the stream first renews the credential once, as the product client does, when the session
  can; before, it signed the person out.
- core: a lost network is retried on a phone too. `expo/fetch` reports it as a plain `Error`, and the default retry rule only
  knew the `TypeError` of a browser.
- core: `useConfigForm` and `useWizard` show a new problem of the server on a field that was edited before. Until now only a
  field nobody had touched could show one.
- core: `useDraftRecovery` keeps the last words. What waits in the save delay is written when the form closes or shows another
  subject; before, it was lost. A form that is back at its start value removes the draft it saved itself; before, the old
  draft was offered at the next visit.
- editors: a request the person stops says "cancelled" in both authoring editors, and a stopped refresh no longer locks the
  document. Before, it said that validation, simulation or authority was unavailable. In the workflow editor a simulation or
  an inspection that works clears the error of the one before.
- editors, web and native: a workflow node without a saved position takes the next free cell. Before, it could lie hidden under
  another node. Saved positions never change.
- tokens and web: a key cap keeps its width, so the keys of a long shortcut no longer run into each other on a phone.
- web: `RecoveryCodes` shows its numbers inside the box, also right to left, where they were cut and the page scrolled
  sideways. `StatusLine` folds a long readout instead of cutting the key hints; it can now be higher than one line.
- web: the line of `Timeline`, the lines under the headers of `Diff` and `ExplainTree`, and the indent guide of `GraphOutline`
  are drawn. StyleX dropped their `border` shorthands without a word, so they never showed. `check:conventions` refuses such
  a shorthand now.
- web: the static server for a built catalog comes with the package as `rice-ui-serve-static FOLDER PORT`. A product can delete
  its copy of `serve-static.mjs`; the older copies end at a malformed address and keep files of aborted requests open.
- all: small versions of the base libraries, among them React Aria Components 1.23.0, oauth4webapi 3.8.9 and marked 18.4.4.

## 3.3.0

Products on 3.2.0: take this version if a page searches on the server through the command palette (first point).

- web and native: `CommandPalette` keeps a server search when it renders with a new `search` function, for example an inline
  one while the page around it updates. Before, the running search and its rows were lost and the typed text stayed. The
  search now also works in React's StrictMode. Both use the new hook `usePaletteSearch` in `@moabualruz/rice-ui-core/shell`.
- web: the shared style `x.select` holds a native select to its container. Before, it was as wide as its longest option and could
  push a page off a phone.

## 3.2.0

Forms with an optional date and time: check that saving is off while the date is not complete (first point).

- web and native: `DateField` and `DateTimeField` report a date that is not complete. Before, a form kept the last whole
  date, or no date at all, while part of another one stood on the screen. `DateField` now gives `""`, and
  `DateTimeField` gives a draft with `localDate: INCOMPLETE_DATE` (new in `@moabualruz/rice-ui-core/fields`), which
  `resolveDateTime` answers with `incomplete` and `committedDateTime` with `undefined`. The typed parts stay, and the
  field says what is missing once focus leaves it. Disable saving while `committedDateTime` is `undefined`, and do not
  read `localDate` as a date without `isLocalDate`.
- web: `DatePicker` calls `onChange(null)` as soon as its segments show no whole date, and leaves a named field out of its
  form meanwhile. The new label `incomplete` says so once focus leaves it. For an optional date `null` alone is not
  enough: do not save while the new `onPartialChange` is true.
- web: the words about a partial date appear after the mouse button is up, so the click on a button below still arrives.
- web: a re-render of the form no longer brings back a part that was just cleared.

## 3.1.0

Compare screenshots when you move to this version: your own styles now always beat those of the kit, so a rule of yours that
had no effect before can take effect.

- web and editors: the compiled classes and cascade layers have names of their own (`rui…` in `rice-ui-1` to `-8`,
  `rue…` in `rice-ui-editors-1` to `-8`). Before, a product that compiles its own StyleX styles shared the names with the kit; when the two
  numbered their layers differently, the kit's rules could beat the product's, for example a layout for wide screens.
  Import the kit's `stylex.css` before your own styles, as the adoption guide shows. Do not select kit classes by name.
- web: a `Dialog` whose `actions` render nothing has no action row; 3.0.1 left an empty one with a line above it.

## 3.0.1

**Security: products on 2.0.10 or 3.0.0 move to this version.** A masked field (a password or a token) of those versions could
show its text:

- on iPhone and Android, when the system text size is enlarged;
- on Android also at the normal text size, when the field asks for the e-mail, web address or phone keyboard;
- on web, when a product sets `isMasked` and `multiline` together.

Versions 1.0.3 and older do not change the field with the text size. But there too a product must not
set `secureTextEntry` together with `multiline`, nor on Android with one of those keyboards: the text is then readable.
This version changes no contract.

- web and native: a masked `TextField` always has one line. It stays on one line at every system text size, `multiline` is ignored on it, and on phones it uses only the keyboards that have a masked form (`text`, `numeric`, `decimal`). `LoginForm` and `UserProfileForm` use this field.
- build: the program of `rice-ui-tokens` is always executable after a build. Until now that depended on whether the checkout had been built before, so two builds of one commit could give two different archives.
- pack: the SBOM of a package names a vendored archive by its path in the repository. Every other local path stops the pack check.

## 3.0.0

The components of this version are those of 2.0.10. That package was packed on 2026-12-17 from a source that already held every change below, and its entry did not name them. They break the 1.0.x and 2.0.8 contracts, hence the major version. New since 2.0.10 are the `IconButton`, packages and workspace entries. Upgrade guide: `docs/upgrade-3.0.0.md`.

- web and native: `IconButton` takes `aria-pressed` and `aria-expanded` again, as deprecated aliases of `isPressed` and `isExpanded`, and `aria-controls` on web. 2.0.10 dropped them without a type error, because TypeScript does not check an unknown JSX attribute with a hyphen.
- native: `ExplainTree` takes `expandedKeys` instead of `expandedIds` (already in 2.0.10, not named until now).
- web and native: the press, focus and blur handlers of `Button`, `IconButton` and `ActionButton` get no event argument (already in 2.0.10).
- packages: `rice-tokens` names its program as `dist/cli.js`, and the web and editors packages are built with Vite 8.3.8.
- workspace dependencies: parse5 8.1.1, plist 5.2.2, css-select 7.0.0 for react-native-svg, glob 14.0.9 and minimatch 11.0.22 clear every high npm advisory. The moderate ones left are glob and minimatch inside the Jest tools; the packages do not ship them.
- auth: Keycloak before 26.1 registers through the `registrations` endpoint (`keycloakRequest` uses `prompt=create` only when discovery lists it; the Tauri template opens that sibling too); the user profile `locale` attribute is hidden and the theme sets it to the page language; `projectPublicLoginSettings` also drops a Keycloak 25 provider hidden through `config.hideOnLoginPage`. The real-Keycloak proof passes on Keycloak 26.8.2 and 25.0.6 (`docs/auth.md`).
- web auth (`docs/auth.md`): web renderers of the eleven authentication contracts in `@moabualruz/rice-ui-web`: `AuthLayout`, `LoginForm`, `IdentityProviderList`, `LocaleSwitcher`, `UserProfileForm`, `AuthNotice`, `PasswordUpdateForm`, `AuthCodeForm`, `OtpSetup`, `RecoveryCodes` and `AuthenticatorList`, with their `default*Labels`. With a `formAction` each form is a real HTML form (method post, the hidden fields, Keycloak's field names, named submit buttons) that turns busy after the post and refuses a second one without disabling any posted field; without one it calls `onSubmit` or `onSelect`. `UserProfileForm` renders every declarative user profile input type, multivalued values with add and remove, validation on blur through `validateProfileField` with server errors winning, and the password policy hints in words.
- native auth (`docs/auth.md`): `AuthLayout`, `LoginForm`, `IdentityProviderList`, `LocaleSwitcher`, `UserProfileForm` and `AuthNotice` renderers on the shared contracts, composed from the kit controls, for the in-app sign-in entry, profile and notice screens. Native never posts to Keycloak: `formAction`, `hiddenFields` and an action `name` and `value` are accepted and ignored; an action runs `onPress`, else opens its `href` with `Linking`. Core adds the `@moabualruz/rice-ui-core/auth/profile` subpath (the user profile model without the OIDC code, so a native Jest consumer does not load `oauth4webapi`).
- auth (`docs/auth.md`): new `@moabualruz/rice-ui-core/auth` subpath: realm settings from OIDC discovery, the public realm info and an optional product projection (`loadRealmSettings`, `useRealmSettings`, `projectPublicLoginSettings`, `parsePasswordPolicy`), the Keycloak declarative user profile model and validators (`normalizeUserProfile`, `validateProfileField`, `passwordPolicyChecks`), Keycloak redirect parameters per intent (`keycloakRequest`: `prompt=create`, forgot-credentials, `kc_idp_hint`, `kc_action`, `ui_locales`, `login_hint`), the embedded versus redirect table `AUTH_FLOWS`, `keycloakText` and the Account REST profile client `createAccountClient`. `buildAuthorizeUrl` takes `extraParams`. Contracts for AuthLayout, LoginForm, IdentityProviderList, LocaleSwitcher, UserProfileForm, AuthNotice, PasswordUpdateForm, AuthCodeForm, OtpSetup, RecoveryCodes and AuthenticatorList with their message scopes. New private `apps/keycloak-theme` (Keycloakify 11.16.4).
- core: `clearPagedQueries` resets every page query that still has an observer and removes only unobserved ones. It used to remove a query whose session was revoked (disabled, so counted as inactive) while it was still mounted; the later observer detach then scheduled a five minute gc timer the cache could no longer cancel, which kept test workers alive.
- web and native: `Button` and `ActionButton` folded into one `Button` on the shared `ButtonProps` contract (`@moabualruz/rice-ui-core/contracts`). Web `Button` stays a plain, strict-CSP-safe button and gains `onPress`, `isDisabled` and `isPending` (it still accepts `onClick`, `disabled`, `type` and `title`); `xstyle` and arbitrary HTML attributes are gone. Overlays render a `Button` trigger as an internal React Aria button, so triggers keep working. `ActionButton` and `ActionButtonProps` are deprecated aliases. Native `Button` takes the same props (`disabled`, `onLongPress`, `accessibilityHint`, `accessibilityState`, `testID` and `ref` included). Per-product notes in `docs/STANDARD.md`; the strict-CSP contract in `docs/CSP.md` now covers the shared props.
- TextField (breaking): one shared contract, `TextFieldProps` in `/contracts`, taken by both renderers; TextField leaves the contract baseline. Web: `errorMessage` becomes `error` (a string; a message function is gone, `validate` returns the message), React Aria-only props are gone, `type="password"` becomes `isMasked`, and `TextArea` takes `TextFieldProps` without `multiline`. Native: `onChangeText` becomes `onChange`, `keyboardType` becomes `inputMode`, `secureTextEntry` becomes `isMasked`, `onFocus` and `onBlur` become `onFocusChange`, and other TextInput props are no longer passed through. `SecretField` follows on both. Web form inputs (TextField, Select, ComboBox, date segments) take their height from `control-md` and their corner from `r-field`, so the comfortable density makes them 44 px (34 px compact); native TextField uses the same roles.
- fields: `focusId` on TextField, TextArea, DateField, DateTimeField and MoneyField with a headless focus registry (`createFocusRegistry`, `FocusRegistryProvider`, `useFocusTarget`, in `/fields`); native `useKeyboardInsetScroll` and `useBlurOnSoftKeyboardHidden`; native single-line TextField turns pasted line breaks into spaces and wraps at an enlarged system text size once editing ends.
- fields (`docs/forms.md`): new `DateField`, `DateTimeField` and `MoneyField` in web and native, each on one contract (`DateFieldProps`, `DateTimeFieldProps`, `MoneyFieldProps` in `/contracts`; MoneyField takes its decimals from `minorUnits`, then the owned ISO 4217 table `ISO_4217_MINOR_UNITS`, then 2, with `FieldProps`, the shared error and description contract). `TextField` on both platforms gains `normalize`, `onCommit` and `readOnlyReason` (`TextCommitProps`): the text is never rewritten while typed or composed and is normalized once on blur or on Enter outside an IME composition; native TextField also takes `isReadOnly` and `onFocusChange`, never raises a keyboard when read only, and shows a Done bar over an iPhone keypad. Native TextField is now always controlled internally (it still takes `value` or `defaultValue`). New core subpath `/fields` (date, zoned date-time, exact money and text models, `useTextCommit`) and, in the core index, the keyed draft store (`createKeyedDraftStore`, `planRecovery`, `createDraftSession`, `draftStorageKey`, `useDraftRecovery`) beside the unchanged `createDraftStore`. Migration: `@react-native-community/datetimepicker` 9.1.0 is a new peer of the native package (an SDK-bound pin; a native rebuild of the app), and `@internationalized/date` 3.12.4 a new runtime dependency of core and web.
- page and icons follow-ups (`docs/navigation.md`, `docs/icons.md`): `IconButton` is one contract on web and native (`IconButtonProps`: `onPress`, `isDisabled`, `isPressed`, `isExpanded`, `tone`; the web `onClick` and `disabled` stay as deprecated aliases, and the other DOM button attributes and `xstyle` are gone). New shared `PageNavigation`, `ScrollRegion` and `PageDiagnostics`. `ConfirmDialog` takes `revision` and asks for a review when it changes while open. Native `Drawer` and `Menu` dismiss the keyboard first and own in-app Back while open. `Tabs`, `IconButton` and `PageNavigation` size from the density tokens, so the comfortable and compact density switch applies to them. The icon glyph format gains fixed colors, linear and radial gradients, clips, transforms and opacity (`planGlyph`), so a product registers its own multi-color design-file sets; `docs/STANDARD.md` records why `Seg` and `PageNavigation` stay separate.
- icons (`docs/icons.md`): new `@moabualruz/rice-ui-core/icons` subpath with one typed glyph registry for web and native (`kitGlyphs`, `IconName`, `registerIcons` with an `IconRegistry` augmentation, `resolveIcon`). The rice-ui sprite names keep working and gain native drawings; 64 hand-drawn general glyphs and the logical names `back`, `previous`, `next`, `disclosure` and `forward`, which mirror in right-to-left. Web `Icon` now takes the shared `IconProps` contract (`name: IconName`, `size`, `tone`, `testID`) and draws inline SVG; its `xstyle` prop moved to the kit-internal renderer, and a name in no registry still draws from `IconSprite`. New native `Icon` on react-native-svg.
- page, tabs and Back (`docs/navigation.md`): new shared `PageHeading` (levels 1 to 3; web level 1 keeps the AppShell focus target), `PageText`, `PageSection`, `PageStatus`, `Tabs` (React Aria on web, `@rn-primitives/tabs` 1.5.2 on native, no PortalHost needed), `Avatar` (`avatarInitials` and `avatarMetrics` in core) and the `Illustration` slot, each on one contract. New `@moabualruz/rice-ui-core/navigation` subpath: Back ownership (`backOwners`, `useBackOwner`, `requestBack`) and edge Back helpers. Native `Dialog` reserves Back while open and dismisses keyboard first; new native `useHardwareBack`, `useTextScale`, `useKeyboardInsetScroll` and `useBlurOnSoftKeyboardHidden`.
- charts: `LineChart`, `BarChart`, `Histogram` and `StackedRatioBar` take one props contract from `@moabualruz/rice-ui-core/contracts` on web and native (`docs/charts.md`); `ChartSeriesInput` moved to `@moabualruz/rice-ui-core/charts` and both packages re-export it. Native `width` and `height` are documented native only layout props, ignored on web.
- native: `BarChart` gains `mode="diverge"` with the web meaning (first series above zero, the second below, both sides read as amounts, bands in the legend only).
- native: `LineChart` and `BarChart` now require `yTitle` and `xTitle`, and `Histogram` requires `xTitle`, as on web.
- native: the `LineChart` `values` and `accessibilityLabel` input is deprecated; it is normalized to the shared chart with one "Value" series over "Step" with the same accessible name. Native draws it bare, as before: the image element alone (no table toggle, legend or y title, 160 points high by default), so it stays one screen reader stop. Web accepts it too and draws the framed chart.
- charts: a negative reading extends the `LineChart` value axis below zero on web and native (`lineScale` in `@moabualruz/rice-ui-core/charts`), so it is drawn inside the plot instead of clipped; an end tick too close to zero to read apart is dropped.
- charts: threshold bands are clamped to the plot on both edges, so on a negative `LineChart` scale a band below zero keeps its height and a band past the scale stops at its edge (web and native).
- charts: the deprecated `LineChart` `values` input accepts `words`; `words.value` and `words.step` name its one series and x title. `Histogram` defaults its y title to `words.count`.
- core: `ChartLabels` gains `value` ("Value") and `step` ("Step"), the series name and x title of the deprecated LineChart input.
- config: `ConfigForm` and `Wizard` take one contract on web and native; both accept the name as `aria-label` or `accessibilityLabel` (`AccessibleName`, also behind `SearchResultsName`). `Wizard` `onDirtyChange` is documented as native only and ignored on web. `ConfigPreviewContext` moved to `/contracts`; both packages re-export it.
- federation: `FederationPanel` takes one contract on web and native; props are unchanged.

## 2.0.10

- web: selects surface their empty state, popovers stack above their surroundings, and table scroll regions are focusable.
- web: `CommandPalette` rows and the `Drawer` body join the tab order while they overflow, and `SearchResults` and `EvidencePanel` links keep accent text contrast on hover (underline marks the hover).
- This version is prepared for local Rice AI Gateway packages. It also holds the changes listed under 3.0.0.

## 2.0.8

- web: `EditHistoryControls` preserves visible button text in named Undo and Redo `aria-label` values when callers customize only visible labels, and non-resizable `DataTable` headers, cells, and row actions keep single-line scroll layout inside scrollable regions instead of crushing columns or wrapping actions mid-word.
- This version is prepared for local Rice AI Gateway packages.

## 2.0.7

- web: `SankeyChart` pairs a consumer-supplied weighted plot with keyboard-accessible node and connection selection.
- This version is prepared for local Rice AI Gateway packages.

## 2.0.6

- web: `AnimateInView` decides during its first render whether it can move, so under reduced motion, without
  IntersectionObserver or in a server render its content is visible on the very first frame; a catalog spec checks
  the first frame under reduced motion.

## 2.0.5

- web: `AnimateInView` shows its content as it is under reduced motion or without IntersectionObserver: no entrance
  keyframes and no stagger delay, so nothing starts at opacity 0.

## 2.0.4

Second review fixes on the harvested components.

- core: `formatJson` clamps its indent the way `JSON.stringify` does: a number is truncated and clamped to 0..10 spaces
  (NaN is 0, Infinity is 10), a string is cut to 10 characters.
- web: new `AnimateInView`, an entrance animation on scroll into view harvested from the rice-ai-gateway console, on the
  motion tokens and shown at once under reduced motion.

## 2.0.3

Review fixes on the harvested components.

- core: `formatJson` re-indents the token stream, so number literals (9007199254740993, 1e400) and strings with escapes
  stay exactly as written; `CodeEditor` Format uses it.
- web: `TagField` ignores Enter and separators while an input method is composing, and a pasted list replaces the
  selected draft text instead of being appended to it.
- web: `Markdown` keeps nested lists and other block children inside tight list items.

## 2.0.2

- web: catalog accessibility fixes on the harvested components: an `Avatar` with an empty name is decorative and hidden;
  `DatePicker` segments are 24 px targets; `Tabs` wrap instead of scrolling sideways and the panel is a 24 px focus stop;
  `Markdown` links are 24 px tall targets.

## 2.0.1

- web: `Markdown` sets its list markers (disc and decimal) itself, so a host stylesheet with a reset (Tailwind preflight)
  cannot remove them.

## 2.0.0

A major version because of the native renames below (`docs/STANDARD.md`). Not published; packed for rice-ai-gateway
only (`docs/publishing.md`).

- web: components harvested from the rice-ai-gateway console, each with stories, tests, an axe check and an `origin`
  record (`docs/ORIGIN.md`): `Tabs`, `Disclosure` and `DisclosureGroup`, `Card`, `Separator`, `Avatar`, `CopyButton`,
  `ProgressBar` (`variant` bar or ring), `PasswordField`, `PasswordStrength`, `TagField`, `DatePicker` (`granularity`
  day or minute), `CodeEditor` (JSON checking and formatting) and `Markdown` (marked tokens rendered as elements, raw
  HTML shown as text, only relative, http, https and mailto URLs). `Select` takes `selectionMode="multiple"`.
- web: `marked` 18.1.2 (MIT) is a new runtime dependency, external in the build like React Aria; a consumer installs it
  with the web package. `DatePicker` values are `@internationalized/date` values, which React Aria already installs.
- core: `passwordStrength`, `passwordConfirmation`, `countCharacters`, `copyText`, `initials`, `addTags`, `checkJson`,
  `formatJson`, `safeUrl` and `SAFE_URL_PROTOCOLS`, the headless logic of those components for a later native renderer.
- manifest: an entry may carry `origin` (written, or adapted from a repository, revision, paths and stated license).
- i18n and RTL (`docs/i18n.md`): new `@moabualruz/rice-ui-core/i18n` subpath with typed kit message keys and their English defaults (`defaultMessages`, `MessageKey`, `KitMessages`), `MessageProvider`, `useLabels`, `useMessages`, `useDirection`, `useI18n`, `directionOf` and `formatMessage`. New `I18nProvider` in web and native on one contract (`I18nProviderProps` in `/contracts`): the product supplies its catalog for its locales; web wraps React Aria's `I18nProvider` and sets `dir` and `lang`; native components set `direction` on their root. `Pagination` is the reference example: a `labels` prop still wins, then the catalog, then English, so existing callers and screens without a provider are unchanged.
- standard: one public name and one props contract per component on every platform (`docs/STANDARD.md`). Breaking renames in `@moabualruz/rice-ui-native`, to the web name: `ActionMenu` to `Menu` (`ActionMenuItem`, `ActionMenuProps`, `ActionMenuSection` to `MenuItem`, `MenuProps`, `MenuSection`), `DataList` to `DataTable` (`DataListColumns`, `DataListLabels`, `DataListProps`, `dataListFeatures`, `listColumnHelper` to `DataTableColumns`, `DataTableLabels`, `DataTableProps`, `dataTableFeatures`, `columnHelper`), `Hint` to `Tooltip`, `Sheet` to `Drawer`, `PagedList` to `VirtualList`, `SearchScreen` to `CommandPalette` and `ScreenContainer` to `AppShell` (each `XProps` type follows). `PagedList` and `PagedListProps` stay as deprecated aliases because the Observe, Catalog, Index and Edit mobile clients import them; the other old names had no consumer import and are gone. Migration: rename the imports; props and behavior are unchanged; per-product notes are in `docs/STANDARD.md`. The next release is a major version. Native `Button` now points at the web `Button`; `NavigationOptions` is native-only (web and Tauri routing stays in the product router inside `AppShell`).
- core: new `/contracts` subpath with the shared component contracts. `PaginationProps`, `PaginationLabels` and `defaultPaginationLabels` live there; web and native re-export them unchanged.
- tooling: `npm run check:manifest` enforces the standard. A counterpart must carry the same name; a component offered by both packages declares the same `contract` (core file and props type) on both entries, and each renderer must take exactly that props type, or it stays in `packages/web/manifest/contract-baseline.json`, which may only shrink (49 of 50 pairs pending; Pagination is converted).
- core: `loadNextPage` waits for an in-flight refresh to settle before fetching the next page, so a request made during a refresh is not dropped.
- publishing: no package manifest names a registry. `publishConfig.registry` held the private overlay registry address, so every packed `package.json` carried it; it is removed from the four packages (their `publishConfig` keeps `access`), the publish target is supplied at publish time, and the supported route is `npm run publish:package -- <package>` (`scripts/publish-package.mjs`), which pins the registry and the scope mapping to the private npm-hosted registry; `scripts/publish-guard.mjs` refuses any other publish, npmjs and an unset registry included. 1.0.1 is not published yet, so this changes the 1.0.1 manifests and no version moves. Releases up to 1.0.0 (and the 0.4.0 and 0.5.0 tarballs products vendored) still carry the address.
- tooling: `npm run check:private-endpoints` (part of the `ci` gate phase) scans tracked text files, tracked archive members and the packed tarballs for private endpoints; the registry address left the workflow, `pack-check`, the adoption fixture lock (a reserved placeholder host the adoption run replaces with the operator's registry), the docs and the tests.
- tooling: the test and catalog toolchain follows Rice Observe: vitest and @vitest/coverage-v8 5.0.3, @testing-library/react 16.3.3 and Storybook 10.6.1, all exact pins (development dependencies only; no package API or runtime change). `npm run check:toolchain` keeps the pins, the lockfile and the peer ranges aligned. The Storybook recipe (`packages/web/.storybook/main.ts`) now sets `build.cssCodeSplit: false` so a product that copies it differs only in its `stories` glob; `node scripts/check-toolchain.mjs --recipe <product main.ts>` verifies that.

## 1.0.1

Consumer-visible behavior changes in the lockstep packages:

- core: `useLive` refetches whenever its stream opens, including the first open (it refetched only after a reconnect before), so a snapshot loaded before the stream opened is reconciled. A `useLive` bound to a session is paused, and `refresh()` does nothing, while the session is anonymous; a new session identity restarts the stream without the previous identity's position.
- core: `nestValues` and `flattenValues` return null-prototype objects, so keys such as `__proto__` stay plain data.
- tooling: a license expression joined with `AND` is allowed only when every part is allowed; `OR` still needs one allowed part.

## 0.5.0

The federation API and linked-context reference panels, bounded Family15 client qualification tooling, the strict-CSP chart subset and the source-consumed media query export. Pin exact versions; the 0.x line may change between minors.

- core: new `/federation` subpath exports `useFederationPanel`, `readPanelRecord`, `FederationReadError`, `federationRows`, `federationRowText`, `ownerLink`, `defaultFederationLabels`, `neutralize` and the typed panel, freshness, immutable-reference, pending-delivery, owner-link, row, state, view, label and GET-only loading contracts. Revocation and permission-epoch changes discard cached details. Unavailable counts and denominators remain unknown, never zero; standalone use says no sibling configured. The hook has no write or Edit apply method.
- web and native: new `FederationPanel` reference component with named states, immutable context, freshness and owner authentication intent. The owned native catalog adds linked-context cases and the Family15 screen exposes a path into them.
- web: new `@moabualruz/rice-ui-web/media.stylex` source export provides the existing `bp` StyleX constants. It intentionally ships literal `src/ui/media.stylex.ts` for the consuming StyleX build, with the same five media queries, rather than flattened JavaScript.
- web: the supported strict-CSP LineChart area/dash and BarChart grouped/stacked/diverging subset uses the plain `Button` for the table toggle. This does not qualify React Aria pressables/overlays or other chart components under strict CSP; `docs/charts.md` states the boundary.
- tooling: Family15 reuses the exact delivered fetch-event-source2.0.1 client for Tauri and react-native-sse1.2.1 for the native fixture. Qualification routes use existing OS-backed token stores, redact reports, own their fixture/driver cleanup and test replay, blocked-stream polling and terminal session/cursor failures. Tooling and isolated tests are not runtime acceptance; iOS, Android and Tauri qualification remain separate final-target evidence.
- CI: the same three catalog jobs use per-spec round-robin native Playwright test lists, balancing expensive axe scans and retaining selection plans and native elapsed results. The earlier contiguous shard concentrated all catalog-a11y cases in one job; a balanced list is not a hosted duration measurement.

Owner-navigation limitation: the rendered panel delivers a credential-free HTTPS descriptor with project/object/version context, and a focused proof opens actual Catalog37559d and completes fresh owner authentication (401 before login, real Dex S256 PKCE, 200 after login and the expected subject). Catalog37559d has no object/version URL router. `ownerSideContextApplied:false` means descriptor delivery only, not applied deep-link routing or completion of that broader acceptance.

## 0.3.0

The api/v1 error with its correlation id (ticket 27), the code and diff viewer, log viewer and timeline (21), and the graph view, explain tree and impact preview (22). Pin exact versions; the 0.x line may change between minors. No change breaks a 0.2.0 consumer: `useLoad` keeps `error` as text, and `ApiErrorObject` only gained fields.

- core: the api/v1 error (ticket 27). `parseApiErrorObject` reads every field of the rice-contracts error object
  (`correlationId`, `retry.retryable` and `retry.afterSeconds`, `requiredScopes`, `currentVersion`, `fields`) and keeps unknown fields under
  `extra`; `serializeApiErrorObject` writes it back, and every golden error fixture of rice-contracts v1.2.0 round trips.
  `ApiError.retryable` carries the server's retry word, and `isRetryableLoadError` follows it over the status. `useLoad` and `useLive`
  return `loadError` (code, class, correlation id, status, retryable, retry hint, the whole object) next to `error`, which is
  still the text and unchanged. The 0.1.0 names and the snake_case spellings keep parsing; `ApiErrorObject` only gained fields.
- Code and diff viewer, log viewer and timeline (ticket 21; `docs/viewers.md` has the comparison and the measurements).
  core `/viewers`: the diff, log and timeline models, `neutralize` (bidirectional, zero width and control characters shown as
  `<U+XXXX>`), `decodeUtf8`, `ViewerError` (`invalid-patch`, `input-too-large`); `diff` 9.0.0 and `anser` 2.3.5 are new dependencies.
  web: `Diff` (unified or split, per hunk controls slot, line anchors, `]` and `[` between changes, rows named "Added line 12:
  text"), `LogViewer` (virtualized `role="log"`, follow and pause, search, anchors, ANSI colors with every other terminal sequence
  removed, announcements off until turned on; 100,000 lines cost 15 MB of heap and 31 rows), `Timeline` (days, attribution, status
  words, links) and `createShikiHighlighter` (shiki 4.5.0, optional peer, JavaScript regex engine). native: `Diff` (read-only unified
  list), `LogViewer` and `Timeline` over FlashList. tokens: five `syntax-*` roles with contrast pairs. The owned renderer over
  `diff` was chosen over `@codemirror/merge` and `@pierre/diffs` on screen reader output, axe and token theming (`docs/viewers.md`).

- Graph view, explain tree and impact preview (ticket 22; `docs/graph.md`). core `/graph`: `buildGraph`, `layeredLayout`, `neighbor`, `outline`,
  the explain model (`explainFacts`, `flattenExplain`) and the impact model (`summarizeImpact`, `adviceText`, `canConfirmImpact`). web: `GraphCanvas`
  (`@xyflow/react` 12.12.0; one tab stop, arrow keys walk node, connection, node; a 2,000 node graph draws the nodes in view in 177 ms), `GraphOutline`
  (the required text form), `ExplainTree` (React Aria `Tree`; status, source, revision and permission epoch on every node, unknown said as unknown)
  and `ImpactPreview` (unknown never zero, blockers, advice with unknown denominators, a confirm gate). native: `GraphOutline`, `ExplainTree` (an owned
  tree list) and `ImpactPreview`; `GraphCanvas` is `unavailable` on native with `GraphOutline` named as its fallback. `@xyflow/react` is a new web dependency.
- web: ConfirmDialog clears typed authorization on Cancel and Escape before reopening (ticket 28), with pointer, controlled and async-parent Chromium regression tests. The reported 0.2.0 button dismissal failure could not be reproduced; `docs/overlays.md` documents the supported lifecycle and stable-trigger focus requirement.
- tooling: `scripts/set-version.mjs` also moves the base library version that the component manifest files record, and `scripts/manifest.mjs` resolves a base library under the package that depends on it first (`anser` 2.3.5 beside React Native's 1.x).

Not in 0.3.0: core auth and session (13), the Tauri and Expo templates (14), the platform matrix additions (23) and the screen reader qualification closeout (25).

## 0.2.0

Overlays, data display, the navigation shell and charts (tickets 16 to 18 and 20). Pin exact versions; the 0.x line may change between minors.

- core: new subpaths. `/toast` (one toast policy: status toasts close after a timeout of at least 5 seconds, an error or an action
  never auto closes, assertive only for errors; a store with a limit, pause and resume), `/data` (view state, saved views over any
  storage, selection helpers, counts that never invent a total, cursor paging for the api/v1 page object, `ApiError` and
  coverage, redaction and export descriptions), `/shell` (a conflict checked shortcut registry, a palette model with sections,
  recents and an async search where the newest request wins) and `/charts` (series checks, generated summaries, table rows,
  stack totals, histogram bins, threshold bands, the LTTB `downsample`, default words). Error codes are lowercase kebab-case.
- web: overlays (Popover, Menu, Tooltip, Drawer, ConfirmDialog, Notice and the toast region); the DataTable rewrite (selection,
  column resize and visibility, saved view state, a windowed body on the React Aria Virtualizer measured against TanStack
  Virtual), FilterBar, SavedViewMenu, Pagination, LoadMore, EmptyState, ErrorState, PartialBanner, CountText, RedactedValue,
  DownloadAction and SearchResults; AppShell, RailNav, TopBar, StatusLine and a CommandPalette on React Aria Autocomplete with a
  skip link, landmarks, a title and heading announcement on navigation; LineChart (with threshold bands), BarChart (grouped,
  stacked, diverging), Histogram and StackedRatioBar, each with a text summary, a keyboard stepped plot and a "View as table"
  toggle. Gauge, Meter and Spark are unchanged. LineChart and BarChart keep their 0.1.0 props and add optional ones (`summary`, `unit`,
  `format`, `bands`, `maxPoints`, `words`; a series value may be `null`); they now render a figure with a legend and a table toggle,
  and a series whose length does not match `labels`, or a value that is not finite, throws `invalid-chart-data` instead of drawing. `react-aria-components` is pinned exactly at 1.22.1.
- native: Sheet, ActionMenu, ConfirmDialog, Toast, Notice and Hint; DataList with selection, pull to refresh, load more and the
  standard states, with native counterparts of the state components; `useNavigationOptions`, `ScreenContainer` and
  `SearchScreen`; LineChart gains `series` (bands, several series, unknown readings) and BarChart, Histogram and
  StackedRatioBar are added, each one image element with the summary and a table view. The `values` form of LineChart is
  unchanged. Skia was measured and not adopted (`docs/charts.md`).
- Dialog focus returns to its opener on native (`returnFocusRef`; `Button` forwards its ref).
- Accessibility evidence: TalkBack and VoiceOver runs for the overlays and the list, Maestro flows for overlays, list, navigation
  and charts on the Android emulator and the iPhone 17 simulator; every new story passes the catalog gate (axe, reflow, target
  size, forced colors, reduced motion).
- Manifest: 114 entries (67 at 0.1.0).

Not in 0.2.0: graph view, diff, log and timeline viewers (tickets 21 to 22), and the screen reader qualification closeout (ticket 25).

## 0.1.0

The first publish. Pin exact versions; the 0.x line may change between minors.

- tokens: one token source (`design/tokens.css`) generating three themes in light and dark as CSS, StyleX constants and plain
  React Native values; status roles (success, info, warn, danger, neutral, stale, unknown, partial) with a glyph each; a
  WCAG 2.2 contrast gate over the pair list in the source, covering status text on the button faces; forced colors and reduced
  motion; bundled fonts (SIL OFL 1.1).
- core: `createProductClient` over openapi-fetch, `useLoad`, the fetch-based SSE `subscribe` and `useLive`; the status and
  freshness vocabulary (`classifyFreshness`, `formatRatio`, `aggregateStatus`, property tested); the configuration model for
  CFG-0 (`/config`: fields from a schema, layers, typed values, planned changes, secret references, wizard reducer, draft
  store, hooks, Standard Schema adapter) and the ajv 8.20.0 (`/ajv`) and @cfworker/json-schema 4.1.1 (`/cfworker`) engines.
- web: React Aria Components 1.22.1 on StyleX: ActionButton, Dialog, DataTable (TanStack Table), the form controls (TextField,
  TextArea, SearchField, Select, ComboBox, Checkbox, RadioGroup, Switch, Slider, Form), ConfigForm, Wizard and SecretField, the
  status components, charts (Gauge, Meter, LineChart, BarChart, Spark), icons and the component manifest
  (`@moabualruz/rice-ui-web/components.json`) with its platform availability.
- native: Button, Dialog, DataList (FlashList), LineChart (react-native-svg), the status components, the form controls (Select as
  a sheet, Slider on @react-native-community/slider 5.2.0), ConfigForm, Wizard and SecretField; `ThemeProvider` on the native
  token object. Compiled `dist`; React, React Native, FlashList, react-native-svg and the slider are peers pinned to the Expo SDK 57.

Not in 0.1.0: popover, menu, tooltip, toast, drawer, the navigation shell, the command palette, graph view, diff, log and
timeline viewers, and the data display states beyond DataTable and DataList (tickets 16 to 22).
