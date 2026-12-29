# Forms: controls, form state, the configuration form and the wizard

Ticket rice-ui-v1/15, 2026-10-12. Local evidence (this MacBook; iPhone 17 simulator iOS 27.0, Pixel 7 AVD API 36) and the
repository tests; the hosted CI result is in the ticket.

## Decision: form state (conflict C-5)

`@tanstack/react-form` 1.33.5 and `react-hook-form` 7.90.0 (both MIT). Measured with `packages/web/bench/form-state.test.tsx`
(jsdom, a 30 field form, 19 keystrokes into one field, three runs) and `packages/web/bench/bundle-size.mjs` (rolldown,
minified, gzip, React external):

| | TanStack Form | React Hook Form (Controller) | React Hook Form (register) |
| --- | --- | --- | --- |
| field renders while typing 19 characters | 19 (the typed field only) | 19 (the typed field only) | 0 (uncontrolled, DOM only) |
| field renders on mount, 30 fields | 30 | 60 | 2 (form renders) |
| bundle, gzip | 16,532 B | 12,661 B | 12,661 B |
| Standard Schema | native (`validators.onChange`) | `@hookform/resolvers/standard-schema` +2,067 B gzip | same |
| React Native | same `form.Field` API as web | `Controller` only (`register` needs a DOM) | not usable |

Both work on a React Native `TextInput` on both devices (the Probe view of the forms screen: typed text and render counts
shown on screen, passing in the Maestro flow on iOS and Android). **Recommendation: TanStack Form** for product forms: one API
on web and native, Standard Schema without an adapter, 17 percent larger than RHF once the resolver is counted (16.5 against
14.7 kB gzip). ConfigForm and Wizard do not need either library: they use the headless hooks of `@moabualruz/rice-ui-core/config`
(a reducer, no dependency). `configStandardSchema(fields, validator)` exports their coercion, secret and schema rules as a
Standard Schema, so a product's own TanStack or RHF form validates with the same rules (tests in `wizard.test.ts`).

## Decision: JSON Schema engine

`ajv` 8.20.0 validates draft 2020-12 (tested: `$defs`, `prefixItems`, `dependentRequired`, `unevaluatedProperties`).
`@cfworker/json-schema` 4.1.1 (MIT) is the second engine behind the same `SchemaValidator` interface (`core/ajv`,
`core/cfworker`). Browser bundle, minified gzip: **ajv 36,943 B** (the delta a product pays), **cfworker 5,751 B**.
ajv generates code with `new Function`, so a page whose Content Security Policy forbids `unsafe-eval` cannot use it (a
documented ajv property, not measured here); cfworker does not generate code. On both devices the Probe view compiled and ran
both engines under Hermes (`ajv: ok`, `cfworker: ok`, `engine: Hermes`; iOS and Android runs below). The corpus test
(`packages/core/src/validators.test.ts`) runs the same documents through both: they agree on type, minimum, maximum, enum,
pattern, required, additionalProperties, dependentRequired and unevaluatedProperties. Validator messages are built from the
keyword and the schema, never from the instance, so a credential typed into a wrong field is not echoed.

## Controls

Web, on React Aria Components 1.22.1 (Apache-2.0): TextField, TextArea, SearchField, Select, ComboBox, Checkbox and
CheckboxGroup, RadioGroup and Radio, Switch, Slider, FieldError, Form. Native: TextField, Select (a sheet), Switch, Checkbox
and CheckboxGroup, RadioGroup and Radio, Slider. The native slider is `@react-native-community/slider` 5.2.0 (MIT), the version
Expo SDK 57 bundles, so it is an SDK-bound pin (`npm run check:pins`); UISlider and SeekBar are adjusted by VoiceOver and
TalkBack with their own gestures. Keyboard specs (Chromium, `e2e/forms.spec.ts`): radio group arrows and wrap, select
type-ahead, combo box Escape, search Escape, Space on checkbox and switch, slider arrows and Home and End, and the error path
(`aria-invalid` plus `aria-describedby`). ComboBox's toggle button is named by React Aria's localized "Show suggestions"; a
product renames it through React Aria's `I18nProvider`.

Inline errors on native: the message is a polite live region (Android) and `announceForAccessibility` (iOS), and it is also
in the control's hint. TalkBack run (`apps/native-playground/a11y/android-forms-scenarios.sh`, S7): typing one character
into the required field is followed by the error being spoken. Two defects found and fixed on the way: the live region must be
the message Text itself and must stay mounted (a live region added together with its text, or on a plain container, is not
spoken); and an accessible parent must hide its badge (TalkBack made the nested badge a second stop). On iOS the VoiceOver log
shows an announcement when the error appears, but its text is redacted (`{sensitive}`), so the wording is not captured.

## Value fields: TextField commit, DateField, DateTimeField, MoneyField

