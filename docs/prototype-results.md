# Prototype results: UI foundation across the D1 targets

Wayfinder ticket 05 (rice-kb `.scratch/wayfinder-rice-products/issues/05-ui-foundation-cross-platform-prototype.md`), date 2026-10-12. Question: does the T3 architecture of
`rice-kb:docs/adr/rice-client-matrix-and-gray-areas-20261012.md` work on every D1 target. Throwaway-quality code, kept under `apps/` and `packages/`.

Evidence scope words: **local** means run on this MacBook; **CI** means a GitHub Actions run on the self-hosted `[self-hosted, linux, x64, generic]` pool or a hosted runner, named by run id;
**not run** means no evidence exists and nothing is claimed.

## Per-target table

| Target | Rendered | Accessible checks | Tests | Channel | Evidence |
| --- | --- | --- | --- | --- | --- |
| Tokens (web and native from one source) | n/a | n/a | 206 vitest tests in `packages/tokens`: the StyleX variable names equal the native style keys; every scale and role in the generated `themes.css` equals the native value (3 themes x 2 modes); oklch to rgba conversion checked | local; CI run 38227697642 | `packages/tokens/src/native.test.ts` |
| Web (Chromium, Storybook 10.6.1) | Yes: Button, Dialog, DataTable stories in 3 themes x 2 modes | axe-core 4.14 in jsdom (3 components) and in real Chromium over all 12 stories x 3 themes x 2 modes including color contrast: 0 violations | 35 vitest + Testing Library tests, 100 percent statements; React Aria Components 1.22.1 + TanStack Table 9.2.8 | local; CI run 38227697642 (`ci` 35 tests, `catalog` 7 Playwright specs passed in 16.5 s) | `docs/prototype-evidence/web-*.png` |
| iOS simulator (iPhone 17, iOS 27.0, Xcode 27.0) | Yes: Release build of the Expo app, Button/Dialog/FlashList table/SVG chart | Maestro finds the controls by text and accessibility name and drives the dialog; RNTL role and name checks (see native row). **VoiceOver runs on this simulator** (ticket rice-ui-v1/01): focus traversal recorded as element labels and frames, not spoken text, role or hint wording; XCUITest `performAccessibilityAudit` is audit only. See the section "Native screen-reader qualification" | Maestro smoke flow `apps/native-playground/.maestro/smoke.yaml` passed | local simulator (D4) | `ios-iphone17.png`, `ios-dialog.png`, `ios-light.png`, `a11y/ios-*` |
| Android emulator (Pixel 7 AVD, API 36 google_apis arm64) | Yes: Release APK, same screens | **TalkBack 16.0.0.738667889 runs** (preinstalled on the image); scripted traversal with spoken text captured from its log (ticket rice-ui-v1/01); 2 defects found, listed below | Same Maestro flow passed | local emulator (D4) | `android-dialog.png`, `android-light.png`, `a11y/android-*` |
| Native unit tests (jest-expo 57.0.5 + RNTL 14.1.0) | n/a | Role, name, state and `aria-sort` asserted; container roles asserted as props (see findings) | 11 tests, 100 percent statements | local; CI run 38227697642 (`ci` job) | `packages/native/src/*.test.tsx` |
| Tauri 2.12.3, macOS arm64 | Yes: the catalog loads in the window | not run (no free WKWebView driver; WebdriverIO tauri service not tried) | none beyond launch | local, ad-hoc signed `.app`, 11.36 MiB | `tauri-macos.png` |
| Tauri, Linux x86-64 | Yes: launched under a virtual display (weston headless plus rootful Xwayland), window "Rice UI Catalog", held 30 s, 1280x800 screenshot of the catalog (see the Linux section below) | axe-core 4.14.0 inside the real WebKitGTK webview, 12 stories x 3 themes x 2 modes: 0 violations, via tauri-driver 2.1.0 | none beyond launch and axe | CI run 38236025337, job `desktop-linux-launch` (success, 4 m 38 s, self-hosted pool); also run by hand on the pool host | `linux-amd64-catalog.png`, job log |
| Tauri, Windows x86-64 | Window created: the process stayed up 8 s and reported the window title "Rice UI Catalog"; WebView2 content was not captured | not run | smoke start only | hosted `windows-latest` (image `windows-2025-vs2026`), run 38228148027, job 11 m 30 s (about 12 billed minutes; 24 included minutes if the documented 2x multiplier holds) | exe 10,643,968 bytes, sha256 `6f1f9a15dc613dcdedd4a2ca0008f58ce677cfa034ce14c7262ad9ef1626c1e5` |

Not qualified, stated plainly: spoken VoiceOver text, role and hint wording on the simulator, VoiceOver activation and focus return, any physical-device screen-reader run, iPad and tablet layouts, Windows WebView2 rendering, Tauri accessibility automation on macOS and Windows, `@storybook/react-native`,
a Skia chart, native visual regression. Windows quota: the billing usage API showed no Windows SKU row right after the run, so the consumed quota is derived from the job duration, not measured.

## Toolchain and licenses

All free and open source; no spend (D2). Versions as installed.

