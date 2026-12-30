# @moabualruz/rice-ui-editors

Authoring editors for the rice-flow canonical workflow and decision model. The headless root holds one document owner per
model kind that every renderer and host gesture drives through the same validated transactions; it has no React, DOM
or React Native import, so it runs in a web page, a Tauri webview, React Native and Node. The renderers sit beside it:

- `@moabualruz/rice-ui-editors/web`: `WorkflowAuthoring` on React Aria Components, StyleX and `@xyflow/react`, and
  `DecisionAuthoring` with its rules in the kit `DataTable`. Import `@moabualruz/rice-ui-editors/web/stylex.css` once (and
  `@moabualruz/rice-ui-web/stylex.css` for the kit components). At phone width (767 px and below) both show a section
  list that moves focus to a section without changing selection or the draft. The bundle imports the headless helpers
  from the package root instead of carrying its own copy. Each workflow diagnostic button takes its accessible
  name from the visible code and message. Its description explains how to reveal the affected element.
- `@moabualruz/rice-ui-editors/native`: `WorkflowAuthoring` on React Native and `react-native-svg`. On a phone one pane
  shows at a time (canvas, outline, inspector, draft and import, results); on a tablet at an ordinary text size the
  canvas, outline and inspector show together. Android Back closes a gesture, then returns to the outline.
- `@moabualruz/rice-ui-editors/contracts`: `WorkflowAuthoringProps`, the one props type of both renderers
  (`editor`, `tools`, `onExport`, `density` comfortable or compact, `labels`, `fieldNames`, `choiceNames`,
  `constructNames`, `onGestureOwnership`). Words are `workflowAuthoring.*` keys of the kit catalog (docs/i18n.md);
  field, choice and construct names are English maps a product replaces for another language.

The renderer packages and libraries are optional peers: a web product installs `@moabualruz/rice-ui-web`,
`react-aria-components`, `@stylexjs/stylex` and `@xyflow/react`; a native product `@moabualruz/rice-ui-native`,
`react-native` and `react-native-svg`.

The model, its validators and the authoring artifact come from `@moabualruz/rice-flow-model` (exact peer dependency,
0.2.0). Install it from the private npm registry or from the verified tarball under `vendor/rice-flow/` of this
repository.

## Entry point

- `WorkflowEditor(context, newId, ports?, options?)`: semantic edits as intents (`node.insert`, `node.properties`,
  `node.replace`, `node.delete`, `edge.connect`, `edge.reconnect`, `edge.disconnect`, `order`, `bindings`, `inputs`,
  `dependencies`), separate semantic and layout undo, selection, presentation and source mappings, import and export
  (`options.packageFormat` names the exported package format, default `rice-ui.workflow-authoring/1`), structural
  diff, private draft recovery, save with lookup of an unknown outcome, simulation and runtime inspection.
  Semantic undo and redo preserve later layout edits, including saved changes. They reverse a move made by
  the operation itself if the node still has that position. A returning node regains its previous layout.
  In the web inspector, semantic undo and redo reload the selected node. Layout changes preserve unfinished property edits.
  On both platforms, replacing or clearing the import text clears its preview. Restoring different text on native does the same.
  Moving a node by coordinates requires both values. Zero is valid.
  Use `undoLayout()` and `redoLayout()` for separate layout edits.
  `snapshot()` and `subscribe()` fit `useSyncExternalStore`.
- `DecisionEditor(context, newId, ports?)` (also under the `decision` namespace): table, rule, input and output edits,
  proposals, presentation (labels, hidden columns, display sort), source mappings, validation receipts, simulation and
  governance actions (`request-review`, `review`, `publish`, `activate`, `rollback`) as host ports. The editor never
  grants release or activation authority itself.
- Value helpers of the property forms: `workflowChoices`, `workflowDiscriminator`, `workflowArrayEntry`,
  `workflowScalar`, `workflowNumeric`, `constructKinds`, `constructForm`, `routesFor`, and the decision equivalents.
- `nativeDeviceClass({ width, height })`: phone or tablet by the shortest window side (600).

## Ports

Hosts own transport, storage and authority. A port is an async function that takes an `AbortSignal`:
`storage` (`PrivateDraftStorage`: protected draft rows), `current`, `save`, `lookupSave`, `releasePrepared`,
`closeSave`, `simulate`, `inspect`, and for decisions `lookup`, `restoreOperation`, `validate`, `prepareGovernance`
and `commitGovernance`. The context names the actions a host allows; `editor.allowed(action)` answers for the
current state.

## Origin

Copied from AirFVR `packages/editor` (workflow-model, decision-model, shared device class) and the value helpers of
`packages/ui` workflow and decision authoring, then decoupled: no AirFVR contracts, no Effect (the artifact check is
`validateAuthoringArtifact` of the model package), and the export format is an option.
