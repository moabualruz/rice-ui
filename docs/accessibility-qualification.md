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

The [portable native receipt](prototype-evidence/platform-matrix/native-scoped-0c7aa04.json) binds
actual default-size iPhone catalog (66 cases, 134 viewports), graph (5, 15) and federation (3, 11)
audits at 0c7aa04, each with zero findings. The viewers audit is recorded separately at the same
base plus its exact frozen source delta: 5 cases, 17 viewports, zero findings. Its unchanged strict
assertions and 20-gesture limit cover the corrected outer catalog height, native log line names and
read-only Timeline text traits. These are separate binary/input scopes, not a full changed-head,
all-theme, text-scaling, Maestro or spoken VoiceOver qualification.

The same receipt records nine Android TalkBack fixtures across eight components on the retained
0c7aa04 catalog APK. It includes actual names, selected roles/states and a Switch off-to-on action.
The first family attempt stopped at a picker setup failure after five completed fixtures; the
corrected remainder passed separately. Chart image role remains unspoken, and already-open Dialog
content does not prove transition, background exclusion or focus return. All-component traversal,
recycling, overlays and text scaling remain open. A real post-contact exit-71 fixture verifies the
maintained helper's EXIT contact release; interrupt/termination cleanup is not independently proved.

The [readonly viewer receipt](prototype-evidence/platform-matrix/native-readonly-viewers-2c5990c.json)
records actual Android TalkBack speech at 2c5990c: default and hostile Diff, default and hostile
LogViewer, and one Timeline fixture. All expected line context and escaped text were spoken;
the focused nodes were passive, and corrected Diff/log content was explicitly focusable.
Callback-free Diff rows use text semantics and decorative log numbers are hidden from accessibility.
Log content retains its localized line name and explicit text accessibility. Callback-enabled
anchors remain separate actions, covered by their retained unit tests; this run does not qualify
their native activation or complete traversal.

The original inactive-action RED, stale generated-package build and skipped default log speech
remain preserved. The final native flows succeeded, while their original supervisor rejected an
additional focusability check on a Timeline heading that TalkBack actually read. A separate closeout
validates the retained raw XML, utterances, immutable flows, artifact and exact cleanup; it preserves
that supervisor failure and limits explicit focusability to the corrected content rows. No successful
flow was replayed or expected speech weakened. This default-theme/font scope does not qualify every
native component, six-mode runtime, scaling, other platform or spoken VoiceOver.

A [fresh native macOS receipt](prototype-evidence/platform-matrix/macos-arm64-embedded-axe-0c7aa04.json)
records the same 180-render Aria/Docs scope at 0c7aa04, zero findings and owned native app cleanup.
It does not replace broader desktop, keyboard or screen-reader requirements.

The desktop scoped probes disable the same three page-level landmark rules as catalog story
frames because a component story is not a product page. The adoption fixture checks the entire
assembled page without those exemptions. Neither scope can substitute for the other.

## Original native component evidence

The [joined native component record](prototype-evidence/platform-matrix/original-native-component-scope-20261016.json)
records the original 51 components at their actual source and artifact scopes. The iPhone Maestro
evidence joins the 396-visit catalog run, the original graph and viewer flows, and the separately
recorded FederationPanel flow: all three original cases across six theme/mode combinations, native
exit 0. The existing strict audit-only union covers all 79 original cases and 177 viewports with
zero findings, including the affected StatusMatrix and ExplainTree corrections. Android joins
the original catalog and named scene flows with actual component-level TalkBack witnesses.

These are joined, bounded records. They are not one newly executed current-head matrix. The iOS
audit-only alternative does not establish full spoken support: 66 of 79 original full-name cases
are qualified and 13 cases across 11 components remain open under the Rice UI native qualification
owner in UI29. The full-name oracles and recorded failures are unchanged; product AX names,
shortened service output and diagnostic audio do not close them. Android ConfigForm speech also
retains its separate control-geometry limit. Products must qualify their own assembled surfaces.

## Family manual WCAG 2.2 AA checklist

The checklist below records agent-operated manual visual and keyboard inspection of named
representative stories on 2026-10-14, with automated and role evidence kept at their original scope.
The [manual receipt](prototype-evidence/platform-matrix/manual-family-review.json) binds the inspected
source inputs and all 36 retained 320/640px images. All 18 narrow images were visually inspected.
Actual Chrome toolbar 200 percent zoom and keyboard actions were inspected separately through CUA;
the 640px/deviceScaleFactor2 images are only the existing project approximation. No human or spoken
screen-reader acceptance is inferred. The original [component checklist](accessibility-gate.md)
remains historical evidence, including its then-open text-spacing check.