| Component | Version | License |
| --- | --- | --- |
| React, react-dom | 19.2.3 (exact pin, see findings) | MIT |
| React Native | 0.86.3 | MIT |
| Expo SDK | 57.0.27 | MIT |
| React Aria Components | 1.22.1 | Apache-2.0 |
| TanStack Table (react-table) | 9.2.8 | MIT |
| StyleX (stylex, unplugin) | 0.19.1 | MIT |
| FlashList | 2.0.2 (Expo-compatible pin) | MIT |
| react-native-svg | 15.15.4 | MIT |
| Storybook, react-vite, addon-a11y | 10.6.1 | MIT |
| Vitest, Testing Library React, user-event | 4.1.11, 16.3.3, 14.6.7 | MIT |
| Jest, jest-expo, RNTL | 30.5.2, 57.0.5, 14.1.0 | MIT |
| axe-core, @axe-core/playwright | 4.14.0, 4.13.0 | MPL-2.0 |
| Playwright | 1.64.0 | Apache-2.0 |
| Maestro CLI | 2.11.0 | Apache-2.0 |
| Tauri (crate, CLI) | 2.12.3, 2.12.2 | Apache-2.0 OR MIT |
| Xcode, iOS simulator runtime | 27.0, 27.0 | Apple (free with the Mac) |
| Android SDK (platform 36, build-tools 36, emulator, arm64 google_apis image) | already installed under `/opt/homebrew/share/android-commandlinetools` | Android SDK terms |

Missing components: none. Xcode, a booted-capable simulator runtime, the Android SDK with the emulator and an API 36 arm64 image, and Rust were all present. The only new files outside the repo are the
Playwright Chromium download (about 99 MiB, user cache) and the `rice-ui-p05` AVD (default Pixel 7 profile).

## Findings (what broke, what was needed)

1. **React Native pins React exactly.** RN 0.86.3 needs `react` 19.2.3 while an unconstrained install resolves 19.3.0. The repository pins `react`, `react-dom` and `react-native` through root `overrides`
   so npm hoists one copy of each. Before the `react-native` override, `expo-status-bar` peers pulled a second RN (0.87.1) next to the workspace copies; Metro then saw several copies. Native tests and the
   web suite pass on the pin.
2. **iOS 27 SDK traps at launch without the UIScene life cycle.** The Release app built with Xcode 27 aborted at start (`EXC_BREAKPOINT`, `UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`).
   Expo 57.0.27 ships `EXExpoAppSceneDelegate` but its prebuild template does not wire it. `apps/native-playground/plugins/with-ios-scene-lifecycle.js` is a config plugin that adds the scene manifest and makes
   the AppDelegate an `ExpoReactNativeFactoryProvider`. Remove it when the Expo template does this itself.
3. **StyleX in Storybook works** with the library's own Vite plugin through `viteFinal` (`@stylexjs/unplugin`, no Storybook plugin exists). No failure to record. The preview sets `data-theme` and `data-mode` from toolbar globals.
4. **TanStack Table 9 is ESM-only and API-new** (`useTable`, `tableFeatures`, `createSortedRowModel`). The same model drives the web DataTable and the native list. Jest needs it in `transformIgnorePatterns`.
5. **React Native Testing Library 14**: `render` and `fireEvent` are async; role queries match accessibility elements only, so the dialog container, the table container and cells cannot be queried by role (making them
   `accessible` would fold their children into one VoiceOver element). Their roles are asserted as props. `UNSAFE_` queries are gone.
6. **FlashList recycles views** and positions them absolutely, so host tree order is not visual order. The sort-order test swaps in an ordered stand-in; the real FlashList renders in the other test and on both devices.
   Screen-reader traversal order of recycled rows is not verified.
7. **jest-expo 57** needs `expo-modules-core` resolvable from the workspace root (npm nested it under `expo`), added as an exact dev dependency.
8. **Chart:** `react-native-svg` installed cleanly and renders on both platforms; the chart is exposed as one `img` element with a text summary. Skia was not attempted.
9. **Playwright browser revision follows the lockfile**; the first local run needed `npx playwright install chromium` again after the lockfile was regenerated.
10. **Tauri on Linux** built on the self-hosted slot with no installation (webkit2gtk-4.1, GTK and Rust are on the host). **Windows** needed 8 m 32 s of Rust compile on the hosted runner (11 m 30 s job): one bounded run is cheap, repeated runs are not.
11. **One transient CI failure:** the `catalog` job failed once on run 38229335613 with `Axe is already running` in `observatory dark` (loaded shared runner); runs 38227697642, 38229023308 and 38229554489 passed it. The spec now waits for network idle and Playwright retries once in CI.

## Desktop comparison: react-native-macos and react-native-windows against Tauri

Facts from the npm registry on 2026-10-12; the effort and fidelity judgments are paper analysis, not builds.

| | Tauri 2 (adopted in the prototype) | react-native-macos | react-native-windows |
| --- | --- | --- | --- |
| Version vs RN 0.86 | web bundle, independent of RN | 0.83.0, published 2026-09-30 (RN 0.83 came 2025-12-10): about nine months behind | 0.84.0, published 2026-06-18 (RN 0.84 came 2026-02-11): four months behind |
| Linux | yes (built on the self-hosted slot) | no | no |
| Code reuse | the web catalog and components unchanged | the RN components, but pinned to an older RN than iOS and Android; a separate app target and native build | same, Windows only |
| Fidelity | WKWebView, WebView2, WebKitGTK: same DOM and CSS as web, platform text rendering differs | native AppKit views, native text and a11y | native XAML/Fabric views, native text and a11y |
| Accessibility | web ARIA through React Aria Components | AppKit accessibility through RN props | UI Automation through RN props |
| Effort | small: one config and a Rust shell; a Windows run costs hosted minutes | a macOS-only second build, an RN version pin that blocks Expo SDK 57 sharing | a Windows-only second build and toolchain (Visual Studio) |

