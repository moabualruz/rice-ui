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

Wizard: step list with status in words and glyphs, Back and Next that refuse to pass an error, resume from a draft kept inside
try and catch with an in-memory default (`degraded` is reported and shown), Start over clears the stored draft, and an
unsaved-changes guard (`beforeunload` and a confirm dialog on web; Android Back and a confirm dialog on native; iOS swipe-back
belongs to the navigator, which reads `onDirtyChange`). The golden fixture is `packages/core/test/fixtures/config/` (a five step
CFG-0 product; the shapes follow rice-contracts v1.1.0, the secret reference fixtures are copied from it).

## Device evidence

`apps/native-playground/.maestro/forms.yaml` (build with `EXPO_PUBLIC_RICE_SCREEN=forms`): probe, controls, ConfigForm with a
refused raw credential, the five step wizard to its finish, and the status view. 110 steps, 0 failed, iOS 96 s and Android
121 s (`docs/prototype-evidence/forms/*-forms-run.log`). One Android run stopped at the launch step because the Maestro driver
did not answer; it passed on the retry with the driver processes stopped. `android-forms-scenarios.sh` (TalkBack): 6 PASS, 0 FAIL.
The VoiceOver focus targets of the status view are in `ios-s6-status-voiceover-focus.tsv`.
