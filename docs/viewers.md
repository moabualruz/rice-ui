# Code and diff viewer, log viewer and timeline

Ticket rice-ui-v1/21, 2026-10-13, this MacBook (Chromium 156, iPhone 17 simulator iOS 27.0, Pixel 7 AVD API 36 `google_apis`
arm64, Maestro 2.11.0). Local evidence unless a line says hosted CI. The viewers are read only: they show, they never apply,
approve or edit.

## What exists

| Component | Web (`@moabualruz/rice-ui-web`) | Native (`@moabualruz/rice-ui-native`) | Headless model (`@moabualruz/rice-ui-core/viewers`) |
| --- | --- | --- | --- |
| `Diff` | grid of rows, unified or split, per hunk controls slot, line anchors, hunk keys, optional highlighter | read-only unified list over FlashList with the same words, anchors and controls slot | `buildDiff`, `splitRows`, `lineAnchor`, `describeLine` over `diff` 9.0.0 |
| `LogViewer` | virtualized `role="log"`, follow and pause, search, anchors, ANSI, announce toggle | FlashList version of the same, one coalesced announcement | `parseLogLine`, `searchLines`, `highlightSpans`, `rowWindow` over `anser` 2.3.5 |
| `Timeline` | day headings with ordered lists, attribution, status words, links | FlashList of day headings and event rows | `groupTimeline`, `describeEntry` |
| `createShikiHighlighter` | optional `Highlighter` for `Diff` on shiki 4.5.0 | not offered | none |

Text from outside goes through `neutralize` and `clip` (`viewerText.ts`) in every viewer, and nothing in these packages builds
markup from it (`check:conventions` forbids `dangerouslySetInnerHTML`).

## Diff viewer decision

Candidates for a 5,000 line change (556 changes, 3 lines of context, 5,556 lines of text), each drawn in a fresh Chromium page
from the catalog build ("Bench/Diff candidates" stories, tagged `bench` so the gate skips them), 5 runs, median. Script:
`packages/web/bench/diff-compare.mjs`; raw output in this section.

| | Owned renderer (`Diff` over `diff` 9.0.0) | `@codemirror/merge` 6.12.2 + `@codemirror/view` 6.43.14 | `@pierre/diffs` 1.5.2 |
| --- | --- | --- | --- |
| License | BSD-3-Clause (`diff`), Apache-2.0 (this repo) | MIT | Apache-2.0 |
| Last package change (registry `modified`) | `diff` 2026-04-13 | merge 2026-06-09, view 2026-10-07 | 2026-10-10 |
| Render, first call to two frames after done | 134 ms | 43 ms | 909 ms |
| Page task time (whole load incl. Storybook shell) | 1024 ms | 178 ms | 1289 ms |
| Long tasks over 50 ms during load | 1 (113 ms) | 1 (59 ms) | 2 (849 ms) |
| DOM nodes | 33,573 | 289 (windowed to the viewport) | 63,680 (shadow DOM included) |
| axe-core 4.14 violations that are about the component | none | `aria-input-field-name` (serious): the editor has no name | `color-contrast` (serious, 3,336 nodes in its default themes), `scrollable-region-focusable` (serious) |
| Keyboard hunk navigation | `]` and `[` and two buttons, arrows between lines, one tab stop | `goToNextChunk` exists but nothing binds it; the editor is one tab stop | none found; axe reports a scrollable region that cannot take focus |
| What a screen reader gets for an added or removed line | a row named "Added line 12: text" or "Removed line 12: text" (2,783 such names in the 5,000 line page) | `insertion` and `deletion` elements for the lines in the viewport only (4 in view); the rest is not in the tree | one `code` blob of line numbers, no word for added or removed (0) |
| Token theming | Rice `syntax-*` roles through StyleX, same contrast gate as the rest | any CSS, hand written | shiki themes or CSS variables theme, not the Rice tokens |
| Bundle, minified and gzip | `diff` 14.0 kB / 5.1 kB, plus the owned renderer; shiki (optional) 355.6 kB / 71.6 kB with one grammar | 264.1 kB / 84.5 kB | 10.7 MB / 1.85 MB in 320 chunks (every grammar and theme) |
| Read-only mode | by construction | `EditorState.readOnly` and `editable: false` | by construction |
| Per hunk controls slot | `renderHunkControls` | accept and reject merge controls only | annotation framework, header slots |