Not adopted by default. Tauri gives all three desktop OSes from the web bundle, including Linux which React Native does not cover. Revisit react-native-macos or react-native-windows only if a product needs
native controls (menu bar, multi-window) that a webview cannot supply.

## Where React Strict DOM or Tamagui would have changed the outcome (analysis, not tested)

- The prototype duplicates each component per platform (RAC and StyleX on web, RN primitives on native); only tokens and the headless table model are shared. React Strict DOM (0.0.x, pre-release) targets one
  component source for web and native on StyleX, which would remove that duplication for simple components, but it has no equivalent of React Aria Components' Dialog and Table behavior on native.
- Tamagui would unify components and tokens under its own compiler and theme system. It would replace StyleX and React Aria rather than extend them, so the measured pieces above (RAC accessibility
  results, StyleX token continuity) would be discarded. No measured advantage here justifies that.

## CI

`.github/workflows/ci.yml` (GitHub-hosted `ubuntu-latest`; a self-hosted Linux pool at the time of the runs above): `ci` (build, typecheck, Biome with accessibility rules, vitest and jest with coverage floors, dash check), `catalog` (Storybook build and the axe Playwright
specs, one retry), `desktop-linux` (Tauri binary). `.github/workflows/windows.yml` (manual `workflow_dispatch` on the hosted `windows-latest`, one 25 minute bounded job) was removed on 2026-10-13. From then until 2026-12-18 Windows ran through `windows-eval.yml` on a self-hosted evaluation VM; the run above is dated evidence of it. This public repository now uses GitHub-hosted runners only, so `windows-eval.yml` runs on `windows-latest`. No macOS job: the moabualruz repositories use only
`[self-hosted, linux, x64, generic]` (plus a hosted `macos-latest` in one disabled workflow), and the MacBook laptop runners are registered to the Cura-OS organization, so they do not serve this repository.

## Linux Tauri launch (ticket rice-ui-v1/02)

Row DSK-linux-amd64, date 2026-10-12. Scope: **CI** (run 38236025337, job `desktop-linux-launch`, commit d9c37a4, runner slot `nvme-2` of the runner pool, success in 4 m 38 s) and **local on the pool host** (one by-hand run of the same scripts, used for the committed screenshot). Wayland-native rendering, Linux arm64 and the system tray are out of scope.

Host check (read-only, recorded by the job and by hand; nothing installed on the shared host):

| Tool | Result |
| --- | --- |
| `Xvfb`, `xvfb-run` | missing (xorg-server-xvfb is not installed) |
| `weston` headless backend | 15.0.1, present |
| `Xwayland` (rootful mode) | 24.1.13, present |
| `webkit2gtk-4.1`, `WebKitWebDriver` | 2.52.6, present (the user agent reports AppleWebKit 605.1.15) |
| `xdotool` 4.20260303.1, `xprop` 1.2.8, ImageMagick (`import`, `magick`) 7.1.2.31 | present |
| `tauri-driver` | missing; compiled by the job into its own temp directory with `cargo install tauri-driver --locked --version 2.1.0 --root "$RUNNER_TEMP/tauri-driver"` (9.6 s in the job; the cold-registry time was not measured) |

Route taken: no container. Xvfb is absent and installing it needs the host owner, so `scripts/virtual-display.sh` uses `weston --backend=headless` with a rootful `Xwayland` (the display is X11 for the app, `GDK_BACKEND=x11`) and prefers Xvfb whenever it is installed. This was verified, not assumed: a probe of the two processes on a spare display number, then the full scripts.

Results:

