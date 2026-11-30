import type { ControlStatus, ControlStatusLabels } from '../controlStatus.js';

// The InlineStatus contract: the one props type the web (packages/web/src/status/InlineStatus.tsx) and native
// (packages/native/src/status/InlineStatus.tsx) renderers both take (docs/STANDARD.md). InlineStatus shows the outcome
// of the last command of a control or form (saving, conflict, denied, offline) as text and a tone glyph, never color
// alone, and announces it with the politeness of presentControlStatus. It is not the shell footer `StatusLine` (web)
// or the `Status` pill (web): those show where the app is and what a value is, this one what happened to an action.
// Its words are the `controlStatus` message scope (ControlStatusLabels in @moabualruz/rice-ui-core/status).

export type InlineStatusProps = {
  status: ControlStatus;
  labels?: Partial<ControlStatusLabels>;
};