In Node over the same change: `diff` creates the patch text in 49 ms and parses it in 0.7 ms; `parse-diff` 0.12.0 (MIT, 3.1 kB /
1.5 kB) parses it in 1.6 ms. shiki 4.5.0 with its JavaScript regex engine tokenizes the 5,000 new lines in 158 ms after a 4 ms load.

Decision: the owned renderer over `diff` 9.0.0. Reasons, in order of weight:

1. It is the only candidate whose screen reader output tells an added line from a removed one in words for the whole change, and
   whose rows are named, navigable by keyboard by hunk, and free of axe findings.
2. It follows the Rice tokens, so contrast, forced colors and the three themes hold without a second theme system.
3. It is small: `diff` is 5.1 kB gzipped. `parse-diff` is smaller and slightly slower to parse, but it cannot compare two texts, and
   the issue needs both input forms.

Rejected: `@codemirror/merge` is the fastest and smallest to draw and its viewport windowing is excellent, but it is an editor: the
accessible tree has no name for the field, only the visible lines exist for assistive technology, find in page cannot see the
rest, hunk keys are not bound, and a per hunk slot does not exist. It stays the right base for a future editable diff (Edit's
inspector), which is another ticket. `@pierre/diffs` fails the screen reader and contrast criteria in its default state and
ships every grammar (1.85 MB gzipped); it also tokenizes with shiki, which this design can use on its own. Monaco is not
evaluated further, as the ticket says.

Cost of the choice, stated: 33.5 thousand DOM nodes for 5,000 lines. The browser skips layout and paint of hunks below the fold
(`content-visibility: auto`, 556 hunk groups, the e2e spec reads the computed style), find in page and the accessibility tree
still see everything, and rendering is bounded by `maxLines` (default 10,000) behind a "Show more" button. A diff of hundreds of
thousands of lines would need a windowed variant; none of the families' views is that large.

Highlighting: `Diff` takes `language` and `highlight`. `createShikiHighlighter()` loads shiki on first use (optional peer
dependency, pinned 4.5.0), runs the JavaScript regex engine (no WebAssembly) and maps each token's TextMate scope to one of five
kinds (`keyword`, `string`, `number`, `name`, `comment`) that take the new `syntax-*` token roles, so highlighted code keeps the
contrast gate. Shiki's own colors are not used. The five roles were added to the token source for this ticket
(now `packages/tokens/design/tokens/theme/*.tokens.json`, pairs in `design/contrast.json`) with 20 contrast pairs over the sunk surface and the three diff tints, in all six
combinations; forced colors maps them to `CanvasText` and `GrayText`.

`createShikiHighlighter({ tokenizeTimeLimit: 5000 })` configures a millisecond budget, defaulting to 5000 and bounded to
0.001 through 30000. Tokenization errors, incomplete tokens or an exhausted whole-call budget leave the original source
plain. Inputs over 2000000 characters (including line separators) also stay plain. This fallback uses React text rendering,
not HTML; source markup stays escaped. The existing Diff input and display bounds still apply.

## Diff

`Diff` takes `patch` or `before` and `after`, `label`, `mode` (`unified` or `split`), `language`, `highlight`, `anchor`, `onAnchor`,
`renderHunkControls`, `maxLineChars` (2,000), `maxLines` (10,000), `headingLevel` and `labels`. An invalid patch or input over
the bound is a `role="alert"` with the stable code (`invalid-patch`, `input-too-large`); a change with no differences says "No
changes".

- A grid for assistive technology: every line is a row whose name is "Added line 12: text", "Removed line 12: text" or "Unchanged
  line 12: text", so the meaning is never only a color, a `+` glyph or a tint. A truncated line adds "N more characters not shown"
  to its name. Each hunk is a named row group ("Change 3 of 12: @@ -40,3 +42,3 @@") with a heading that carries its counts.
- Keyboard: one tab stop; ArrowUp and ArrowDown, PageUp, PageDown, Home and End move between lines and change headings, `]` and `[`
  between changes (the toolbar has Previous change and Next change), Enter selects the row's anchor. Pointer: a click on a line
  number selects it.
- Anchors: `diff-f<file>-R<line>` (new side) and `diff-f<file>-L<line>` (old side); `parseAnchor` reads them back. The selected
  anchor is marked `aria-current="location"` and scrolled to when it changes.