- **Launch** (`scripts/desktop-linux-launch.sh`): the 13,042,816 byte ELF started, an X window with `WM_NAME` "Rice UI Catalog" appeared, the process stayed up for 30 s, the teardown left no process (3 owned pids checked), exit status 0.
- **Screenshot**: `import -window root` gave 1280x800, 1,750 to 1,766 unique colors, gray standard deviation 0.47 (CI) and 0.076 (by hand; different story state); the job asserts exact dimensions, deviation above 0.02 and at least 16 colors. CI SHA-256 `f5022cca58fd801f9a6c1cdca22b6f9f5928563f8b410bd2f3463e06db44f002`. The PNG is not uploaded as an Actions artifact. The committed evidence file `docs/prototype-evidence/linux-amd64-catalog.png` comes from the by-hand run on the pool host (SHA-256 `d279582ff294d61efedfc96b1b56d0d7e7595722fbca590b2463784f914d0638`); it shows the Storybook UI with the ActionButton story in the real WebKitGTK window.
- **Webview accessibility** (`scripts/desktop-linux-axe.sh`, `apps/desktop/scripts/axe-webview.mjs`): axe-core 4.14.0 (the version that ran, reported from the page) over all 12 stories x 3 themes x 2 modes = 72 renders inside the WebKitGTK webview: 0 serious or critical and 0 minor or moderate violations, with the same disabled page-level rules as the Playwright spec (landmark-one-main, page-has-heading-one, region). Two routes worked and are recorded: (a) `tauri-driver` 2.1.0 in front of WebKitWebDriver (the route CI used); (b) WebKitWebDriver alone with `webkitgtk:browserOptions.binary` and `TAURI_WEBVIEW_AUTOMATION=true` (by hand, 22 s). `@wdio/tauri-service` was not tried because the first route passed. One failure on the way, now handled in the script: `Axe is already running` (HTTP 500 from `execute/async`) because the Storybook a11y addon runs its own axe in each story after render; the script retries until it is idle, the same race that was seen once in the Playwright job.
- **Teardown and limits**: the job has `timeout-minutes: 10` and finished in 4 m 38 s including a cold in-job Rust build (2 m 06 s); the final step asserts no process of the job's binary remains; work files live in the reaped runner workspace and `RUNNER_TEMP`. The by-hand scratch directory on the host was removed.
- **Not covered**: the Tauri window title is asserted through the X property; through WebDriver the document title is "storybook - Storybook". No keyboard or screen-reader (Orca) run exists for this row; AT-SPI was disabled (`NO_AT_BRIDGE=1`).
- **Unrelated failure seen in the same run**: the `catalog` job of run 38236025337 failed with `http://127.0.0.1:6007/index.json is already used` (a parallel slot job held the fixed Playwright port). The Playwright config is not part of this ticket; it belongs to the web catalog gate ticket (rice-ui-v1/10).

## Native screen-reader qualification (ticket rice-ui-v1/01)

Rows MOB-ios-sim and MOB-android-emu, date 2026-10-12. Scope: **local** only (this MacBook; iPhone 17 simulator, iOS 27.0 runtime 24A434, Xcode 27.0 27A266a; Pixel 7 AVD `rice-ui-p05`, Android 16 API 36 `google_apis` arm64, a `userdebug` image). No CI job exists for these rows (the laptop runners do not serve this repository, spec conflict C-10). Harness: `apps/native-playground/a11y/` (Bash, `adb`, `simctl`, Maestro 2.11.0, one XCUITest bundle); it reads `ANDROID_SERIAL` and `IOS_UDID` from the environment and refuses a non-emulator serial. Evidence: `docs/prototype-evidence/a11y/` (the `*-feasibility.txt` files hold commands and exit codes, `*-scenarios.log` the pass or fail lines).

### Feasibility (acceptance 1)

| Question | Result | Evidence |
| --- | --- | --- |
| (a) Can VoiceOver be enabled on the iOS simulator? | **Yes.** The assumption that the simulator does not run VoiceOver did not hold on this runtime: `VoiceOverTouch.app` ships in the runtime, Settings > Accessibility > VoiceOver has a working switch, the `vot` process starts, a VoiceOver cursor appears, and a Maestro swipe right moves it to the next element. The same state is reachable without the UI (`defaults write com.apple.Accessibility VoiceOverTouchEnabled`, then `launchctl kickstart -k system/com.apple.VoiceOverTouch` inside the device). | `ios-feasibility.txt`, `ios-voiceover-*.png` |
| (b) Is TalkBack on the `rice-ui-p05` AVD? | **Yes.** TalkBack 16.0.0.738667889 (Android Accessibility Suite) is preinstalled under `/product/app/talkback`; no `google_apis_playstore` image, sideload or Play account was needed (a Play image was not tried because it was not needed). | `android-feasibility.txt`, `android-talkback-focus-ring.png` |

What does not work, measured: on Android, `adb shell input` and `sendevent` events skip the accessibility input filter, so TalkBack never sees touch exploration; the emulator console (`adb emu event send`, virtio multi-touch) is a real input path and TalkBack recognises its swipe gestures from it. On iOS, synthesized taps and double taps are not read as VoiceOver activation, so activation steps run with VoiceOver off and traversal is observed with it on.

### What each run records

- **Android (TalkBack, real screen reader):** TalkBack's own log (developer setting "Log output level" VERBOSE, set through its preference file, which needs `adb root` on this image) prints each utterance as `Speaking fragment text="..."`. The harness records those strings per gesture. Audio is not recorded.
- **iOS (VoiceOver, focus evidence only):** the spoken utterance is not in the simulator log. The `vot` process log names the element VoiceOver proposes as current: label and frame. The harness records that. Role, trait, state and hint wording are **not** captured on iOS, so this is not a statement of what a VoiceOver user hears. XCUITest `performAccessibilityAudit` and hierarchy dumps are labelled audit only.

### Results (acceptance 2 to 4)

