// The default words of ConfigForm and Wizard on web and native (English). A product replaces any of them through the
// `labels` prop; functions take the counts and names they put in a sentence. Headless: no React.
import type { LayerName } from './config.js';

export type ConfigLabels = {
  layers: Record<LayerName, string>;
  source: (layer: string) => string;
  locked: (layer: string) => string;
  overridden: (layer: string) => string;
  defaultValue: (value: string) => string;
  explain: string;
  explainWinner: (layer: string) => string;
  explainCandidates: string;
  explainNone: string;
  secretHint: string;
  secretShow: string;
  noValue: string;
  pendingChanges: (count: number) => string;
  noChanges: string;
  changeAdded: string;
  changeChanged: string;
  changeRemoved: string;
  secretRedacted: string;
  preview: string;
  applyPlan: string;
  problemsHeading: (count: number) => string;
  steps: string;
  stepStatus: { done: string; current: string; upcoming: string; error: string };
  stepOf: (index: number, total: number) => string;
  back: string;
  next: string;
  finish: string;
  cancel: string;
  draftRestored: string;
  startOver: string;
  draftNotSaved: string;
  reviewHeading: string;
  leaveTitle: string;
  leaveBody: string;
  stay: string;
  leave: string;
};

export const defaultConfigLabels: ConfigLabels = {
  layers: {
    'built-in-defaults': 'Built-in default',
    'system-or-server-file': 'System or server file',
    'user-file': 'User file',
    'committed-project-file': 'Project file',
    environment: 'Environment',
    'cli-flags': 'Command line flag',
    'request-parameters': 'Request parameter',
  },
  source: (layer) => `Source: ${layer}`,
  locked: (layer) => `Locked by the ${layer}`,
  overridden: (layer) => `Overridden by ${layer}: this edit does not take effect while that value is set`,
  defaultValue: (value) => `Default: ${value}`,
  explain: 'Explain',
  explainWinner: (layer) => `The value comes from: ${layer}`,
  explainCandidates: 'Every layer that sets it, lowest to highest',
  explainNone: 'No layer sets this key; the built-in default applies.',
  secretHint: 'Enter a reference, never the secret itself: openbao://MOUNT/PATH#FIELD, env:NAME, file:PATH or stdin.',
  secretShow: 'Reference',
  noValue: 'Not set',
  pendingChanges: (count) => (count === 1 ? '1 pending change' : `${count} pending changes`),
  noChanges: 'No changes',
  changeAdded: 'Added',
  changeChanged: 'Changed',
  changeRemoved: 'Removed',
  secretRedacted: 'secret reference',
  preview: 'Preview changes',
  applyPlan: 'Review the apply plan',
  problemsHeading: (count) => (count === 1 ? '1 problem to fix' : `${count} problems to fix`),
  steps: 'Steps',
  stepStatus: { done: 'Done', current: 'Current', upcoming: 'Upcoming', error: 'Needs attention' },
  stepOf: (index, total) => `Step ${index} of ${total}`,
  back: 'Back',
  next: 'Next',
  finish: 'Finish',
  cancel: 'Cancel',
  draftRestored: 'Your draft was restored.',
  startOver: 'Start over',
  draftNotSaved: 'Drafts cannot be saved here; they last until you leave this page.',
  reviewHeading: 'Review',
  leaveTitle: 'Leave without finishing?',
  leaveBody: 'You have changes that are not applied. They are kept as a draft only if the draft can be saved.',
  stay: 'Keep editing',
  leave: 'Leave',
};

/** layerWord names a layer in the product's words. */
export const layerWord = (labels: ConfigLabels, layer: LayerName): string => labels.layers[layer];

/** displayValue is the text shown for a value in a plan or an explain panel: secrets are never passed here, only references. */
export function displayValue(value: unknown, empty: string): string {
  if (value === undefined || value === null || value === '') return empty;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}
