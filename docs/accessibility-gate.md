# Web catalog and the accessibility gate

Ticket rice-ui-v1/10. This is the recipe a product copies to get the same catalog gate, plus the Biome rule list and the
WCAG 2.2 AA manual checklist. [Current qualification scope](accessibility-qualification.md) distinguishes
manifest coverage, recorded runtime subsets and remaining manual/native checks. The generated
[component/platform matrix](accessibility-matrix.json) is a provenance inventory, not a conformance certificate.

## What runs and where

The Storybook 10 catalog (`packages/web`, `npm run build-storybook -w @moabualruz/rice-ui-web`) is the unit under test. The
Playwright specs in `packages/web/e2e/` open the built catalog in Chromium and read `storybook-static/index.json` for the story
list, so a new story is covered with no spec edit.

| Spec | What it proves | Stories |
| --- | --- | --- |
| `catalog-a11y.spec.ts` | axe-core 4.14.0 through `@axe-core/playwright` 4.13.0 (color contrast on) finds nothing in 3 themes x 2 modes at 320, 768 and 1280 px; the catalog index is enumerated; the negative control is reported | all |
| `negative-control.spec.ts` | the unnamed control FAILS under `AXE_NEGATIVE=1` (run in `catalog` shard 1) | the `negative` story |
| `keyboard.spec.ts` | Button, Dialog and DataTable keyboard behavior at 1280 px and at 640 px with a device scale factor of 2 (200 percent zoom) | Sequence, Closed, Confirm, Default (DataTable) |
| `reflow.spec.ts` | no horizontal page scroll at 320 px and at 200 percent zoom; any scroll region is named and keyboard reachable | all |
| `target-size.spec.ts` | every focus stop is at least 24 by 24 CSS px (WCAG 2.5.8) at 360 px, in the comfortable and the compact density, and the density token `--target-min` resolves (44 comfortable, 24 compact) | all |
| `forced-colors.spec.ts` | focus ring, border and token mapping under `forced-colors: active`, Button, Dialog, DataTable | three components |
| `modes-all-stories.spec.ts` | reduced motion: no transition, animation or running animation in any story; forced colors: every focus stop has a solid outline of at least 2 px in `Highlight` | all |

Run locally: `npm run build-storybook -w @moabualruz/rice-ui-web && cd packages/web && CI=1 npx playwright test`. Set
`CATALOG_PORT` when two runs share a host. `AXE_RETRY_LOG` names the file that counts axe-race retries.

### Axe

The axe spec reduces motion before it measures (no color transition can be mid-flight when contrast is read), loads each story
once per theme and width, and flips the mode by setting `data-mode` on `html`, the same attributes the preview decorator sets from
the Storybook globals. Page level rules that cannot apply to one isolated component are off (`landmark-one-main`,
`page-has-heading-one`, `region`). Every violation fails the test, whatever its impact, which is stricter than the
serious-or-critical bar of the ticket.

The only retry is `withAxeRetry` in `e2e/catalog.ts`: it retries once, and only when axe throws `Axe is already running` (two
analyses overlapping on a loaded host). Each retry is appended to `AXE_RETRY_LOG` and the CI job summary prints the count.
Playwright's own `retries` is 0.

Story navigation requires a successful HTTP response, the exact story's React layout commit in
the requested theme and mode, Storybook's visible main state, and loaded rendered fonts. The
commit marker belongs to the preview decorator, so background addon requests or a missing addon
completion event do not delay a rendered component. Focused regressions withhold the real story
module, font and completion event separately; the HTTP refusal remains a failing setup result.

### Load-tolerant time budgets

Every catalog spec uses the same validated environment budgets, including navigation, React commit and font readiness, theme changes, assertions, browser launch, warm-up and static-server startup. These change only deadlines: HTTP success, exact story/theme/mode marker, loaded fonts and zero axe violations remain required. No general retries are added.

| Environment variable | Default | Bounds |
| --- | --- | --- |
| `RICE_UI_CATALOG_WAIT_MS` | 120000 | 1000 to 600000 |
| `RICE_UI_CATALOG_TEST_TIMEOUT_MS` | 300000 | 1000 to 1800000, at least the wait budget |
| `RICE_UI_CATALOG_GLOBAL_TIMEOUT_MS` | 5400000 | 1000 to 21600000, at least the test budget |
| `RICE_UI_CATALOG_DIAGNOSTIC_TIMEOUT_MS` | 1000 | 100 to 30000 |