| Platform | Tool | Scope | Check | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| Android | TalkBack 16, emulator console gestures | spoken text | Button: names, role, state in order | PASS: heading "Rice UI playground, Heading"; then Theme, Mode, Open dialog, Delete each "Button, Double-tap to activate"; Disabled "Button. disabled" | `android-s1-buttons.tsv` |
| Android | TalkBack | spoken text | Dialog: focus enters, background unreachable, Back returns focus | PASS: opening announces the title and message; stops are the "Delete the item, Heading", message, Cancel, Delete, then the dialog container; Theme, Mode and Open dialog are never announced; Back announces "Rice UI Playground, Open dialog" (focus on the trigger). Where focus lands first after opening varied between the title container and the message across runs | `android-s2-dialog.tsv` |
| Android | TalkBack | spoken text | DataList rows in visual order after scrolling the 204-row FlashList | PASS at two scroll positions: name, status, ms in order for 12 stops after the header. The first row reached was job-75 and job-185; job-185 is the first fully visible row in the end-position hierarchy dump (the mid position was not compared against its screenshot, so "off-screen rows skipped" is shown only for the end position) | `android-s3-rows-*.tsv`, `android-list-*.png` |
| Android | TalkBack | spoken text | DataList sort state announced | **FAIL**: the header is announced "Name, Sorts the table by this column" (no role, no sort direction); activating it announces nothing, although the table does sort (descending puts "test" first). Table, row and cell semantics are not announced either: cells are separate stops with no row or column context | `android-s3-header.tsv`, `android-after-sort.png` |
| Android | TalkBack | spoken text | LineChart announced once | PASS: one stop, "Build time fell from 9 to 3 minutes over 5 days", between Disabled and the Name header, no per-point stops. The "image" role is not spoken | `android-s4-chart.tsv` |
| Android | font scale 2.0 | screenshots, hierarchy | no clipped or missing accessible names | PASS for all 7 checked names; screenshots show no clipping. Chart axis labels (SVG text) do not scale | `android-fontscale2-*` |
| iOS | **VoiceOver on the simulator** | focus targets only | traversal order | PASS: heading, Theme, Mode, Open dialog, Delete, Disabled, chart (one stop, the summary), Name, Status, ms, then row cells; identical order to Android | `ios-s1-walk.tsv` |
| iOS | VoiceOver | focus targets only | dialog opened with VoiceOver off | PASS: first stop is the title, then message, Cancel, Delete; further swipes right stay on Delete; swiping left returns to Cancel and the message; no background element is reached | `ios-s2-dialog.tsv` |
| iOS | VoiceOver | focus targets only | rows after scrolling the list | PASS for order (name, status, ms ascending), **with a defect**: after the header VoiceOver first reaches off-screen recycled rows (job-101 where job-105 is the first visible; job-176 where job-192 is), because FlashList keeps them in the accessibility tree; VoiceOver would scroll the list back to reach them | `ios-s3-rows-*.tsv`, `ios-list-*.png` |
| iOS | VoiceOver | not tested | focus returns to the trigger after the dialog closes | **not tested**: activation cannot be driven (see above) | `ios-feasibility.txt` |
| iOS | XCUITest `performAccessibilityAudit`, **audit only** | Xcode 27.0, 2 tests | main screen and dialog, default size | main: 0 issues. dialog: 10 issues of type 2, "Potentially inaccessible text", with no element attached (xcodebuild exit 65); cause confirmed in ticket 16: the dimmed screen drawn behind the scrim, hidden from the accessibility tree on purpose (`accessibilityViewIsModal`); with an opaque scrim the same audit reports 0 issues (`a11y-fixed/ios-audit-default-opaque-scrim-control.txt`), and the harness now counts that one element-less kind separately (`behindModalElementless=10`) and fails every other issue | `a11y/ios-audit-default.txt` (original), `a11y-fixed/ios-audit-default-unfiltered.txt`, `a11y-fixed/ios-audit-default.txt` |
| iOS | XCUITest audit, **audit only** | same | largest accessibility size | 0 issues on both screens (exit 0) | `ios-audit-accessibility-extra-extra-extra-large.txt` |
| iOS | `maestro hierarchy`, screenshots, **audit only** | largest accessibility size | no clipped or missing accessible names | names present for the first screen and the dialog; the table is below the fold and was not checked; **defect**: the dialog's action row overflows, Cancel is cut off at the left screen edge (name still in the hierarchy); the heading breaks inside the word "playground" | `ios-axxxl-*` |

No claim of iOS VoiceOver spoken-output support is made: spoken text, role and hint wording and activation were not exercised. A TalkBack claim covers exactly the rows above on one emulator image and one TalkBack build. No physical device was used (D4), and no owner exception is needed for this result.

### Defects and follow-ups (acceptance 5)

No native component was changed in this ticket (other work owns `packages/`); each defect has a follow-up owner in the same effort and the 11 RNTL tests were not touched.

1. DataList header and table semantics on Android (no role or sort state announced, cells without row or column context): ticket 18 (data display).
2. FlashList exposes off-screen recycled rows to VoiceOver ahead of the visible rows: ticket 18.
3. Dialog action row overflows at the largest iOS text size (Cancel clipped; `flexWrap` on the actions row is the likely fix): ticket 16 (overlays). The 10 "potentially inaccessible text" audit issues with the dialog open need an element-level check in the same ticket.
4. LineChart: the image role is not spoken on Android and the SVG axis labels ignore font scale: ticket 20 (charts).
5. iOS spoken text, role and hint wording, VoiceOver activation and focus return are not observable on the simulator: ticket 25 (accessibility qualification closeout) decides whether to accept this scope or ask for a physical-device exception to D4.

## Windows WebView2 catalog and accessibility (ticket rice-ui-v1/03)