Ported from the AirFVR kit (fields and draft store), on the shared contracts of `docs/STANDARD.md`.

- **Error and description contract** (`FieldProps` in `packages/core/src/contracts/Field.contract.ts`): `label`, a string
  `description`, a string `error` from the product (server or form validation) that wins over the field's own parse error,
  `isRequired`, `isDisabled`, `isReadOnly` with `readOnlyReason` (read only is focusable and announced; disabled is not),
  `onFocusChange` and `testID`. Strings, not elements, because native puts the description and the error in the hint.
- **TextField** is on one shared contract (`TextFieldProps` in `packages/core/src/contracts/TextField.contract.ts`, out of the
  baseline): `value`, `defaultValue`, `onChange(value)`, `error`, `isInvalid`, `validate`, `inputMode`, `autoComplete`,
  `autoCapitalize`, `autoCorrect`, `isMasked`, `maxLength`, `multiline`, `placeholder`, plus `rows` and `name` (web only, native
  ignores them). Its height and corner are the density tokens (`control-md`, `r-field`, at least `target-min` on native), so
  compact and comfortable come from the theme density. **Commit** (`TextCommitProps`): the text passes through untouched while the person types, pastes or composes; `normalize` and `onCommit` run
  once, on blur or on Enter outside an IME composition (web checks `isComposing`; native commits on blur only, and a
  single-line Return blurs). A rejected commit keeps the text and shows its reason as the error. Native read only never raises
  a keyboard and says "read only" in its name (React Native has no read-only state); an iPhone keypad or multi-line keyboard
  gets a Done bar. The shared logic is `useTextCommit` in `@moabualruz/rice-ui-core/fields`.
- **DateField**: an ISO local date string; no Date object or zone crosses the field. Web: React Aria date segments. Native: a
  calendar button that opens `@react-native-community/datetimepicker` 9.1.0 (MIT, Expo SDK 57 bundles it, so it is an SDK-bound
  pin in `npm run check:pins`) and labelled year, month and day boxes for typing. The picker Date is transport only, fixed to
  UTC noon. A date that is not complete is `""` for the form from the first edit on; its parts stay in the field, and the
  `incomplete` words appear once focus leaves it.
- **DateTimeField**: a wall-clock draft with an explicit IANA zone, resolved by `resolveDateTime` (`@internationalized/date`
  3.12.4, Apache-2.0). A daylight saving gap or overlap is never resolved silently: a second Select asks for the earlier or later
  instant, and `onCommit` receives `{ instant, zone }` only when the draft is complete and decided, `null` when cleared.
  While the date is typed in part only, `localDate` is `INCOMPLETE_DATE`, so `resolveDateTime` answers `incomplete` and never
  `empty`. A form with an optional time must not save while `committedDateTime` is `undefined`.
- **DatePicker** (web) works on `@internationalized/date` values: `onChange` receives `null` when cleared and also while the
  entry is not a whole date. `onPartialChange` tells the two apart: a form with an optional date must not save while it is true.
