# @moabualruz/rice-ui-editors

Authoring editors for the rice-flow canonical workflow and decision model. This release holds the headless core: one
document owner per model kind that every renderer and host gesture drives through the same validated transactions.
No React, DOM or React Native import, so it runs in a web page, a Tauri webview, React Native and Node.

The model, its validators and the authoring artifact come from `@moabualruz/rice-flow-model` (exact peer dependency,
0.2.0). Install it from the private npm registry or from the verified tarball under `vendor/rice-flow/` of this
repository.

## Entry point

- `WorkflowEditor(context, newId, ports?, options?)`: semantic edits as intents (`node.insert`, `node.properties`,
  `node.replace`, `node.delete`, `edge.connect`, `edge.reconnect`, `edge.disconnect`, `order`, `bindings`, `inputs`,
  `dependencies`), separate semantic and layout undo, selection, presentation and source mappings, import and export
  (`options.packageFormat` names the exported package format, default `rice-ui.workflow-authoring/1`), structural
  diff, private draft recovery, save with lookup of an unknown outcome, simulation and runtime inspection.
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