Row DSK-windows-amd64, 2026-10-12, channel `windows-x64-eval` (Windows 11 Enterprise Evaluation 10.0.26300 build 26300 on the KVM VM on the pool host, runner `rice-win-eval-rice-ui`), no hosted runner. Workflow `.github/workflows/windows-eval.yml` (manual `workflow_dispatch`, bounded: one run is about 13 minutes, most of it `npm ci` and the Rust build).

| Item | Result |
| --- | --- |
| Run | https://github.com/moabualruz/rice-ui/actions/runs/38252011628, success, built in the run (head 6bfa0fa), 2026-10-12T12:54:43Z to 13:07:20Z |
| Toolchain recorded | rustc 1.99.0 (b940084d7), cargo 1.99.0, Node 24.18.0, WebView2 runtime 154.0.4258.62 (registry and DevTools agree), axe-core 4.14.0, playwright-core 1.64.0 |
| Binary | `rice-ui-desktop.exe` sha256 `9f3f00cb677c879f477247a15edb4229d4a1337aca76b022f55c7a90cccabec6`. The prototype exe (6f1f9a15...) was built from an earlier commit and differs; compared for context only |
| Interactive session | The runner is an auto-logon console session (user `ricevm`, session 1), not a service in session 0, so the window exists. The job asserts session id not 0 and `UserInteractive` true |
| Window and content | Title `Rice UI Catalog` asserted; screenshot of the whole virtual screen (`docs/prototype-evidence/windows/catalog-windows.png`, sha256 `8f142736c1f9987c2e4ddf1286bcd171ad8775c2827736326074692c4211148d`); the window rectangle is cropped and must hold at least 50 distinct colors with no color above 90 percent of the samples (measured: 1252 distinct, dominant share 0.371) |
| axe inside WebView2 | Route that worked: Playwright 1.64 `chromium.connectOverCDP` to the shell's own WebView2 with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`. 13 stories x 3 themes x 2 modes = 78 renders, 0 violations of any impact (`webview2-axe.json`). `tauri-driver` with the Edge driver and `@wdio/tauri-service` were not needed and not tried |
| Evidence record | `evidence-DSK-windows-amd64.json`: schema qualification-evidence/v1, validated with `rice-release schema validate` (moabualruz/rice-release main), `state` hosted, `execution` native, `osBuild` as above, `vmExpiry` 2027-01-10; the WebView2 runtime, axe and screenshot facts sit in `toolVersions` because the schema allows no other fields |

What did not work first, kept as measured facts. Run 38247877586 (commit 3610392) built and launched but the DevTools endpoint never came up: the browser command line of the app (`msedgewebview2.exe --embedded-browser-webview=1 ... --disable-features=...`) carried no `--remote-debugging-port` although bash and a PowerShell child both printed the variable (run 38251300614). The runner is an elevated (High integrity) console, and WebView2 does not honour `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` for an elevated host. Starting the same exe from a scheduled task of the same interactive user at the limited run level (task action is a one-line `.cmd` that sets the variable) gave a browser command line with the flag and an endpoint within seconds (run 38251758003 and the final run). Reproduced by hand over the guest SSH before the workflow change: launched from the elevated SSH session the app could not start a window at all; launched through the task it did. The `reuse-build` dispatch input of that time kept the previous workspace for diagnostic reruns; the final evidence run used a clean build. On `windows-latest` the scheduled task does not drop elevation, so the workflow now sets the documented machine-wide registry value `AdditionalBrowserArguments` for this exe only.

Not covered: Windows arm64 (release ticket 19, manual UTM), keyboard and forced-colors specs inside WebView2, an installer. The record of 2026-10-12 carries the `vmExpiry` of that VM, 2027-01-10; records from `windows-latest` have none.

## SSE subscriber device and webview proofs (ticket rice-ui-v1/05)

Local, 2026-10-12, against the stub API server as a standalone process (`packages/core/test/serve-live-stub.ts`, Node 24, listens on 0.0.0.0:8787, one `tick` event every 500 ms, the watch route requires `Authorization: Bearer`, and every 25 seconds the server is restarted so every connection ends while its event log survives). The playground Live screen (`apps/native-playground/LiveScreen.tsx`, selected by the bundle-time variable `EXPO_PUBLIC_RICE_SCREEN=live`) subscribes with `subscribe` and also runs `useLive`, and counts events, reconnects and sequence gaps (a gap is a `seq` that is not the previous one plus one).

| Target | Fetch | Observed | Evidence |
| --- | --- | --- | --- |
| iOS simulator (iPhone 17, iOS 27.0), host `localhost` | `expo/fetch` injected | state open, 124 events, 2 reconnects, 0 gaps, `useLive` mode stream, 15 loads | `live/ios-expo-fetch.png`, stub log lines with `last-event-id` after each drop |
| iOS simulator | global `fetch` | state open, 195 events (replay from id 1), 0 gaps | `live/ios-global-fetch.png` |
| Android emulator (Pixel 7 API 36), host `10.0.2.2` | `expo/fetch` injected | state open, 328 events, 4 reconnects, 0 gaps, `useLive` mode stream, 28 loads | `live/android-expo-fetch.png` |
| Android emulator | global `fetch` | state open, 430 events, 1 reconnect, 0 gaps | `live/android-global-fetch.png` |