Every named family was reviewed for 1.4.10 reflow at 320px and 1.4.12 text spacing with line-height 1.5,
paragraph margin 2em, letter-spacing .12em and word-spacing .16em. Actual 200 percent focus is named
where interactive; static content has no focus stop. The isolated fixtures render no repeated help,
repeated user-entry flow or cognitive authentication challenge, so 3.2.6, 3.3.7 and 3.3.8 are N/A at
that scope. Products must inspect their own assembled help, entry and authentication. Live status
copy and roles are inspected where present; 4.1.3 spoken announcements remain an AT gap. BODY or
repeat document-wrap captures are excluded from target/traversal qualification. Current focused
checkbox target-size cases 3, 6 and 8 passed all 3 engines after the 24px selection target correction.

| Family | Automated geometry observations | Keyboard and role observations | Manual representatives and remaining screen-reader scope |
| --- | --- | --- | --- |
| Buttons, fields and selection | `packages/web/e2e/reflow.spec.ts` checks every story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry at 360 px; `packages/web/e2e/forced-colors.spec.ts` checks a button focus ring of at least 2 px; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over catalog stories. | PARTIAL. `packages/web/e2e/forms.spec.ts` covers radio, select, combobox, search, checkbox, switch, slider and field errors; `packages/web/e2e/keyboard.spec.ts` covers Button tab, activation and no-trap behavior; `packages/native/src/forms/forms.test.tsx` asserts native labels, hints and states with RNTL. | Long labels and error copy wrap at 320px with imposed spacing. Actual Chrome 200 percent focused field has a fully visible 2px cyan outline. N/A: the inspected form controls require no dragging. Rendered error text is inspected; spoken field errors are not captured. Complete current-family AT output remains unqualified. |
| Dialogs, menus, sheets and toasts | `packages/web/e2e/overlays.spec.ts` exercises the desktop and 200 percent zoom setups; `packages/web/e2e/reflow.spec.ts` and `packages/web/e2e/target-size.spec.ts` check layout and focus-stop geometry; `packages/web/e2e/forced-colors.spec.ts` checks dialog focus rings; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/overlays.spec.ts` checks dialog, alertdialog, menu, menuitem, tooltip, status, alert and notification-region behavior; `packages/web/e2e/keyboard.spec.ts` checks dialog trapping, Escape and focus return; `packages/native/src/overlays/overlays.test.tsx` and the retained native logs cover named historical scenarios. | Long dialog content scrolls. At actual Chrome 200 percent, Tab exposes Close with a full 2px cyan outline within 960x461; Escape closes. Toast exposes notification, alertdialog and status text. N/A: these inspected triggers/dialog/toast require no dragging. Notification/status DOM and visual copy observed; spoken announcements are not captured. Complete current-family AT output remains unqualified. |
| Tables, lists and pagination | `packages/web/e2e/data.spec.ts` checks virtualized rows and sticky-header geometry; `packages/web/e2e/reflow.spec.ts` checks 320 px and 200 percent layout; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/data.spec.ts` and `packages/web/e2e/keyboard.spec.ts` check grid, row, rowheader, gridcell, columnheader, checkbox and search roles, arrow traversal and sorting; `packages/native/src/DataList.a11y.test.tsx` and `packages/native/src/DataList.order.test.tsx` assert native row and column behavior. | 320px reflow and spacing inspected. At actual Chrome 200 percent, Enter enables Name column resizing; ArrowRight changes 309px to 319px and Escape commits a widths status with name 319. Keyboard resize is an observed alternative to dragging. Visible widths status observed; spoken row/column/pagination output is not captured. Complete current-family AT output remains unqualified. |
| Shell, navigation, search and wizards | `packages/web/e2e/shell.spec.ts` checks a 320 px layout; `packages/web/e2e/reflow.spec.ts` checks every story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/shell.spec.ts` checks skip-link, main, navigation, link, dialog, searchbox, option and status roles plus focus order and return; `packages/web/src/config/Wizard.test.tsx` and `packages/native/src/shell/shell.test.tsx` provide component and native assertions. | 320px reflow and spacing inspected. Actual Chrome 200 percent exposes the visible Skip to content link and its colored focus background. N/A: inspected shell/wizard interactions require no dragging. Rendered navigation and wizard copy observed; spoken landmark/current-page/progression output is not captured. Complete current-family AT output remains unqualified. |
| Charts, metrics and statuses | `packages/web/e2e/charts.spec.ts` checks plot and table geometry, dense-series thinning and band layout; `packages/web/e2e/reflow.spec.ts` and `packages/web/e2e/target-size.spec.ts` check reflow and target geometry, including chart alternatives; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/charts.spec.ts` checks figure, img, table, cell and button roles with arrow, Home and End traversal; `packages/web/src/status/MetricTile.test.tsx`, `packages/web/src/status/StatusMatrix.test.tsx` and `packages/native/src/status/status.test.tsx` assert status and metric labels and states. | 320px reflow and spacing inspected. Actual Chrome 200 percent Enter opens the chart table; all 7 rows match the plot labels and values. View as chart has a visible cyan 2px outline. Evaluating status includes words and a glyph independently of color. N/A: inspected chart/table toggle and static status require no dragging. Chart narrative/table equivalence and static status meaning visually inspected; spoken values/live status are not captured. Complete current-family AT output remains unqualified. |
| Config, federation and integration panels | `packages/web/e2e/reflow.spec.ts` checks every catalog story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over ConfigForm, Wizard and integration stories. | PARTIAL unit and role observations. `packages/web/src/config/ConfigForm.test.tsx`, `packages/web/src/config/Wizard.test.tsx` and `packages/web/src/FederationPanel.test.tsx` assert control and panel behavior; `packages/native/src/config/config.test.tsx` covers native config roles and state. No dedicated current-family browser keyboard traversal is observed. | 320px reflow and spacing inspected. Actual Chrome 200 percent ConfigForm focused field has a full 2px cyan outline. The owner-authentication fixture presents explanatory configuration/status, with no credential entry or cognitive challenge. N/A: inspected form/panel interactions require no dragging. Visible field/source/status copy inspected; spoken field recovery and panel boundaries are not captured. Complete current-family AT output remains unqualified. |
| Diff, logs, timeline, explain and graph | `packages/web/e2e/viewers.spec.ts` checks dense viewer DOM and in-viewport behavior; `packages/web/e2e/graph.spec.ts` checks focused-node containment and graph reset; `packages/web/e2e/reflow.spec.ts` and `packages/web/e2e/target-size.spec.ts` check layout and focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over stories. | PARTIAL. `packages/web/e2e/viewers.spec.ts` checks grid, row, log, searchbox, button and heading/link roles with key traversal; `packages/web/e2e/graph.spec.ts` checks group, treegrid, row, region and status roles with arrow traversal; native viewer and graph assertions are referenced by `packages/native/src/viewers/viewers.test.tsx` and `packages/native/src/graph/graph.test.tsx`. | 320px reflow and spacing inspected. Actual Chrome 200 percent LogViewer search has a full 2px cyan outline. Graph ArrowRight traverses node, edge, next node and follows focus into view; full next-node name is exposed. Graph nodes are not draggable. Named zoom/reset buttons and arrow traversal are inspected graph alternatives; no node dragging exists in this fixture. Graph status DOM observed; spoken diff/log/tree relationships and updates are not captured. Complete current-family AT output remains unqualified. |
| Primitives, empty/error/redaction/evidence surfaces | `packages/web/e2e/reflow.spec.ts` checks every story at 320 px and 200 percent zoom; `packages/web/e2e/target-size.spec.ts` checks focus-stop geometry; `packages/web/e2e/catalog-a11y.spec.ts` runs axe over state and evidence stories. | PARTIAL role and state assertions. `packages/web/src/data/states.test.tsx` and `packages/web/src/status/EvidencePanel.test.tsx` cover empty, failed, redacted and evidence states; native state coverage is in `packages/native/src/data/data.test.tsx` and `packages/native/src/status/status.test.tsx`. not observed: a dedicated family keyboard traversal run. | 320px reflow and spacing inspected. Actual Chrome 200 percent evidence text wraps without horizontal page scroll; Evidence read/Evidence relied on regions retain meaning. The inspected static evidence and redaction content has no focusable control. N/A: inspected static evidence/redaction content has no dragging. Rendered meaning inspected; spoken evidence/redaction/live status are not captured. Complete current-family AT output remains unqualified. |

