# Graph view, explain tree and impact preview

Ticket rice-ui-v1/22, 2026-10-13, this MacBook (Chromium 156, iPhone 17 simulator iOS 27.0, Pixel 7 AVD API 36 `google_apis`
arm64, Maestro 2.11.0). Local evidence unless a line says hosted CI. These are viewers: they show a graph, a cause chain and an
impact; they never perform a change.

## What exists

| Component | Web (`@moabualruz/rice-ui-web`) | Native (`@moabualruz/rice-ui-native`) | Headless model (`@moabualruz/rice-ui-core/graph`) |
| --- | --- | --- | --- |
| `GraphCanvas` | `@xyflow/react` 12.12.0 (MIT) wrapper, one tab stop, arrow keys walk node, connection, node | `unavailable`: React Flow has no React Native build; `GraphOutline` is named as its fallback in the manifest | `buildGraph`, `layeredLayout`, `neighbor`, `describeGraphNode` |
| `GraphOutline` | nested lists, required text form beside the canvas | the only form on native, over FlashList | `outline` |
| `ExplainTree` | React Aria `Tree` | owned tree list over FlashList (`role="treeitem"`) | `explainFacts`, `describeExplainNode`, `flattenExplain` |
| `ImpactPreview` | counts, blockers, advice, confirm gate | the same on a scroll view | `summarizeImpact`, `adviceText`, `canConfirmImpact` |

Text from outside goes through `neutralize` in every component (bidirectional, zero width and control characters become visible
`<U+XXXX>` markers); nothing here builds markup from it.

## GraphCanvas

`GraphCanvas` takes `nodes`, `edges`, an optional `layout(model) => positions` (without one the layered layout of core is used: longest
path layers, cycle safe, deterministic), `selectedId`, `onSelect`, `height`, `maxNodes` (5,000; the rest is counted in a note) and
`labels`. No layout engine is bundled: a product with `elkjs` (EPL-2.0, excluded by the ticket) or `dagre` (MIT) passes its own
positions. An edge that names a node the graph does not have is kept out of the drawing and counted in a note, never dropped silently.
React Flow's base stylesheet is injected once as text (`?inline`), so a consumer imports no extra CSS. Nodes are not draggable and
cannot be connected: this is a viewer.

- Reading: a node is a named group, "Build the packages, task, blocked. 1 outgoing, 1 incoming."; a connection is "Plan the release blocks
  Build the packages"; the node box shows the label, the kind and the status as a word with its glyph (never color alone).
- Keyboard: the canvas is one tab stop (the active node or connection). From a node, ArrowRight goes to its first outgoing connection and
  ArrowLeft to its first incoming one; from a connection, ArrowRight goes to the node it points at and ArrowLeft to the node it comes
  from; ArrowUp and ArrowDown move among siblings (nodes that share a parent, connections out of one node); Home and End jump to the
  first and last node; Enter or Space selects a node. Every move is said in a status line and the view follows the focus. Reset view,
  Zoom in and Zoom out are buttons, so pan and zoom are reachable without a pointer.
- Focus: React Flow re-renders while the view moves, which can drop the focus; the focus is asked for again over the next frames until
  it holds, and is left alone once the person has tabbed away.

