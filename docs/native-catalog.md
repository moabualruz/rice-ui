# Native catalog: Storybook React Native spike and the owned catalog

Ticket rice-ui-v1/11, 2026-10-12, this MacBook (iPhone 17 simulator iOS 27.0, Pixel 7 AVD API 36 `google_apis` arm64,
Maestro 2.11.0, Xcode 27.0, Release builds). Local evidence only; no CI job runs on-device flows (the laptop runners do not
serve this repository). Evidence files are in `docs/prototype-evidence/native-catalog/`.

## Decision

The native catalog is the owned catalog (fallback B). `@storybook/react-native` (spike A) works, but it costs three
native modules, a 3 times larger JavaScript bundle and flows that can only tap by coordinates, and it adds nothing the
owned screen does not already give. Spike A is not kept in the repository: its recipe and flows are recorded here and in
the evidence folder.

## Spike A: `@storybook/react-native` 10.6.2

Run in a throwaway clone of the repository at 0f11b68, never in the working tree, so the exact-pin rule was not touched.

- Package: MIT, no stability label in its README (as the ticket says), peers `react *`, `storybook ^10.5.4`,
  `react-native >=0.72`, `@gorhom/bottom-sheet >=4`, `react-native-reanimated >=3`, `react-native-gesture-handler >=2`,
  `react-native-safe-area-context *`. Dependencies include `ws`, `glob` 13, `tmcp` (an MCP server), `valibot`.
- Install: `npm install -w @moabualruz/rice-ui-native-playground --save-exact @storybook/react-native@10.6.2
  react-native-reanimated@4.5.1 react-native-worklets@0.10.1 react-native-gesture-handler@2.32.0 @gorhom/bottom-sheet@5.2.14
  @react-native-async-storage/async-storage@2.2.0`. The reanimated, worklets and gesture-handler versions are the Expo SDK 57
  bundled ones (`node_modules/expo/bundledNativeModules.json`). Peer check: `npm ls` shows one `react@19.2.3` and one
  `react-native@0.86.3` (the root `overrides` hold), no invalid or unmet peer among the Storybook packages.
- Configuration needed: `.rnstorybook/main.ts` (stories glob), `preview.tsx` (a decorator that wraps each story in
  `ThemeProvider` and a themed canvas), `index.ts` (`view.getStorybookUI` with AsyncStorage), a generated
  `storybook.requires.ts` (`npx sb-rn-get-stories`), the Metro config wrapped in `withStorybook` with
  `unstable_allowRequireContext`, and an app entry that returns the Storybook UI when `EXPO_PUBLIC_STORYBOOK=true`
  (files copied as `spike-a-*` in the evidence folder). The six theme and mode stories are plain named exports.
- Result: PASS. Release builds succeed for iOS ("Build Succeeded", 0 errors) and Android (`BUILD SUCCESSFUL in 3m 32s`
  with a cold Gradle cache), the four components render in 3 themes x 2 modes plus a dialog story, on both devices. A
  Maestro flow selects the seven stories through the on-device Storybook UI and passes on both (38 steps, 0 failures,
  35 s on iOS and 39 s on Android; `spike-a-storybook-ios.yaml`, `spike-a-storybook-android.yaml`, screenshots
  `spike-a-ios-*.png` and `spike-a-android-*.png`).
- Costs measured. JavaScript bundle of the Release iOS app 6,655,749 bytes against 2,203,240 for the same app without it;
  Android release APK 90,511,257 against 76,070,897 bytes; three more native modules (Reanimated 4, Worklets, Gesture
  Handler) plus bottom-sheet and async-storage, so every native build and the pin rule carry them.
- Friction. The story rows of the on-device UI expose no accessible name, so Maestro has to tap by screen percentage
  (`point: "30%,57%"`), which differs per platform (the dialog row is at 67 percent on iOS and 65 percent on Android); the
  story sheet stays open after a selection, so the flow taps the backdrop to read the title; a Modal story covers the
  Storybook chrome. The first decorator drew dark components on the white Storybook canvas until it painted a themed
  background (visible in the first screenshots of the spike).