The filled checklist is limited to these representatives and states. It does not turn source, RNTL,
axe or visual inspection into actual spoken output, and does not qualify every current story or
assembled product. Full native component and desktop acceptance stays separate.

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
- Full current-component native qualification, complete family/state AT checks, physical devices
  and spoken iOS VoiceOver wording remain unqualified. Platform additions and actual device
  acceptance are separate requirements; this statement does not close their Rice dependencies.

- Android readonly Diff/log inactive actions and skipped log content: corrected at 2c5990c with
  actual passive-node and spoken-label evidence in the readonly viewer receipt. Their original RED
  and setup refusals remain retained. Complete component/state traversal and native anchor actions
  remain open at this scope.

## Android pool capability

The [Android pool record](prototype-evidence/platform-matrix/android-pool/evidence-MOB-android-emu.json)
binds the actual Android emulator artifact, pinned SDK and native KVM on the Linux x86_64
`nvme-1` pool slot. Its [capability receipt](prototype-evidence/platform-matrix/android-pool/capability.json)
retains provider run38929095781/job117068174557, the real runner UID/cgroup, Android build,
one successful Settings Maestro flow and owned namespace/AVD cleanup. Record timestamps are
the provider job's UTC bounds; the raw Maestro XML retains its original local-clock timestamps.
This is the executor capability requested by UI23. Rice application, component and assistive
technology qualification keep their separately recorded scopes. The configured one-launch retry
was not exercised by this successful run; earlier native failures remain in the owner archive.

