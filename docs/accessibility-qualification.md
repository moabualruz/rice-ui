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
Automation and source review are identified separately from a human or screen-reader run.
The component-level original checklist in [accessibility gate](accessibility-gate.md) remains
historical evidence, including its open text-spacing check.

| Family | Current evidence or review input | Manual WCAG disposition |
| --- | --- | --- |
| Buttons, fields and selection | React Aria/RNTL named roles, disabled state, keyboard tests and manifest references; original ActionButton runtime scopes above | PARTIAL: original button checks only. NOT CHECKED: complete current-family focus visibility, text spacing and cognitive/auth flows |
| Dialogs, menus, sheets and toasts | Focus containment/return and native historical traversal logs; original Dialog axe scopes above | PARTIAL: original dialog and earlier named native scenarios. NOT CHECKED: all current overlays, screen-reader announcements and focus not obscured at enlarged text |
| Tables, lists and pagination | DataTable keyboard/axe subset; DataList row/column and off-screen recycling fixes in original native evidence | PARTIAL: named original scenarios. NOT CHECKED: complete current grid/list virtualized traversal, sticky-header focus, resize/reorder alternatives and enlarged text |
| Shell, navigation, search and wizards | Product-owned shell/table reference; AppShell skip-link/browser assertion, shell source/tests in the manifest | PARTIAL: reference skip link and page axe only. NOT CHECKED: complete-family 200 percent zoom focus order, consistent help and accessible auth |
| Charts, metrics and statuses | Manifest references to text/table alternatives, tone glyphs and token contrast; original native chart layout inputs | NOT CHECKED: human equivalence of every chart's narrative/table, color-independent meaning and current screen-reader status announcements |
| Config, federation and integration panels | Product-neutral labels/props and component source/tests linked by the manifest | NOT CHECKED: current human error recovery, redundant entry, accessible auth, disclosure order and consistent help across assembled product screens |
| Diff, logs, timeline, explain and graph | Viewer/graph named regions and keyboard source/tests; LogViewer announcements default off, GraphCanvas has a text outline alternative | NOT CHECKED: human large-data reading order, interaction parity, status announcements, text spacing and every graph explanation alternative |
| Primitives, empty/error/redaction/evidence surfaces | Manifest references, token contrast and labels supplied by the consumer | NOT CHECKED: assembled messages in context, information equivalence and screen-reader wording |

For every family, the next authorized manual run must record: 1.4.10 reflow, 1.4.12 text spacing,
2.4.11 unobscured focus at 200 percent zoom, 2.5.7 dragging alternatives where applicable,
3.2.6 consistent help, 3.3.7/3.3.8 entry/auth and 4.1.3 live status. Use N/A only after establishing
that the assembled surface genuinely has no applicable interaction. A source inspection or a
no-violations axe run cannot answer the remaining human and screen-reader questions.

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