## Fallback B: the owned catalog

- Screen: `apps/native-playground/catalog/Catalog.tsx`, selected at bundle time with `EXPO_PUBLIC_RICE_SCREEN=catalog`. It lists
  the native components from the component manifest (`packages/web/src/manifest/components.json`, ticket 09: entries of
  package `@moabualruz/rice-ui-native` whose native platform is `available`), with a theme button, a mode button, a
  component picker and a case picker. Every state is on screen as text: `Theme: T`, `Mode: M`, `Component: C`, `Case: K`.
- Cases: `catalog/cases.tsx` (renderers) and `catalog/meta.json` (per case the texts it must show and the accessibility
  labels of elements that draw no text). Components: Button (5 cases), DataList (3), Dialog (2), LineChart (1),
  ThemeProvider (1).
- Manifest-driven test (jest-expo, `catalog/catalog.test.tsx`, 75 tests): fails when a native component of the manifest has no
  case or no renderer, when the catalog names a component the manifest does not, when a case expects no text or label, or
  when the committed Maestro flow differs from the one generated from `meta.json`; renders every case in 3 themes x 2 modes;
  a negative control proves the check can fail. The 22 RNTL tests of `packages/native` stay green with the 100 percent
  statement floor.
- Maestro flow: `apps/native-playground/.maestro/catalog.yaml`, generated by `.maestro/gen-catalog.mjs` (never edited by
  hand). It visits every case in every theme and mode (6 combinations x 12 cases) and asserts the header texts, the case texts
  and the labels; dialogs are checked first and closed. `.maestro/catalog-run.sh` runs it on one device (environment
  variables `IOS_UDID` or `ANDROID_SERIAL`, emulators and simulators only) and keeps the evidence.
- Result: iOS simulator 445 steps, 0 failed, 134 s, 72 screenshots; Android emulator 445 steps, 0 failed, 231 s, 72
  screenshots (`ios-catalog-run.log`, `android-catalog-run.log`). Twelve key screenshots per platform (Button, DataList,
  Dialog, LineChart x observatory, atelier, terminal, dark mode) are stored as `ios-key-*.png` and `android-key-*.png`; the
  other 60 are hashed in `*-catalog-hashes.tsv`.
- Build note: select the screen with `EXPO_PUBLIC_RICE_SCREEN=catalog` and clear the Metro cache and
  `android/app/build/generated/assets` when switching screens (see AGENTS.md).

iPad layout is ticket 23 and screen-reader runs are ticket 01 (this catalog is also the surface those harnesses can use).

## Current catalog qualification tooling

The original results above apply to the five-component prototype. The current manifest has 51 native
components and 79 cases; the default catalog holds 44 components and 66 cases, with viewers, graph
and federation in their named screens. The picker now takes case order from `catalog/meta.json`,
matching the generated Maestro contract even when renderer declaration order differs. The flow
scrolls to picker, component, case and expected content individually, including nested ConfigForm
field-before-pending-change order; it retains every expected visibility assertion.

The authoring editors (`WorkflowAuthoring` and `DecisionAuthoring` from `@moabualruz/rice-ui-editors/native`) have
their own screen, `EXPO_PUBLIC_RICE_SCREEN=editors` (`catalog/editors.tsx`, listed under `editors` in
`catalog/screens.json`), and the hand-written flow `.maestro/editors.yaml`. The cases run the editors on the synthetic
models of the editors tests with no host ports (default, read-only or compact, empty, Arabic). The jest catalog test
renders every case in the six theme and mode pairs; an iOS and Android Metro export of that screen bundles. No device
run of `editors.yaml` is recorded yet.

The opt-in native VoiceOver traversal records the service's typed `NoSpeech` event and advances
within its existing 240 movement attempts. An empty speech event satisfies no target; every complete
native name and per-case service disable remain required. Other service errors still stop the case.

For retained qualification, use Node 24 on macOS/Linux:

```sh
node apps/native-playground/.maestro/run-flow.mjs DEVICE FLOW OUT_DIR
```