Blank or non-finite values use the default; finite overrides are truncated to integer milliseconds and clamped. Diagnostics have a separate short budget so collecting a failed readiness state cannot consume another full wait. CI keeps four balanced Chromium shards, five shards per other engine, two Playwright workers and existing matrix concurrency. Catalog and engine jobs allow 120 minutes for the 90-minute suite budget plus installation/build setup. Overrides beyond that envelope require a matching workflow job allowance; a busy host is not a reason to skip stories or relax an assertion.

### Negative control pattern

`src/docs/NegativeControl.stories.tsx` renders `<button type="button" />` with the tag `negative`. Helpers skip stories with that
tag, so it never breaks the passing run. Two proofs keep the gate honest:

1. inside the passing run, `axe reports the negative control story` asserts that axe reports `button-name` at impact critical;
2. `catalog` shard 1 (`if: matrix.shard == 1`) runs `negative-control.spec.ts` with `AXE_NEGATIVE=1`, which expects zero violations, so it must
   fail. The step passes only when Playwright exits non-zero AND its output names `button-name`.

A product copies the story, the tag filter in `e2e/catalog.ts` and the negative-control step in `catalog` shard 1.

### Recipe for a product

1. Storybook 10 with `@storybook/react-vite`; StyleX has no Storybook plugin, so reuse `@stylexjs/unplugin` in `viteFinal`
   (`packages/web/.storybook/main.ts`). The preview imports the token CSS and sets `data-theme` and `data-mode` from globals.
   `packages/web/.storybook/main.ts` is the recipe: copy it and change only the `stories` glob (it also sets `build.cssCodeSplit: false`,
   which keeps the shared atomic CSS in one stylesheet). `node scripts/check-toolchain.mjs --recipe <product .storybook/main.ts>`
   prints any other difference. Pin the toolchain it was verified with: Storybook 10.6.1, vitest and @vitest/coverage-v8 5.0.3,
   @testing-library/react 16.3.3 (AGENTS.md, "Toolchain pins").
2. Copy `packages/web/e2e/catalog.ts`, the specs above and `playwright.config.ts` (port from `CATALOG_PORT`, `retries: 0`, two
   workers in CI). Do not copy the static server: `rice-ui-serve-static storybook-static PORT` comes with the web package.
3. Copy the `catalog` job (including the `if: matrix.shard == 1` negative-control step, Playwright Chromium cache, per-shard port, and job summary step) from
   `.github/workflows/ci.yml`. A private product changes `runs-on` to its self-hosted labels.
4. Add `storyConventions` to each manifest entry (see below) and run `npm run check:manifest` in CI.

### Story conventions

Every web component manifest entry lists its story files and a `storyConventions` object with seven cases: `default`,
`disabled`, `loading`, `empty`, `error`, `longText`, `dense`. Each case names an exported story of the entry or states `{ "na":
"reason" }`. `node scripts/manifest.mjs check` reads the story files with the TypeScript parser and fails when a named story is
not exported, when `default` is n/a, when the object or the story file is missing, or when an n/a reason is shorter than twelve
characters.

## Catalog job duration

Hosted, self-hosted pool, run 38290792406 (commit f491734, 105 stories in 73 Playwright tests): the `catalog` job is sharded in eight
(`--shard=i/8`, each shard on its own free port). Shard times: 682, 752, 534, 105, 388, 278, 397 and 458 seconds (Playwright test
time 10.0, 9.6, 8.3, 8 s, 2.1, 3.6, 4.6 and 4.7 minutes); the slowest job is 12.5 minutes including install and build, under the 15 minute
budget. The earlier three-shard layout failed on a 20 minute timeout: Playwright deals tests out in order and one shard received only the
two minute axe tests, so the job is sharded finer instead of raising the timeout. Every shard writes its elapsed time and the count of axe race
retries to the job summary (the count was 0 in this run). The former standalone negative-control job `catalog-negative` ran 84 seconds and failed its Playwright
run on `button-name (critical)` as required, then passed; it is now folded into `catalog` shard 1 after Chromium install and runs only the ~5 second spec.

Local, this MacBook, 2 workers, for scale only: the unsharded suite takes about 15 minutes.

## Biome accessibility rules in force

`biome.json` enables the `recommended` preset and, explicitly, `a11y.preset: recommended`. `npx biome rage --linter` (Biome 2.5.15)
lists 37 enabled `a11y` rules:

