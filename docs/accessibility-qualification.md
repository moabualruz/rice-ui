# Accessibility qualification scope

Rice UI is **tested against WCAG 2.2 AA at the recorded scope, not certified compliant**. Automated
axe, token contrast, unit and keyboard checks provide different evidence from screen-reader
use. No web screen-reader support or complete cross-platform WCAG conformance is claimed.
Products must qualify their own assembled surfaces, content, auth and transport behavior.

## Component and platform inventory

`npm run gen:a11y-matrix` derives `accessibility-matrix.json` from the component manifest and the
scoped records in `accessibility-evidence.json`. `npm run check:a11y-matrix` is in the canonical
CI phase. It includes every exported manifest surface and all 13 required browser/native/desktop
targets. A missing component reference, platform availability, required target, evidence file or
unsupported reason fails. Every recorded evidence reference is bound to its SHA256, so altered
retained bytes fail instead of silently preserving a qualification. Embedded macOS receipts also
pass the native runner's canonical validator: successful status, every expected render, no violations
and the embedded origin. Negative tests include actual failed and incomplete retained receipts.

An `evidence` cell with `source-inspected-only` means only that its source/test references exist;
it does not mean a runtime check passed. `partial-recorded-scope` means a named record covers
only its stated component, source revision and target. Provider/style/hook/utility exports are
not standalone controls and carry an explicit not-applicable reason. Unsupported platform cells
carry their manifest reason. Neither category turns an untested supported control green.

The matrix is a completeness and provenance inventory, not a runtime pass counter. A new record
requires the real source revision and retained files. Historical passes do not automatically
qualify a changed component or a different runtime.

## Recorded runtime boundaries

- Firefox/Linux WebKit: the original three primitives, with keyboard at desktop and 200 percent
  zoom, at the recorded d15f221 revision. Linux WebKit is not Safari on a physical Apple device.
- Native Linux arm64: an actual aarch64 Tauri build, nonblank Xvfb launch and 180 scoped Aria/docs
  renders inside WebKitGTK at 034a7dc, zero axe violations. Not every current story or Wayland.
- Native macOS arm64: an actual Mach-O binary, embedded same-origin probe in WKWebView,
  `tauri://localhost`, 180 scoped Aria/docs renders at the same UI source revision, zero axe
  violations. The browser compatibility user agent says Intel; `file` confirmed native arm64.
  This is not a standalone Playwright WebKit surrogate or a VoiceOver check.
- Published adoption fixture: its own initial GET and real SSE-triggered changed rows, AppShell,
  table and full-page Chromium axe across 18 width/theme/mode combinations. This reference is not
  the complete catalog. An independent published 0.5.0 iPhone 17 / iOS 27.0 Release app also passed
  the actual Maestro initial GET and changed-row SSE flows on 2026-10-13. Its corrected safe-area
  screenshot and source/lock/binary digests are in
  [the scoped receipt](prototype-evidence/platform-matrix/adoption-ios-evidence.json). Native Hermes
  export alone remains build evidence; this native fixture pass is not current-catalog or screen-reader qualification.
- Earlier simulator/emulator screen-reader evidence and defect fixes remain in
  [prototype results](prototype-results.md) and their original logs. Their scopes, versions,
  audit-only cases and failures are not erased by this inventory.

The desktop scoped probes disable the same three page-level landmark rules as catalog story
frames because a component story is not a product page. The adoption fixture checks the entire
assembled page without those exemptions. Neither scope can substitute for the other.

## Family manual WCAG 2.2 AA checklist

The following is the complete family checklist disposition, not invented human acceptance.
`PARTIAL` is existing limited evidence; `NOT CHECKED` means no current complete manual family run.
The columns separate automated geometry, automated keyboard and role observations, and gaps that
require a human or assistive technology (AT) run. A cited browser or unit test is not a human or
screen-reader run. In the last column, `not observed` means no qualifying observation exists and
`human/AT required` identifies evidence that automation cannot supply.
The component-level original checklist in [accessibility gate](accessibility-gate.md) remains
historical evidence, including its open text-spacing check.