For an iPad baseline smoke run, select **Full Screen Apps** in Settings before launching the
playground. Windowed Apps or Stage Manager can leave XCTest reporting only window chrome,
including the app title, while omitting the entire app accessibility tree. Use the opt-in setup
flow on the owned simulator; it changes simulator settings, not the product's supported modes:

```sh
maestro --device DEVICE test apps/native-playground/.maestro/ipad-fullscreen.yaml
node apps/native-playground/.maestro/run-flow.mjs DEVICE apps/native-playground/.maestro/smoke.yaml /absolute/new/external/output
```

This baseline does not establish split-view qualification. Keep the windowed setup and its
separately retained geometry evidence for that requirement.

For the iPad split-view qualification, the installed Maestro 2.11.0 driver has two distinct
geometry problems: it offsets already global native AX frames, then infers a landscape viewport
from a narrow portrait-shaped window. Its private pointer transform also misses the intended
target. The qualification-only pinned patch in `.maestro/ipad-driver/` preserves observed native
window frames, reports the actual partial-window viewport and uses supported XCTest coordinates
for taps and swipes. Every branch requires `RICE_NATIVE_WINDOW_FRAMES=1` and a matching actual
partial native window. The default driver path and app code are unchanged.

Prepare it with Node 24, Git, curl, tar and GNU `gtimeout` on macOS:

```sh
node apps/native-playground/.maestro/build-ipad-driver.mjs /absolute/new/external/output
```

The script pins the public upstream commit, complete source archive SHA256, Apache-2.0 license,
patch digest and the before/after digests of all four changed Swift files. `--archive PATH` accepts
only the same exact archive; `--build` compiles the arm64 simulator runner using local ad-hoc
identity, deployment target 15, an owned TMPDIR/DerivedData/package directory and a 900-second native
timeout plus 15-second grace. The output parent must already exist, and the physical output must
be new and outside this repository. `run.json` preserves native results, observed PID/births and
any remaining compiler helpers. A cleanup refusal never turns a successful compiler phase into a
reason to rebuild; close out its exact retained owners separately.

Use an explicitly owned simulator, installed app and retained original flow. Confirm the device's
runner job and TCP 22087 listener are absent after the previous native Xcode has exited. Start the
CLI client first with `USE_XCODE_TEST_RUNNER=1` and `test --driver-host-port 22087`; confirm its
selected-device/port line before starting `xcodebuild test-without-building` for the prepared
`maestro-driver-ios_iphonesimulator27.0-arm64.xctestrun`, target
`maestro-driver-iosUITests/maestro_driver_iosUITests/testHttpServer`. Pass
`TEST_RUNNER_RICE_NATIVE_WINDOW_FRAMES=1` and `TEST_RUNNER_PORT=22087` to Xcode. A server started
first makes the CLI refuse an occupied requested port; an old listener can silently admit a client
before the current server exists. Keep both native lifetimes bounded within the owned device lease.
After the flow, terminate only the owned runner through `simctl`, await native Xcode exit, verify
the runner job/listener again and shut down only the owned device. Retain server termination 65 and
any detached Apple helper observation separately from the actual Maestro assertion result.

The retained current original split flow covers Button, Dialog, DataList and LineChart. A successful
Button prefix can be joined to the byte-exact remaining original suffix; it is not replayed to
repair bookkeeping. The four native screenshots and strict assertions remain required. This pinned
driver is tooling evidence, not broader assistive-technology or platform qualification.

The runner refuses to overwrite a retained run, records Maestro PID/PGID/birth before waiting,
retains raw native artifacts and reaps only recorded owned process-group members. Its default
whole-flow deadline is 2700 seconds, set by `MAESTRO_DEADLINE_SECONDS`. It reuses the installed driver
unless `MAESTRO_REINSTALL_DRIVER=1` requests the supported device-scoped reinstall after a diagnosed
setup failure. This does not erase a simulator/emulator or change another device.

