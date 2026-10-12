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
| iOS simulator (iPhone 17, iOS 27.0, Xcode 27.0) | Yes: Release build of the Expo app, Button/Dialog/FlashList table/SVG chart | Maestro finds the controls by text and accessibility name and drives the dialog; RNTL role and name checks (see native row). No VoiceOver run | Maestro smoke flow `apps/native-playground/.maestro/smoke.yaml` passed | local simulator (D4) | `ios-iphone17.png`, `ios-dialog.png`, `ios-light.png` |
| Android emulator (Pixel 7 AVD, API 36 google_apis arm64) | Yes: Release APK, same screens | Same as iOS; no TalkBack run | Same Maestro flow passed | local emulator (D4) | `android-dialog.png`, `android-light.png` |
| Native unit tests (jest-expo 57.0.5 + RNTL 14.1.0) | n/a | Role, name, state and `aria-sort` asserted; container roles asserted as props (see findings) | 11 tests, 100 percent statements | local; CI run 38227697642 (`ci` job) | `packages/native/src/*.test.tsx` |
| Tauri 2.12.3, macOS arm64 | Yes: the catalog loads in the window | not run (no free WKWebView driver; WebdriverIO tauri service not tried) | none beyond launch | local, ad-hoc signed `.app`, 11.36 MiB | `tauri-macos.png` |
| Tauri, Linux x86-64 | Yes: launched under a virtual display (weston headless plus rootful Xwayland), window "Rice UI Catalog", held 30 s, 1280x800 screenshot of the catalog (see the Linux section below) | axe-core 4.14.0 inside the real WebKitGTK webview, 12 stories x 3 themes x 2 modes: 0 violations, via tauri-driver 2.1.0 | none beyond launch and axe | CI run 38236025337, job `desktop-linux-launch` (success, 4 m 38 s, self-hosted pool); also run by hand on the pool host | `linux-amd64-catalog.png`, job log |
| Tauri, Windows x86-64 | Window created: the process stayed up 8 s and reported the window title "Rice UI Catalog"; WebView2 content was not captured | not run | smoke start only | hosted `windows-latest` (image `windows-2025-vs2026`), run 38228148027, job 11 m 30 s (about 12 billed minutes; 24 included minutes if the documented 2x multiplier holds) | exe 10,643,968 bytes, sha256 `6f1f9a15dc613dcdedd4a2ca0008f58ce677cfa034ce14c7262ad9ef1626c1e5` |

Not qualified, stated plainly: VoiceOver and TalkBack runs, iPad and tablet layouts, Windows WebView2 rendering, Tauri accessibility automation on macOS and Windows, `@storybook/react-native`,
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

`.github/workflows/ci.yml` (self-hosted Linux pool): `ci` (build, typecheck, Biome with accessibility rules, vitest and jest with coverage floors, dash check), `catalog` (Storybook build and the axe Playwright
specs, one retry), `desktop-linux` (Tauri binary). `.github/workflows/windows.yml`: manual `workflow_dispatch` on `windows-latest`, one 25 minute bounded job. No macOS job: the moabualruz repositories use only
`[self-hosted, linux, x64, generic]` (plus a hosted `macos-latest` in one disabled workflow), and the MacBook laptop runners are registered to the Cura-OS organization, so they do not serve this repository.

## Linux Tauri launch (ticket rice-ui-v1/02)

Row DSK-linux-amd64, date 2026-10-12. Scope: **CI** (run 38236025337, job `desktop-linux-launch`, commit d9c37a4, runner slot `nvme-2` of the mkh-pc pool, success in 4 m 38 s) and **local on the pool host** (one by-hand run of the same scripts, used for the committed screenshot). Wayland-native rendering, Linux arm64 and the system tray are out of scope.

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