Findings. (1) `expo/fetch` streams on both platforms and reconnects resumed with `Last-Event-ID` (stub log `device-stub.log`: requests from `RiceUIPlayground/1 CFNetwork` and `okhttp/4.9.2` carrying `last-event-id=49` and `99` right after each `DROP`). (2) In an Expo SDK 57 app the global `fetch` already is the `expo/fetch` implementation (`node_modules/expo/src/winter/runtime.native.ts` installs it), which is why the "global fetch" runs stream too; the plain React Native fetch (no body) still maps to `unsupported` and polling, tested with a fake response. Injecting `expo/fetch` stays the explicit route for a bare React Native app. (3) Android Release builds refuse cleartext HTTP; the playground sets `usesCleartextTraffic` through `plugins/with-android-cleartext.js`, a playground-only setting. (4) Build trap measured: Metro caches the inlined `EXPO_PUBLIC_*` value, and the Gradle bundle task is not invalidated by it, so a later build without the variable kept the old bundle; build the component screen with `EXPO_PUBLIC_RICE_SCREEN=component` (any other value) and delete `android/app/build/generated/assets` plus `android/app/build/intermediates/assets` when switching.

Tauri webview, CORS and cookies. `apps/desktop/probe/probe.ts` (bundled into the catalog output as `probe.html` by `npm run probe -w @moabualruz/rice-ui-desktop`, opened by the shell through `RICE_UI_START_PATH`) runs from the webview's own origin: a bearer GET (preflight for `Authorization`), `createProductClient` GET, a credentialed request, `subscribe` for 3 seconds, a second `subscribe` resuming from the last id, then POSTs its report to the stub, whose log is the evidence (an `Origin` header cannot be forged by the page).

| Webview | Origin seen by the server | Result | Evidence |
| --- | --- | --- | --- |
| macOS WKWebView (this MacBook, release binary) | `tauri://localhost` | probe passed: bearer GET 200, client GET 200, cookie round trip 200 (cookie not sent back), stream open with 12 events (ids 1 to 12), resume delivered ids from 13 | `live/macos-probe-stub.log` |
| Linux WebKitGTK (CI job `desktop-linux-launch`, virtual display) | `tauri://localhost` | probe passed with the same checks | CI run 38254114119, sha 0f11b68, step "CORS, cookie and SSE streaming probe from inside the webview" |

Two defects found and fixed by this probe. The first probe run failed on macOS: the stream request never left the webview because the preflight asked for `authorization,cache-control`. WebKit lists `Cache-Control` among the preflight headers of a cross-origin request made with `cache: 'no-store'`, which `subscribe` and the product client always set (and `subscribe` also set a `Cache-Control` header itself). Fix in commit 51c078e: `bypassCache` keeps `no-store` only for same-origin and page-less (Node, React Native) requests, and the stream request carries only `Accept`, `Authorization` and `Last-Event-ID`; unit tests in `bypass-cache.test.ts` and `sse.stub.test.ts`. After the fix the preflight asks for `authorization` only (Linux CI log). Second, a cross-site cookie was not sent back by WebKit in either webview, so cross-origin clients must authenticate with the Bearer token, not a session cookie (documented in `packages/core/README.md`). Not covered here: Windows WebView2 (`http://tauri.localhost`) runs the same bundle but the probe is not wired into that job; the catalog job port 6007 clash did not recur in any run after 38236025337.

## Native accessibility defect fixes (follow-ups of ticket rice-ui-v1/01, owners 16 and 18)

Local, 2026-10-12, same devices and harness as the qualification section above (iPhone 17 simulator iOS 27.0, Pixel 7 AVD API 36, TalkBack 16.0.0.738667889). The harness is `apps/native-playground/a11y/`; results are in `docs/prototype-evidence/a11y-fixed/` and the original failing evidence stays in `docs/prototype-evidence/a11y/`. The fixes are in `packages/native/src/DataList.tsx` and `Dialog.tsx` with tests in `DataList.a11y.test.tsx` and `Dialog.test.tsx` (RNTL: 22 tests, 100 percent statements).