`a11y/ios-audit.sh` retains actual XCUITest audit output and the decoded case list. Set
`CATALOG_SCENE=catalog|viewers|graph|federation` to match the installed Release scene; an optional
`CATALOG_COMPONENTS` subset gives focused evidence only. Omitting the scene retains the original
main/dialog audits. Catalog mode audits visible viewports for each case expectation, reports the
expected and audited case counts, and fails on an unreachable fixture or unclassified audit issue.
`CATALOG_CASE_IDS=Diff/hostile` further selects exact original metadata cases from the component
subset, allowing an unrun case to continue without replaying completed cases. Unknown or duplicate
case IDs fail before native execution. The runner selects the requested initial case explicitly;
all of that case's original expectations remain required.
The locator accepts an exact accessibility value as well as the case's visible label, including
the platform Slider's formatted value. It retains the 20-gesture bound and requires the intended
element to fit its visible ancestor scroll viewports. Nested scrolling first exposes a clipped
child scroll view, then scrolls that child to its target. A missing virtualized row is searched within the unique inner scroll view geometrically contained by the selected catalog-case card; an ambiguous owner is not guessed. Search follows the caller's requested direction first, then reverses. Catalog fixture viewports must fit their complete accessible rows at the largest tested text size. This keeps the same twenty-attempt, full-frame and hittability checks. XCTest audit failures and attachments
remain retained; optional OS test diagnostics are disabled to avoid a separate sysdiagnose wait
after the test has already finished.
The native result bundle is written directly under `OUT_DIR`, outside DerivedData's rolling
result retention, so a later audit cannot prune its retained attachments.
The historical behind-modal element-less exception remains restricted to Dialog. Audit-only
evidence is separate from VoiceOver cursor labels and actual spoken screen-reader output.

Current runtime acceptance is still required for every claimed component/platform. New harness
source, type checks and passing historical records do not close those cells. The failed current
catalog setup attempts and corrected prerequisites are retained in external archive
`ui-takeover-787e3ed7/native-current/`, including original viewport, case-order and native driver
HTTP bind failures.

For Android name-based touch exploration, the Node 24 helper
`a11y/android-accessible-owner.mjs` selects one matching focusable native node from the decoded
UIAutomator attributes. Field labels and slider values can also occur in decorative TextViews;
charts expose their combined description on a named ImageView. The helper refuses missing or
ambiguous owners and invalid viewport bounds. It returns the complete native name and the
observed owner's center, so the caller can use `android-talkback.sh focus X Y` and require that
complete name in actual TalkBack output. A metadata substring locates the owner; it does not
replace the full spoken-name oracle. This helper alone proves no native speech or role.

## Native VoiceOver spoken-name traversal

On iOS 27 simulators, the installed XCTest VoiceOver service exposes actual speech as
`XCUIVoiceOverService.Output.utterance`. Set `CATALOG_VOICEOVER=1` with the usual
`IOS_UDID`, installed scene, `CATALOG_SCENE`, optional `CATALOG_COMPONENTS` and
owned `OUT_DIR` when invoking `apps/native-playground/a11y/ios-audit.sh`. This explicit
mode selects only the VoiceOver traversal. The normal audit keeps its existing tests,
case metadata, reachability assertions and audit findings. Use a unique output directory
for each operation; existing native logs are never replaced.

Every selected original metadata case is visited. The test first binds each expected
target's complete native accessible label, type and enabled state through the same
strict visible-frame query used by the audit, then enables VoiceOver and records its
actual utterances in traversal order. It requires each bound name to occur in speech,
with a finite 240-output limit per case. Button roles and disabled Button state are
also checked in spoken output. Other role, hint and state wording remain visible in
raw speech without an inferred all-role claim. Each case disables VoiceOver in a
finally-equivalent Swift defer, including a failed or thrown traversal. The caller
must admit the baseline, retain native PID/birth and verify final settings/cleanup.

This is spoken-name evidence at the recorded scene/case/device/locale scope. It does
not prove VoiceOver activation, dialog focus return, every role/hint or the separate
largest-text audit. A native external Button/default pilot returned the actual
utterance Save changes Button and disabled the service successfully; full current
catalog coverage remains pending until its owning run passes. Cursor proposal logs
from the older ios-voiceover.sh harness remain labelled as label/frame observations.
