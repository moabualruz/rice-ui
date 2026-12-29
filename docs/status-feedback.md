# Status and feedback

Moved from AirFVR's kit (status, task, device feedback and edit history) on 2026-11-28 and contract-converted from day
one (`docs/STANDARD.md`): one props type per component in `packages/core/src/contracts/`, a web renderer (React Aria
Components and StyleX) and a native renderer (React Native), words through the i18n contract (`docs/i18n.md`).

| Component | What it is | Words (message scope) |
| --- | --- | --- |
| `ProgressIndicator` | Truthful task progress: the known completed fraction, or indeterminate (busy, no invented fraction) for work of unknown length. Not `Meter`, which is a level against thresholds. | none: `label` is the product's |
| `InlineStatus` | The outcome of the last command of a control or form (saving, pending, conflict, denied, offline, stale) as words and a tone glyph, announced by severity. | `controlStatus` |
| `Banner` | A structured recovery message drawn through `Notice`: a form error summary (`kind: 'errors'`), a revision conflict resolved field by field (`'conflict'`), or unsent changes kept on this device (`'recovery'`). | `banner` |
| `TaskCard` | A unit of work: reference, title, status, owner, due date and actions; a blocked action is disabled with its reason in words. | `taskCard`, `controlStatus` |
| `EditHistoryControls` | Undo and Redo buttons over `useEditHistory`, each named by the step it reverts or reapplies. | `editHistory` |
| `DeviceFeedback` | Why a device capability (camera, microphone, location) did not deliver, with try again, open settings and enter manually. | `deviceFeedback` |

Headless pieces in `@moabualruz/rice-ui-core`:

- `classifyFreshness` and `describeFreshness` accept an observation as a Date, epoch milliseconds or an ISO 8601
  timestamp with `Z` or an explicit offset such as `+03:00`. A string without a zone, including a calendar date alone,
  now gives `unknown` freshness. `FreshnessBadge` shows no inferred instant. Federation sources with such timestamps
  are unavailable, and panel reads reject unzoned reference and delivery times. Resolve local times in their source
  zone before passing them in. `DateField` still accepts local calendar dates.
- `ControlStatus`, `presentControlStatus` and `defaultControlStatusLabels` (subpath `/status`): the command outcome
  vocabulary. It complements the freshness vocabulary of the same module and uses the same tone names (`info`, `warn`,
  `danger`, `success`, `neutral`, `stale`, `unknown`). It also decides the announcement (`assertive` for errors and
  conflicts, `polite` for progress, none for standing states), `blocksSubmit` (pending, unknown, offline, a failure that
  cannot be retried) and `blocksEditing` (read only, denied). Times arrive formatted by the caller.
- `createEditHistory` and `useEditHistory`: semantic undo. One transaction is one committed edit, never a keystroke; a
  new edit after an undo drops the redo branch; unchanged fields are dropped. Keep a separate history for layout or
  viewport state so scrolling never undoes a value.
- `FeedbackProvider`, `useFeedback` and `createFeedback`: haptics and toasts behind a platform adapter.
  `useFeedback().notify(content)` shows the toast through `adapter.toast` (the `show` of a web or native `ToastQueue`)
  and fires the haptic that matches its tone through `adapter.haptic`. Without a provider both do nothing.
  `rice-ui-native` offers `vibrationHaptics` on React Native's `Vibration` (Android needs the `VIBRATE` permission); a
  product with `expo-haptics` passes its own function. Web and Tauri have no reliable haptics, so they pass only `toast`.
- `classifyDeviceFailure`, `isDeviceFailure` and `deviceTone`: map a rejected `getUserMedia`, Expo permission or picker
  error to the `DeviceFeedback` status by its standard error name.

```tsx
const queue = createToastQueue();
<FeedbackProvider adapter={{ haptic: vibrationHaptics, toast: queue.show }}>{app}</FeedbackProvider>

const h = useEditHistory();
const undo = () => h.undo()?.changes.forEach((c) => setField(c.field, c.before));
const redo = () => h.redo()?.changes.forEach((c) => setField(c.field, c.after));
<EditHistoryControls canUndo={h.canUndo} canRedo={h.canRedo} onUndo={undo} onRedo={redo}
  undoAction={h.nextUndo?.label} redoAction={h.nextRedo?.label} />
```

## Names

- AirFVR's `StatusLine` is `InlineStatus` here: rice-ui web already has `StatusLine`, the shell footer (where the app
  is), and `Status`, the word and mark pill (what a value is). `InlineStatus` is what happened to an action.
- AirFVR's `ErrorSummary`, `ConflictPanel` and `DraftRecoveryBanner` are the three kinds of one `Banner` (rule 1 of the
  standard: variants are props, not names). A plain message with no structure stays a `Notice`.
- AirFVR's `DeviceFeedback` was camera only; here the capability is a word (`labels.capability`, default `camera`).

## Decoupling from AirFVR

- No focus registry: `Banner` errors hand the field id to `onNavigate`, and the product moves focus (scrolling a
  virtual list first when needed).
- No draft store types: a recovery banner takes the subject, a caller formatted time, an optional server revision and
  callbacks; the field review is the same conflict rows.
- No contract response decoder: AirFVR's `statusFromResponse` maps its own API shape and stays in the product.
- No typed icon registry yet: the tone glyph comes from `toneGlyph` in `@moabualruz/rice-ui-tokens/tones`.
- No Figma values or density names: `TaskCard` takes `density: 'comfortable' | 'compact'` and rice-ui tokens only.

## Free open source checked first

| Library | License | Platforms | Decision |
| --- | --- | --- | --- |
| React Aria `ProgressBar` (react-aria-components 1.22.1) | Apache-2.0 | web, Tauri | Reused for the web `ProgressIndicator` (role, value, indeterminate). |
| `@rn-primitives/progress` | MIT | iOS, Android | Not adopted: a linear Radix-style bar; React Native's own `progressbar` role, `accessibilityValue` and `ActivityIndicator` give the same semantics with no dependency. |
| React Aria `Toolbar` (react-aria-components 1.22.1) | Apache-2.0 | web, Tauri | Reused for `EditHistoryControls` (one tab stop, arrow keys, mirrored). |
| use-undo, zundo, Yjs `UndoManager` | MIT | any | Not adopted: whole-state snapshots (use-undo), a zustand dependency (zundo) or a CRDT runtime (Yjs). The owned model is one small file of named transactions. |
| expo-haptics | MIT | iOS, Android | Not bundled: it adds a native module to every product. The adapter takes it; `vibrationHaptics` uses React Native's core `Vibration`. |
| Error summary, conflict and recovery banners; task card | none found | | No permissive library offers these patterns on web and native; they are compositions of rice-ui `Notice` and buttons. |

## Follow-ups

- Tokens: the components use the current tokens. When the token lane lands (radius roles, density control sizes,
  target floor), move the `TaskCard` radius and the glyph size to those roles.
- AirFVR `KitAction` features (trailing icon, density floor) into `Button` on both platforms (inventory row B5) are not
  part of this change.
- The native catalog cases are in the generated Maestro flow (`apps/native-playground/.maestro/catalog.yaml`); the
  device run is still to be recorded.