Measured in Chromium (`packages/web/bench/graph-render.mjs`, story "Bench/Graph nodes", 3 runs, median; the numbers are this host's):

| Nodes | First node drawn | Node count stable | JS heap | DOM nodes | Drawn nodes and connections | Worst frame while panning 120 steps |
| --- | --- | --- | --- | --- | --- | --- |
| 200 | 115 ms | 115 ms | 20.4 MB | 3,630 | 200 and 226 | 18 ms |
| 2,000 | 177 ms | 343 ms | 44.1 MB | 11,749 | 539 and 950 (the nodes in view) | 45 ms (median 16.6 ms, no long task) |

Above 300 nodes the canvas draws only the elements in view (`onlyRenderVisibleElements`), so a 2,000 node graph costs about as
much as a screenful; the viewport follows the keyboard walk, so a node reached by key is drawn before it takes focus.

## GraphOutline

The text form of the same graph (`outline` in core): roots are the nodes nothing points at (in a graph that is all cycle, the first
node), each node lists what it connects to, nested; a node reached a second time is listed again, marked "already listed above" and
not expanded, so the outline is finite for any graph and hides no connection; nodes unreachable from the chosen roots (a cycle beside
a tree) still appear. Rows carry how they are reached ("blocks"), the kind and the status as a word and a glyph. With `onSelect` the
labels are buttons. On native each row is one element read as "blocks, Build the packages, task, blocked, level 2".

## ExplainTree

`ExplainNode` = id, label, status tone and word, `source`, `revision`, `permissionEpoch`, optional detail and children. Every node
shows the same four facts in the same order, and a fact nobody could name reads "Source: unknown", "Revision: unknown" or "Permission
epoch: unknown": an unknown source is explicit, never blank. Used for "which layer won" (CB-03), invalidation (HYP-1) and downgrade
explanations (CB-23). Web: React Aria `Tree` (treegrid semantics, Right and Left expand and collapse, Home and End, typeahead);
`defaultExpanded` is `all` or `roots`. Native: an owned list of `treeitem` rows with a chevron button named "Expand label" or
"Collapse label" and `accessibilityState.expanded`.

## ImpactPreview

Counts per category (an uncounted category reads "Unknown", never zero; an observed zero is 0), a summary that says how many categories
were not counted, a "Blocked by" list, relevance advice whose denominator may be unknown ("12 of 128 (9%)", "4 relevant, total unknown",
"Relevance unknown": no percent is made up), and the confirm gate: nothing blocks, the acknowledgement is on and, when the product asks,
a phrase is typed exactly. Both belong to the impact on the screen: another title, count, phrase or confirm word empties them. The
button stays on the screen, disabled, with the reason beside it (`aria-describedby` on the web) while a
blocker exists; a blocker also disables the acknowledgement and the phrase field. Confirming only calls `onConfirm`. Used for source
deletion propagation (HYP-2), a binding migration (CB-03), retiring generations (CB-05) and, for the advice list, HYP-3.

## Adversarial content

Per component there is a story (web) and, on native, a catalog case with HTML, script text, bidirectional controls, zero width and
NUL characters in labels, kinds, status words, sources and edge labels. Playwright asserts there is no `img` or `script` element, that
no dialog opened and that the accessible names show the `<U+202E>` markers; the unit tests assert the same in jsdom and in React Native
Testing Library.

## Gate

- Core: `graph.test.ts` and `explain.test.ts` (12 tests: dangling edges and duplicate ids, deterministic layering, cycles, the keyboard
  neighborhood, a finite outline for a cycle, the four facts with unknown said as unknown, unknown never zero, advice without a percent,
  the confirm gate).
- Web unit and axe (jsdom): `packages/web/src/graph/graph.test.tsx`, 18 tests. jsdom has no layout, so React Flow draws no connections
  there; walking through connections is in the real browser spec.
- Web real browser: `packages/web/e2e/graph.spec.ts` (7 specs: the walk node, connection, node and siblings with Home and End, the view
  following the focus, hostile labels, the outline, the tree keys, the closed and open confirm gate) and the all-stories specs with
  `STORY_FILTER='^graph-'` (axe in 3 themes x 2 modes at 320, 768 and 1280 px, reflow, target size, forced colors, reduced motion,
  hover contrast, keyboard). The gate found, and the commit fixes: filled buttons in the outline without a color of their own (contrast),
  a double tint under the blocker badge (contrast in light themes), and long unbroken sources and labels that scrolled the page at
  320 px.
- Native unit (RNTL): `packages/native/src/graph/graph.test.tsx`, 10 tests; the catalog test renders every new case in 3 themes x 2 modes.
- Manifest: 7 new rows with licenses (`@xyflow/react` MIT), `GraphCanvas` marked `unavailable` on native with `GraphOutline` named.
- Maestro `apps/native-playground/.maestro/graph.yaml` on both devices (below).

## Native device evidence

Release builds of the playground with `EXPO_PUBLIC_RICE_SCREEN=graph` (new in this ticket: the owned catalog over ExplainTree, GraphOutline
and ImpactPreview, `catalog/screens.json`, like the viewers screen of ticket 21). `apps/native-playground/.maestro/graph.yaml` (34 steps: the
cause chain with its unknown facts, collapse and expand of a node, the outline with a repeated node and the hostile outline, the impact
with an unknown count, advice with an unknown denominator and the blocked gate), screenshots and run logs in
`docs/prototype-evidence/graph/`:

- iPhone 17 simulator (iOS 27.0): exit 0, 34 steps, 34 s.
- Pixel 7 emulator rice-ui-p05 (emulator-5558, API 36): exit 0, 34 steps, 31 s. The first attempt ended at launch with `device offline`
  (the emulator dropped its adb connection); the flow was rerun unchanged and passed. That is not a product result.

## Reproduce

```sh
npm run build-storybook -w @moabualruz/rice-ui-web
node --expose-gc packages/web/bench/graph-render.mjs 3
CATALOG_PORT=6025 STORY_FILTER='^graph-' npx playwright test --workers=3   # from packages/web
```