## iPad row metadata

The [iPad metadata supplement](prototype-evidence/platform-matrix/ipad-original-four/metadata-supplement.md) records actual OS builds recovered from the original split-phase results and one current attempt on the exact retained app. That current attempt records iOS27.0/build24A434 and native exit1 after the unchanged title assertion failed in the retained partial window. Its formal release record validates structurally; it supplies metadata and does not claim a new behavior pass. Earlier accepted portrait, landscape and split evidence remains separate, and the original orientation phase historical OS build stays uncaptured.

## Retained proof locations

Repository-relative references under `docs/prototype-evidence/platform-matrix/` are the portable
retained artifacts. External proof ID `infra-android76-pool-38929095781` is retained by the
homelab delivery owner under `~/.local/state/agent-execution/abualruz-homelab/evidence/android76/`.
Its complete downloaded `pool-439801a-artifacts/` payload is hash-bound by the portable capability
receipt. GitHub artifact expiration does not remove that retained owner copy.

External proof ID `ui-23-25-wave-034a7dc` identifies the operator-owned archive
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

The same `ui-takeover-787e3ed7` proof ID resolves current native receipts under `native-current/`.
The readonly viewer receipt binds every raw hierarchy, focus record, utterance and native flow by
digest. It retains the original failed supervisor separately from its qualified closeout.
Inactive heavy baseline payloads formerly under `frozen-ios/`, `frozen-android/`, `audit-01cf8c2/`
and `ios-catalog/` are preserved on the runner-owned PC archive
`~/rice-ui-retained-native-baselines-451100f/payload/`, with the same subtree names.
Full file hashes matched before removal of only the recorded heavy local payload; original local
metadata and other logs remain. The preservation receipt has SHA256
`7eb65348f6692b29dc4f03f50886aadd643385203e6ade617ce4642076194a16`.
Original paths resolve through that archive; moving them does not qualify a newer source or runtime.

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

## Screen-reader qualification per host

[`screen-reader-host-matrix.json`](screen-reader-host-matrix.json) records, per UI host, the
renderer, assistive technology, flows, retained evidence digests, result and scope.
`apps/desktop/test/accessibility-host-matrix.test.mjs` runs in the merge gate. It checks every required
row and its evidence digests, and it holds the list of hosts that had a real run, with the one result
each may claim. Promoting another host therefore needs a reviewed change to that list, not only new text.
It cannot judge what an evidence file proves; the reviewer does.

Only the iOS simulator (VoiceOver, focus order only) and the Android emulator (TalkBack, limited speech)
are real runs. Browser engines, macOS WKWebView (VoiceOver), Linux WebKitGTK (Orca) and Windows WebView2
(NVDA, Narrator) stay not qualified until a real run on that host is retained.