- The slot: `renderHunkControls({ file, hunk })` renders in each hunk header, so Edit's freeze or discard and Catalog's approve
  are the product's own buttons. Applying a hunk never lives here.
- Native: the same model as one unified list; no split layout and no syntax coloring on a phone.

## LogViewer

Measured in Chromium (`packages/web/bench/log-memory.mjs`, story "Bench/Log lines", 3 runs, median, after a forced garbage
collection):

| Lines | JS heap | DOM nodes | Rows in the DOM | Worst frame while scrolling top to bottom in 300 steps | Search to first match |
| --- | --- | --- | --- | --- | --- |
| 0 | 9.4 MB | 254 | 0 | 18 ms | n/a |
| 10,000 | 11.5 MB | 381 | 31 | 19 ms | 18 ms |
| 100,000 | 24.0 MB (18.2 MB after scrolling and a search) | 381 | 31 | 19 ms | 46 ms |

100,000 lines cost about 15 MB of heap (the strings themselves: the 100,000 line array measured 15.5 MB in Node) and no
additional DOM. In Node, `searchLines` over 100,000 lines takes 10 ms and parsing one window of 40 colored lines 0.08 ms.

- Virtualized with fixed rows: only the rows in view plus an overscan are in the DOM; the row height is measured from a probe row
  with the real font, so zoom and font settings are honored. A browser caps a scroll height near 33 million pixels, which is
  about 1.6 million rows at 20 px; beyond that a product pages the log.
- `role="log"`, one tab stop, named by `label`. `aria-live` is `off` until "Announce new lines" is on, and then it is `polite`
  only while following, so scrolling back through history is never announced as news. (The implicit live value of `role="log"` is
  polite, so the explicit `off` matters.)
- Follow and pause: new lines keep the end in view while following; scrolling up pauses, scrolling to the end, End or the Follow
  button resumes. The toolbar says "Following the end of the log" or "Paused" in words.
- Search over the text without sequences (not case sensitive), a count ("3 of 12"), Enter and Shift+Enter or the buttons to step;
  matches are highlighted by `highlightSpans`.
- Line anchors `L120` and ranges `L5-L9`; numbers are links with a `#L120` href and report through `onAnchor`; the "Link to this
  line" button makes an anchor for the current match or the first line in view, for people who cannot click a number.
- ANSI: only SGR (colors and styles) is interpreted, by `anser` 2.3.5 (MIT). Everything else is removed before anser sees the line:
  cursor movement, erase, title and hyperlink OSC, device queries, charset switches, DCS and the other string sequences, unterminated
  floods (linear time, tested at 50,000 sequences). A carriage return rewinds the line, a backspace erases, a bell is silent.
  Only the 16 named colors survive (256 and true colors, and every background color, are dropped with the text kept), reverse
  video becomes a flag drawn with the theme's own foreground and surface, and the colors map to the theme's status roles, so the
  contrast gate covers log text. `isError` marks stderr lines: the error role, and an "error:" prefix for a screen reader.
- Native: the same model over FlashList with a search field, Next and Previous, a Pause and Follow button, the Announce switch,
  line numbers as links and the same words; announcements are one coalesced `announceForAccessibility("N new lines")` per two
  seconds, because neither platform has a live region that suits an appended list row.

## Timeline

Pass `at` as a Date, epoch milliseconds or an ISO 8601 timestamp with `Z` or a numeric offset. A string without a zone
now goes to the unknown group. The display zone controls day boundaries only.

Events have `id`, `at`, `title`, optional `detail`, `actor`, `source`, `status` with a
`tone`, and `links` (`href` or an opaque `target`). `groupTimeline` sorts by time (newest first or oldest first, equal times keep
their input order), groups by calendar day in UTC or a given IANA zone (an unknown zone falls back to UTC), and puts events with
no usable time in a last group "Time not recorded"; an event is never given a time it does not have. Web: a region, one heading and
one ordered list per day, `<time datetime>`, attribution as text ("by agent-7 (agent) from claims log"), a status word with a
glyph, links as anchors or buttons, and a bounded list (`limit`, then "Show N more"). Native: day headings and event rows over
FlashList; an event is one element read as "10:05:09, Claimed, by agent-7 (agent), from claims log, active"; its links are
separate buttons.

## Adversarial content