| Defect (ticket 01) | Fix | Before | After |
| --- | --- | --- | --- |
| Android: sort state never announced | A sorted header carries `accessibilityValue` ("sorted ascending" or "sorted descending") and each sort change is announced once with `AccessibilityInfo.announceForAccessibility`; both phrases and the hint come from a `labels` prop with English defaults | FAIL: "Name, Sorts the table by this column"; activating announced nothing | PASS (TalkBack log): activating announces "Sorted by Name, sorted ascending" then "..., sorted descending"; focusing the header again speaks "Name, sorted descending", and the header is spoken as a heading |
| Android: no table, row and cell semantics | Each body cell is an accessible focus stop whose label names its position in the `labels` words ("job-78, row 84, column 1", then "neutral, column 2"; the header is row 1); header cells keep the heading flag of `accessibilityCollectionItem` (TalkBack speaks "Heading"); iOS is unchanged | cells without context | **Fixed in ticket 18** (TalkBack 16, Pixel 7 emulator): `a11y-fixed/android-s3-rows-mid.tsv` and `-end.tsv`, harness checks "TalkBack speaks row and column for the cells". `accessibilityCollection`, which would let TalkBack say "In grid, 205 rows, 3 columns" and the positions itself, was measured and rejected: React Native 0.86.3 applies it to a ScrollView only (on a plain View it is ignored), reads `itemCount` and an `itemIndex` collection item of every direct child of the scroll content on each accessibility event (the FlatList contract), and on a FlashList that crashed the app (`NoSuchKeyException: itemCount`, then `IllegalStateException: Cannot remove child at index 87 ... only 87 children`). No native module was needed |
| iOS: FlashList exposes off-screen recycled rows to VoiceOver first | Rows outside the viewable range, with one margin row on each side so VoiceOver can still move on and scroll, get `accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"`; the range comes from FlashList `onViewableItemsChanged`, and nothing is hidden before the first report | first stop after the header was up to four rows early (job-101 where job-105 was first visible; job-176 where job-192) | PASS: first stop is the first visible row or the margin row above it (mid: job-105 with job-106 visible; end: job-192 equal to the first visible); order name, status, ms holds. The oracle in `ios-scenarios.sh` was changed from "equal to the first visible row" to "first visible row or the margin row above it" to match the design; the original strict failure remains in `a11y/ios-scenarios.log` |
| iOS: dialog Cancel clipped at the largest text size | The action row wraps (`flexWrap: 'wrap'`), so at the largest size Delete moves to its own line | Cancel frame x -20 to 171 on a 16 to 386 card (cut off at the left edge) | Cancel x 168 to 361 and Delete x 179 to 361, inside the card; screenshot `a11y-fixed/ios-axxxl-dialog.png`; new oracle `ios-dialog-clipping.sh` fails on the old dump and passes on the new one (`a11y-fixed/ios-dialog-clipping.txt`) |

Android result (after ticket 18: 19 PASS, 0 FAIL in `a11y-fixed/android-scenarios.log`, 0 crashes in the logcat stream; before: 16 PASS, 0 FAIL in `android-scenarios.log` (the harness is flaky: earlier full runs the same day lost an activation gesture, overlapped by my own mistake, or hit a parse artifact of the TalkBack log, which is kept as `android-scenarios-run1-harness-parse-flake.log`; the passing log is a clean single run on the final code)). iOS result: VoiceOver focus order and dialog checks PASS (`ios-scenarios-run1-s1-s2.log`), rows, text size and clipping PASS (`ios-scenarios-s3-s5.log`); the XCUITest audit at the largest size reports 0 issues and at the default size reports 10 "Potentially inaccessible text" issues with the dialog open, all of them the screen behind the scrim (see the table above and ticket 16). Scope is unchanged: VoiceOver evidence is focus targets only, not spoken output, and a TalkBack claim covers one emulator image and one TalkBack build.

Not fixed by this work (still open in their tickets): the LineChart image role and fixed-size axis labels (ticket 20), VoiceOver activation and focus return (ticket 25).

## Vitest 5 versus 4.1 (ticket rice-ui-v1/10, conflict C-4)

Decision: keep Vitest 4.1.x (`^4.1.11`, installed 4.1.11) for now. Date 2026-10-12, this MacBook (Apple Silicon, Node 24.18.0), Vite 8.3.4, Storybook 10.6.1.

Method. Two clean clones of the repository at the same commit, each with its own `npm ci`; the second only has `vitest` and `@vitest/coverage-v8` raised to 5.0.4 (then to 5.0.3, the version the ticket names) in the tokens, core and web packages. The commands are the packages' own: `vitest run` for tokens and `vitest run --coverage` for core and web, wall clock from `node -p Date.now()` around each command (process start included), alternating 4.x and 5.x within each round, 7 rounds, medians. The host was busy with other work (load average 15 minute: 32), so the numbers are indicative, not a benchmark.

| Package | Tests | 4.1.11 median | 5.0.4 median | 5.0.3 median |
| --- | --- | --- | --- | --- |
| tokens | 223 | 476 ms | 434 ms | 466 ms (4.1.11: 485 ms) |
| core (with coverage) | 98 | 2086 ms | 2054 ms | 2076 ms (4.1.11: 2090 ms) |
| web (with coverage) | 40 | 1730 ms | 1507 ms | 1671 ms (4.1.11: 1658 ms) |

Other facts. All three versions pass all tests with no config change; coverage tables are identical (core 95.12 percent statements overall, sse.ts 94.77, useLive.ts 91, client.ts 100); `npm ls` shows no peer warning; Vitest 5.0.3 needs Node `^22.12.0 || ^24.0.0 || >=26.0.0` and Vite `^6.4 || ^7 || ^8`, which this repository meets; Storybook's `@storybook/addon-vitest` 10.6.1 accepts `^3 || ^4 || ^5` but this repository does not use that addon (the catalog is checked by Playwright and axe), so Storybook gives no reason to move. 5.0.4 was published the same morning (2026-10-12T09:47Z); 5.0.3 on 2026-09-30.

Reason. No measured benefit (differences between 0 and 9 percent, inside the noise of a loaded host, and 5.0.3 shows none), no feature this repository needs, and a new major whose latest patch is hours old. Revisit when the Storybook Vitest addon or browser mode is adopted, when 4.x stops receiving fixes, or at the next dependency window. The swap itself is mechanical (three `package.json` lines and the lockfile).