noAccessKey, noAmbiguousAnchorText, noAriaHiddenOnFocusable, noAriaUnsupportedElements, noAutofocus, noDistractingElements,
noHeaderScope, noInteractiveElementToNoninteractiveRole, noLabelWithoutControl, noNoninteractiveElementToInteractiveRole,
noNoninteractiveTabindex, noPositiveTabindex, noRedundantAlt, noRedundantRoles, noStaticElementInteractions, noSvgWithoutTitle,
useAltText, useAnchorContent, useAriaActivedescendantWithTabindex, useAriaPropsForRole, useAriaPropsSupportedByRole,
useButtonType, useFocusableInteractive, useGenericFontNames, useHeadingContent, useHtmlLang, useIframeTitle,
useKeyWithClickEvents, useKeyWithMouseEvents, useMediaCaption, useSemanticElements, useValidAnchor, useValidAriaProps,
useValidAriaRole, useValidAriaValues, useValidAutocomplete, useValidLang.

Limits: these rules read JSX and HTML, not rendered output, so they cannot see contrast, focus order, names assembled at runtime
or React Native props (`accessibilityLabel`, `accessibilityRole` and the like are not checked by Biome). The rendered checks are
the specs above on web and the screen reader harness (`apps/native-playground/a11y/`) on native. Where a rule must be silenced
the line carries a `biome-ignore` with the reason (for example `noNoninteractiveTabindex` on a scrollable region, whose
focus stop is what makes it keyboard reachable).

## WCAG 2.2 AA manual checklist

Template. Copy the table for a new component, fill each cell with PASS, FAIL, N/A or NOT CHECKED and the evidence, and keep it
next to the component. "Auto" means a spec in this repository measures it on every story; "manual" means a person checked it
and wrote how.

| Criterion | What to check | Method |
| --- | --- | --- |
| 1.4.10 Reflow | at 320 px and 200 percent zoom there is no two-direction scroll; wide content sits in a named scroll region with a keyboard stop | auto: `reflow.spec.ts` |
| 2.5.8 Target size (minimum) | every pointer target is at least 24 by 24 CSS px, in both densities | auto: `target-size.spec.ts` |
| 3.2.6 Consistent help | a help mechanism, if any, is in the same relative place on every page | manual |
| 2.5.7 Dragging movements | every drag has a single-pointer alternative (a press, a menu, a keyboard path) | manual |
| 4.1.3 Status messages | a change the user needs to know about is exposed without moving focus (live region or a state attribute a screen reader announces) | manual, then screen reader run |
| 2.4.11 Focus not obscured (minimum) | the focused element is not hidden by sticky or fixed content | manual: Tab through at 200 percent zoom |
| 2.4.7 and 1.4.11 Focus visible, non-text contrast | a focus indicator of at least 2 px in a color with 3:1 against its surface, and in forced colors | auto: `forced-colors.spec.ts`, `modes-all-stories.spec.ts`, the token contrast gate |
| 1.4.3 Contrast (minimum) | text at 4.5:1 in 3 themes x 2 modes | auto: axe in `catalog-a11y.spec.ts`, token contrast gate |
| 2.1.1 and 2.1.2 Keyboard, no keyboard trap | everything works from the keyboard and focus can leave | auto: `keyboard.spec.ts` |
| 4.1.2 Name, role, value | every control has a role, a name and its state | auto: axe, Testing Library role queries |
| 3.3.7 and 3.3.8 Redundant entry, accessible authentication | no repeated entry, no cognitive test | manual |
| 1.4.12 Text spacing | content survives the line, paragraph, letter and word spacing overrides | manual |

### Filled in: ActionButton, Dialog, DataTable

Checked 2026-10-12 by the implementer against the built catalog at the commit named in the ticket evidence. "Auto" results
are the green specs of that commit.