Per viewer there is a story (web) and a catalog case (native) with HTML, script text, bidirectional controls (U+202A to U+202E,
U+2066 to U+2069, U+200E, U+200F, U+061C), zero width characters, NUL and other control characters, a lone surrogate, malformed
UTF-8 decoded with `decodeUtf8` (each bad sequence becomes U+FFFD), terminal sequences and a line of 50,000 characters:

- Escaping: markup stays text. Playwright asserts there is no `img` or `script` element, that no dialog opened, and that the text
  shows `<script>` literally; the unit tests assert the same in jsdom and in React Native Testing Library.
- Visible markers: every character that could reorder or hide text becomes `<U+202E>` and so on, so the difference between two
  lines is never hidden. Tabs and ordinary Unicode (Arabic, emoji pairs) are untouched.
- Bounded rendering: a line shows at most `maxLineChars` characters and says "N more characters not shown" (also in its accessible
  name); a log scan of one line is bounded to eight times that; `maxLines` bounds a diff; `limit` bounds a timeline.

## Gate

- Core: `diff.test.ts`, `logs.test.ts`, `timeline.test.ts`, `viewerText.test.ts` (35 tests including a 5,000 line change built in
  well under two seconds, a 5,000,000 character line, and a 50,000 sequence flood).
- Web unit and axe (jsdom): `packages/web/src/viewers/*.test.ts(x)`, 34 tests.
- Web real browser: `packages/web/e2e/viewers.spec.ts` (8 specs) and the all-stories specs with `STORY_FILTER='^viewers-'`
  (axe in 3 themes x 2 modes at 320, 768 and 1280 px, reflow, target size, forced colors, reduced motion, hover contrast,
  keyboard): 107 passed, the only failure being the catalog size assertion that a filtered list cannot meet.
- Native unit (RNTL): `packages/native/src/viewers/viewers.test.tsx`, 16 tests; the catalog test renders every new case in 3
  themes x 2 modes.
- Manifest: 7 new rows with licenses (`diff` BSD-3-Clause, `anser` MIT, shiki MIT), `check:manifest` and `check:conventions`.
- Maestro flow `apps/native-playground/.maestro/viewers.yaml` on both devices (below).

## Reproduce

```sh
npm run build-storybook -w @moabualruz/rice-ui-web
node packages/web/bench/diff-compare.mjs 5      # the comparison table
node --expose-gc packages/web/bench/log-memory.mjs 3
CATALOG_PORT=6021 STORY_FILTER='^viewers-' npx playwright test --workers=3   # from packages/web
```

## Native device evidence

Release builds of the playground with `EXPO_PUBLIC_RICE_SCREEN=viewers` (new in this ticket: the owned catalog over Diff,
LogViewer and Timeline, `catalog/screens.json`; the viewers are taller than the first screen under the 44 catalog pickers, so
they have a screen and a flow of their own). `apps/native-playground/.maestro/viewers.yaml` (40 steps: the diff read in
words, the hostile diff, the log searched with one match, followed and paused, the hostile log, the timeline in order with an
unrecorded time), screenshots and run logs in `docs/prototype-evidence/viewers/`:

- iPhone 17 simulator (iOS 27.0): exit 0, 40 steps, 49 s.
- Pixel 7 emulator rice-ui-p05 (emulator-5558, API 36): exit 0, 40 steps, 38 s. Two earlier attempts of the same flow ended at
  launch and during a text input with `device offline` and `Device server died` (the emulator dropped its adb connection under
  host load); the flow was rerun unchanged and passed. Those are not product results.

Catalog flow, stated as found: the generated full catalog flow (`.maestro/catalog.yaml`, 66 cases of the 44 older components,
unchanged by this ticket) fails at its first header assertion on both devices ("Component: ActionMenu" is not visible: the
pickers of the 44 components fill the first screen; `catalog-run.log` files in the evidence folder). It was last run when the
catalog had a dozen components (ticket 11) and has not been fixed here; the component specific flows (overlays, list, charts and
now viewers) scroll to what they read.

Native log line names include the line number and escaped plain text. Products can localize this
context through `LogViewer`'s `labels.line(number, text)` without changing visible bytes or ANSI
neutralization. Read-only Timeline entries expose the native text accessibility trait; their links
remain separate actions. The native catalog lets the LogViewer controls and range footer determine
outer height while retaining the explicit inner list viewport. Scoped audit evidence and preserved
failures are in [accessibility qualification](accessibility-qualification.md).
