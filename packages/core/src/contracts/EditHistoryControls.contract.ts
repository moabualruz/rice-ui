// The EditHistoryControls contract: the one props type the web (packages/web/src/status/EditHistoryControls.tsx) and
// native (packages/native/src/status/EditHistoryControls.tsx) renderers both take (docs/STANDARD.md). Undo and Redo
// buttons over an edit history; feed them from useEditHistory in @moabualruz/rice-ui-core. A button names the step it
// reverts or reapplies ("Undo Rename the route") and is disabled when there is none. Keyboard shortcuts are the
// product's: bind Mod+Z and Shift+Mod+Z to the same callbacks with useShortcut on the web.

export type EditHistoryControlsLabels = { name: string; undo: string; redo: string; undoNamed: string; redoNamed: string };
export const defaultEditHistoryControlsLabels: EditHistoryControlsLabels = {
  name: 'Edit history',
  undo: 'Undo',
  redo: 'Redo',
  undoNamed: 'Undo {action}',
  redoNamed: 'Redo {action}',
};

export type EditHistoryControlsProps = {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** The label of the transaction the next undo reverts (useEditHistory().nextUndo?.label). */
  undoAction?: string;
  /** The label of the transaction the next redo reapplies. */
  redoAction?: string;
  labels?: Partial<EditHistoryControlsLabels>;
};