| Criterion | ActionButton | Dialog | DataTable |
| --- | --- | --- | --- |
| 1.4.10 Reflow | PASS (auto). A long label wraps instead of growing the page (`LongLabel` story at 320 px and 200 percent zoom) | PASS (auto). The modal scrolls inside the viewport; `LongText` and `Dense` stories | PASS at 320 px with four columns (auto). The component does not yet provide a named scroll region for a table wider than the viewport; ticket 18 owns that |
| 2.5.8 Target size | PASS (auto). 34 px high, 28 px for `small` | PASS (auto). Its buttons are ActionButton | PASS (auto). Rows and header cells are focus stops of at least 24 px |
| 3.2.6 Consistent help | N/A. The component offers no help | N/A. No help is offered | N/A. No help is offered |
| 2.5.7 Dragging | N/A. No drag | N/A. No drag | N/A today. Column resize and reorder arrive in ticket 18 and must ship a press or keyboard alternative |
| 4.1.3 Status messages | PARTIAL. A pending button is `aria-disabled` and keeps focus; the completion message is the product's to announce | N/A. Opening moves focus into the dialog, which a screen reader announces by role and name | PARTIAL. The sorted column exposes `aria-sort`; a changed row order is not announced through a live region. To be decided in ticket 18 with the screen reader harness |
| 2.4.11 Focus not obscured | PASS (manual). No fixed or sticky content in the component | PASS (manual). The dialog is the only layer; focus stays inside it | PASS (manual). No sticky header yet; ticket 18 adds one and must repeat this check |
| 2.4.7 and 1.4.11 Focus | PASS (auto). 2 px outline in the focus token; `Highlight` in forced colors | PASS (auto) | PASS (auto) on header cells and body cells |
| 1.4.3 Contrast | PASS (auto), 18 theme, mode and width runs | PASS (auto) | PASS (auto) |
| 2.1.1 and 2.1.2 Keyboard | PASS (auto). Tab order skips the disabled button, Enter and Space activate, Tab leaves | PASS (auto). Enter opens, Tab cycles inside, Escape closes and returns focus to the trigger | PASS (auto). Arrow keys move between rows and cells, Enter and Space sort, Tab leaves |
| 4.1.2 Name, role, value | PASS (auto). `button`, name from text, `aria-disabled` while pending | PASS (auto). `dialog` or `alertdialog` named by its heading | PASS (auto). `grid` named by `aria-label`, `columnheader`, `rowheader`, `aria-sort` |
| 3.3.7 and 3.3.8 | N/A | N/A | N/A |
| 1.4.12 Text spacing | NOT CHECKED | NOT CHECKED | NOT CHECKED |

No screen reader run is claimed for any web component here; the manifest says `screenReader: none` for them. The native
screen reader evidence is in ticket 01.

## CI load policy (2026-10-12)

The pool host is shared with protected services and was saturated, so the CI workflows are load-bounded: every workflow declares
`concurrency: { group: ${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: true }`; the `catalog` job runs in up to 12 shards on pull requests (keeping peak PR concurrency at 20 hosted slots; previously 16)
(job timeout 45 minutes, native `--test-list` selection generated by `scripts/catalog-shards.mjs`). The planner enumerates the actual
Chromium tests and deals each spec round-robin, sharing every costly story-scan suite across all shards. Contiguous `--shard=i/3`
put all 54 full-catalog axe tests in the first job and approached the timeout. Each summary records its per-file counts and native duration;
next-run hosted timings, not the planner's test counts, establish the runtime improvement. The older eight-shard timings remain history; and the heavy jobs run only when their paths changed, decided by the `changes` job
from `git diff --name-only <before> <sha>` (a new ref or an unreachable base runs everything): `catalog` (with the negative control in shard 1) for
`packages/web`, `packages/tokens`, `packages/core`, `packages/editors` and the lockfiles; `desktop-linux-launch` (which builds and launches the shell with probe pages; no separate probe-free build job remains) for `apps/desktop`,
`packages/web`, `packages/tokens`, the desktop and virtual display scripts; `pack` for `packages`, `fixtures` and `scripts`. The fast `ci`
job (lint, types, unit tests, manifest and pin checks) runs on every push. A change to `ci.yml` runs the pack job only; a heavy job is exercised when its own paths change.

Update 2026-11-29 (one self-hosted runner, runs queued for hours): the concurrency group is per pull request, and
`cancel-in-progress` applies to pull request runs only; a main push has a group unique per run, so it is never cancelled,
in progress or pending. The `catalog-build` job builds the Storybook catalog once per run and uploads it as the
`storybook-static` artifact (seven day retention, longer than the runner queue); `catalog`, `engines-smoke`, `engines` and
`desktop-linux-launch` download it instead of rebuilding it, and keep their own `npm ci`. The Firefox and WebKit `engines`
shards run on pushes to main only; a pull request runs the Chromium catalog shards (shard 1 includes the negative control) and `engines-smoke`.

## Narrowing a local run

Set `STORY_FILTER` (a regular expression on the story id) to run the all-stories specs over the stories being worked on, for example `STORY_FILTER='^overlays-' CATALOG_PORT=6107 npx playwright test e2e`. CI never sets it. On a pull request CI sets `CATALOG_STORIES` instead: the stories the change reaches, which `scripts/changed-stories.mjs` reads from the module graph of the catalog build. A change it cannot place there, or one to a style sheet or the preview, selects every story, and main checks every story after each merge.