| Family | Automated geometry observations | Keyboard and role observations | Human and screen-reader gaps |
| --- | --- | --- | --- |
| Buttons, fields and selection | `packages/web/e2e/reflow.spec.ts` checks every story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry at 360 px; `packages/web/e2e/forced-colors.spec.ts` checks a button focus ring of at least 2 px; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over catalog stories. | PARTIAL. `packages/web/e2e/forms.spec.ts` covers radio, select, combobox, search, checkbox, switch, slider and field errors; `packages/web/e2e/keyboard.spec.ts` covers Button tab, activation and no-trap behavior; `packages/native/src/forms/forms.test.tsx` asserts native labels, hints and states with RNTL. | not observed: complete current-family human focus visibility, text spacing, cognitive/auth and redundant-entry behavior; human/AT required: spoken names, states and error announcements, including native screen-reader output. |
| Dialogs, menus, sheets and toasts | `packages/web/e2e/overlays.spec.ts` exercises the desktop and 200 percent zoom setups; `packages/web/e2e/reflow.spec.ts` and `packages/web/e2e/target-size.spec.ts` check layout and focus-stop geometry; `packages/web/e2e/forced-colors.spec.ts` checks dialog focus rings; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/overlays.spec.ts` checks dialog, alertdialog, menu, menuitem, tooltip, status, alert and notification-region behavior; `packages/web/e2e/keyboard.spec.ts` checks dialog trapping, Escape and focus return; `packages/native/src/overlays/overlays.test.tsx` and the retained native logs cover named historical scenarios. | not observed: all current overlays at enlarged text, focus not obscured and complete dismissal alternatives; human/AT required: spoken dialog names, focus movement and toast announcements. |
| Tables, lists and pagination | `packages/web/e2e/data.spec.ts` checks virtualized rows and sticky-header geometry; `packages/web/e2e/reflow.spec.ts` checks 320 px and 200 percent layout; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/data.spec.ts` and `packages/web/e2e/keyboard.spec.ts` check grid, row, rowheader, gridcell, columnheader, checkbox and search roles, arrow traversal and sorting; `packages/native/src/DataList.a11y.test.tsx` and `packages/native/src/DataList.order.test.tsx` assert native row and column behavior. | not observed: complete current virtualized grid/list traversal, sticky-header focus, pagination announcements and resize/reorder alternatives; human/AT required: spoken row and column context and focus behavior at enlarged text. |
| Shell, navigation, search and wizards | `packages/web/e2e/shell.spec.ts` checks a 320 px layout; `packages/web/e2e/reflow.spec.ts` checks every story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/shell.spec.ts` checks skip-link, main, navigation, link, dialog, searchbox, option and status roles plus focus order and return; `packages/web/src/config/Wizard.test.tsx` and `packages/native/src/shell/shell.test.tsx` provide component and native assertions. | not observed: complete-family 200 percent zoom focus order, consistent help and accessible authentication; human/AT required: screen-reader landmarks, current-page and wizard progression announcements. |
| Charts, metrics and statuses | `packages/web/e2e/charts.spec.ts` checks plot and table geometry, dense-series thinning and band layout; `packages/web/e2e/reflow.spec.ts` and `packages/web/e2e/target-size.spec.ts` check reflow and target geometry, including chart alternatives; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/charts.spec.ts` checks figure, img, table, cell and button roles with arrow, Home and End traversal; `packages/web/src/status/MetricTile.test.tsx`, `packages/web/src/status/StatusMatrix.test.tsx` and `packages/native/src/status/status.test.tsx` assert status and metric labels and states. | not observed: human equivalence of every chart narrative and table, color-independent meaning and current status behavior; human/AT required: spoken chart values, alternative-table parity and status announcements. |
| Config, federation and integration panels | `packages/web/e2e/reflow.spec.ts` checks every catalog story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over ConfigForm, Wizard and integration stories. | PARTIAL unit and role observations. `packages/web/src/config/ConfigForm.test.tsx`, `packages/web/src/config/Wizard.test.tsx` and `packages/web/src/FederationPanel.test.tsx` assert control and panel behavior; `packages/native/src/config/config.test.tsx` covers native config roles and state. No dedicated current-family browser keyboard traversal is observed. | not observed: current human error recovery, redundant entry, accessible authentication, disclosure order and consistent help across assembled product screens; human/AT required: spoken field errors, panel boundaries and recovery instructions. |
| Diff, logs, timeline, explain and graph | `packages/web/e2e/viewers.spec.ts` checks dense viewer DOM and in-viewport behavior; `packages/web/e2e/graph.spec.ts` checks focused-node containment and graph reset; `packages/web/e2e/reflow.spec.ts` and `packages/web/e2e/target-size.spec.ts` check layout and focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/viewers.spec.ts` checks grid, row, log, searchbox, button and heading/link roles with key traversal; `packages/web/e2e/graph.spec.ts` checks group, treegrid, row, region and status roles with arrow traversal; native viewer and graph assertions are referenced by `packages/native/src/viewers/viewers.test.tsx` and `packages/native/src/graph/graph.test.tsx`. | not observed: human large-data reading order, interaction parity, text spacing and every graph explanation alternative; human/AT required: spoken diff lines, log updates, timeline order, tree relationships and status announcements. |
| Primitives, empty/error/redaction/evidence surfaces | `packages/web/e2e/reflow.spec.ts` checks every story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over state and evidence stories. | PARTIAL role and state assertions. `packages/web/src/data/states.test.tsx` and `packages/web/src/status/EvidencePanel.test.tsx` cover empty, failed, redacted and evidence states; native state coverage is in `packages/native/src/data/data.test.tsx` and `packages/native/src/status/status.test.tsx`. not observed: a dedicated family keyboard traversal run. | not observed: assembled messages in context and information equivalence; human/AT required: screen-reader wording, live status behavior and whether redaction or evidence meaning survives without visual cues. |

For every family, the next authorized manual run must record: 1.4.10 reflow, 1.4.12 text spacing,
2.4.11 unobscured focus at 200 percent zoom, 2.5.7 dragging alternatives where applicable,
3.2.6 consistent help, 3.3.7/3.3.8 entry/auth and 4.1.3 live status. Use N/A only after establishing
that the assembled surface genuinely has no applicable interaction. A source inspection, unit role
assertion or no-violations axe run cannot answer the remaining human and screen-reader questions.

## Defect and gap disposition

- Android table sort announcement and row/column labels: fixed with retained TalkBack evidence
  in `a11y-fixed/`; only that emulator/TalkBack scope is accepted.
- iOS recycled off-screen rows and dialog action clipping: fixed with retained focus/frame and
  screenshot evidence. The original strict-oracle failure is preserved; focus targets are not
  spoken VoiceOver output.
- iOS element-less behind-scrim audit warnings: explicitly separated from other audit issues by
  the existing harness and opaque-scrim control. This is a documented audit artifact, not a waiver
  for arbitrary inaccessible dialog content.
- Linux launch screenshot dimensions: ImageMagick 6 needs `identify`, not `convert identify`.
  The maintained launch script now selects the correct command; the retained-binary corrected
  launch and original failed supervisor observations are preserved outside the source tree.
- Adoption product status outside a landmark: the fixture now places its live status inside
  AppShell's main landmark. Full-page axe runs with the region rule enabled; no library rule was
  disabled to make the fixture pass.
- Adoption product heading overlapped the iPhone status bar in the original native screenshot:
  the product now uses SafeAreaProvider/useSafeAreaInsets and passes the measured insets to
  ScreenContainer, as required by its existing contract. The corrected Release build and both
  Maestro flows passed; the original screenshot and run receipts remain retained. No library change
  or weakened text assertion was needed.
- iPad resized/left-half app placement was exercised without clearing state, but a second companion
  window's XCTest transport failed before a true two-app split was established. The resized window
  is not split-view acceptance. Complete split layout remains open; no device reset was used.
- Full current-component native qualification, complete human family checks, physical devices
  and spoken iOS VoiceOver wording remain unqualified. Platform additions and actual device
  acceptance are separate requirements; this statement does not close their Rice dependencies.

## Retained proof locations

Repository-relative references under `docs/prototype-evidence/platform-matrix/` are the portable
retained artifacts. External proof ID `ui-23-25-wave-034a7dc` identifies the operator-owned archive
of full native prerequisites, builds, original failures and device events outside Git. Ask the Rice UI
delivery owner to resolve that archive ID on its retaining machine; the ID is not a downloadable URL
or a promise that every checkout contains the archive. The iPhone originals are in its
`adoption-device/` subtree. Moving the archive preserves this ID and the cited artifact digests.

External proof ID `ui-takeover-787e3ed7` retains the unchanged earlier iPad Maestro attempts in
`original-ipad-attempts/ipad-attempt/` and `original-ipad-attempts/ipad-retry/`. The delivery owner
resolves this archive on the retaining machine. Its `ipad-attempt-preservation.json` binds every
file's byte count and SHA256 before and after relocation. These generated logs and command JSON
are recovery evidence outside the active source tree; the portable orientation screenshots and
flow inputs remain in `docs/prototype-evidence/platform-matrix/`. They preserve the original failed
setup and retries and do not establish a split-view pass.

The committed `adoption-ios-maestro.log` is a portable copy: only its absolute screenshot prefix was
replaced with `[proof:ui-23-25-wave-034a7dc]`. Its scoped receipt binds the sanitized copy's digest.
The original external log, build log and native events were not edited.

## Repeating the native macOS embedded scope

Build the catalog, run `npm run probe -w @moabualruz/rice-ui-desktop`, then compile the shell into
an owned target directory. Run `node scripts/desktop-embedded-axe.mjs <native-binary> <new-report>`.
The runner starts a loopback-only reporter, launches its own native binary, validates every scoped
render and all axe severities, then reaps the owned app and closes the reporter. No simulator,
Maestro, Apple device driver or private harness modification is needed. This prepared embedded
route is macOS-only; Linux uses the existing WebKitWebDriver route.