- **MoneyField**: generic `currencies`, `minorUnits` (a table that overrides the runtime's ISO 4217 digits) and
  `maxMinorUnits` (default `Number.MAX_SAFE_INTEGER`). The text is parsed at commit into an `ExactMoney` with exactly the
  currency's decimals through bigint; grouping, a decimal comma, Arabic-Indic digits and a leading or trailing code are read,
  and an amount that cannot be represented is a coded rejection that keeps the text.
  The scale comes from `minorUnits` first, then the owned ISO 4217 table in core (`ISO_4217_MINOR_UNITS`, the List One codes
  whose minor unit is not 2), then 2. It does not read `Intl`, so it is the same on every engine, Hermes included.
- **Focus by identity** (`createFocusRegistry`, `FocusRegistryProvider`, `useFocusTarget` in `/fields`): every field takes an
  optional `focusId`; `registry.request(id)` focuses it, or waits until a field with that id mounts (a recycled list row), and
  `restore(id, fallback)` returns focus after an overlay without a later focus steal. An error summary links to fields this way.
- **Native text input hardening**: a pasted line break in a single-line field becomes a space as it arrives (`pastedLine`);
  at an enlarged system text size a single-line field wraps its value (Return still ends editing), and the switch waits until
  editing ends so a focused field keeps its keyboard. `useKeyboardInsetScroll` (spread on a ScrollView of fields) pads by the
  Android keyboard and lifts the focused field and its message above it; on iOS it ends editing when the keyboard collapses
  to its shortcuts bar (`useBlurOnSoftKeyboardHidden`). The model is headless in core (`keyboardInsetFor`, `revealOffset`).
- Both composite fields reuse the kit `Select` on each platform (web React Aria, native sheet with its device evidence).
- **Keyed draft store** (`createKeyedDraftStore`, `planRecovery`, `createDraftSession`, `useDraftRecovery` in core): drafts keyed
  by namespace, actor, subject and schema version, bound to the server revision they started from, sensitive fields never
  written, an older-revision draft reviewed field by field, and the same memory fallback and `degraded` flag as the wizard
  store. A web product passes `() => window.localStorage`; a native product passes AsyncStorage.
  After a successful write, loading the same key reads storage again, including changes and removals from another window.
  During a write or after a failed write, the latest local value takes precedence.
  Capture `clear` when submitting and call it when that submission succeeds. Only the submitted values become the baseline.
  Later edits remain a local draft. Acceptance during review keeps the choices open and stores later typing alongside
  undecided values. Changing a reviewed value reopens that field. Applying the choices keeps the latest values of other fields.

Free open source checked first:

| Library | License | Platforms | Decision |
| --- | --- | --- | --- |
| React Aria `DateField` (react-aria-components 1.22.1) | Apache-2.0 | web, Tauri | Used for the web date and date-time segments. It peers `react-dom`, so not native. |
| `@internationalized/date` 3.12.4 | Apache-2.0 | any | Used in core for transitions and on web for the segment values. |
| `@react-native-community/datetimepicker` 9.1.0 | MIT | iOS, Android | Used for the native calendar and time pickers (the Expo SDK 57 version). |
| `@rn-primitives/select` 1.5.2 | MIT | iOS, Android | Not adopted: the kit native `Select` already has TalkBack and VoiceOver evidence and needs no dependency. |
| `react-currency-input-field` 4.0.14 | MIT | web | Not adopted: it formats the text while the person types (group separators) and stops extra decimals at the keyboard (`decimalsLimit`); MoneyField keeps the text as typed and explains a rejection at commit. Web only. |
| `dinero.js` 2.0.2 | MIT | any | Not adopted: an arithmetic library, not input parsing; MoneyField needs only the bigint conversion. A product can wrap `ExactMoney` in it. |
| `react-native-currency-input` 1.1.1 | MIT | iOS, Android | Not adopted: its value is a JavaScript number and it formats while typing; no web. |

## ConfigForm, SecretField and Wizard

Input: the product's `config/v1/schema` key list, its values JSON Schema, the effective values (`config/v1/explain`) and
optionally the layer resolutions (`config/v1/layer`). Output: the typed document, the planned changes (`config/v1/plan`
shape, secrets redacted), and slots for the dry run and the apply plan. Each field shows its winning layer; a locked key is read
only and names the lock; an edit below a winning higher layer (environment, flags) is flagged as overridden; a read-only
explain panel lists the winner, the default and every layer that sets the key.

A secret key takes a reference only (`openbao://`, `env:`, `file:`, `stdin`, and the deprecated `bao://` and `sops://`
normalized to `openbao://`; the patterns are the contract's, tested against the rice-contracts v1.1.0 fixtures). A string that is
not a reference is a problem with a fixed message, left out of the typed document, the plan, the draft and the callbacks.
Tests plant a canary credential and assert it appears nowhere but the input itself: not in text, attributes, accessibility
labels, console calls, `localStorage`, `sessionStorage`, drafts or callbacks. Web masks the input while the text is not a valid
reference; native does not mask (an iOS secure field clears when edited again, and toggling `secureTextEntry` while typing
misbehaved on the simulator, which was how the wizard failed its first device run).

On the web, opening the wizard leaves focus in place. Moving forward or back, selecting a step or entering
review focuses the new heading. Each numbered heading has the step position as its accessible description.

Wizard: step list with status in words and glyphs, Back and Next that refuse to pass an error, resume from a draft kept inside
try and catch with an in-memory default (`degraded` is reported and shown), Start over clears the stored draft, and an
unsaved-changes guard (`beforeunload` and a confirm dialog on web; Android Back and a confirm dialog on native; iOS swipe-back
belongs to the navigator, which reads `onDirtyChange`). Changing the storage object or key passed to `createDraftStore` starts the wizard
from the new initial values and loads that draft. Recreating the store inline with the same storage and key preserves edits.
Keep a custom store instance stable for each subject. The golden fixture is `packages/core/test/fixtures/config/` (a five step
CFG-0 product; the shapes follow rice-contracts v1.1.0, the secret reference fixtures are copied from it).

## Device evidence

`apps/native-playground/.maestro/forms.yaml` (build with `EXPO_PUBLIC_RICE_SCREEN=forms`): probe, controls, ConfigForm with a
refused raw credential, the five step wizard to its finish, and the status view. 110 steps, 0 failed, iOS 96 s and Android
121 s (`docs/prototype-evidence/forms/*-forms-run.log`). One Android run stopped at the launch step because the Maestro driver
did not answer; it passed on the retry with the driver processes stopped. `android-forms-scenarios.sh` (TalkBack): 6 PASS, 0 FAIL.
The VoiceOver focus targets of the status view are in `ios-s6-status-voiceover-focus.tsv`.
