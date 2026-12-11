import { defaultEditHistoryControlsLabels, type EditHistoryControlsProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Toolbar } from 'react-aria-components';

import { ActionButton } from '../aria/ActionButton';
import { IconGlyph } from '../ui/Icon';

// EditHistoryControls are the Undo and Redo buttons of an edit history (useEditHistory in @moabualruz/rice-ui-core),
// in a React Aria toolbar (one tab stop, arrow keys between the buttons, mirrored in right to left). Each button names
// the step it reverts or reapplies and is disabled when there is none. Mod+Z is the product's to bind (useShortcut).

export type { EditHistoryControlsLabels, EditHistoryControlsProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultEditHistoryControlsLabels };

const s = stylex.create({ bar: { display: 'inline-flex', flexWrap: 'wrap', gap: t.sp3 } });

function namedLabel(visible: string, template: string, action: string): string {
  const formatted = formatMessage(template, { action });
  const norm = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  // WCAG 2.5.3: the accessible name must still contain the visible button text when a caller overrides only labels.undo/redo.
  return norm(formatted).includes(norm(visible)) ? formatted : `${visible}: ${action}`;
}

export function EditHistoryControls({ canUndo, canRedo, onUndo, onRedo, undoAction, redoAction, labels }: EditHistoryControlsProps) {
  const l = useLabels('editHistory', labels);
  return (
    <Toolbar aria-label={l.name} {...stylex.props(s.bar)}>
      <ActionButton small isDisabled={!canUndo} aria-label={canUndo && undoAction ? namedLabel(l.undo, l.undoNamed, undoAction) : undefined} onPress={onUndo}>
        <IconGlyph name="undo" size={14} />
        {l.undo}
      </ActionButton>
      <ActionButton small isDisabled={!canRedo} aria-label={canRedo && redoAction ? namedLabel(l.redo, l.redoNamed, redoAction) : undefined} onPress={onRedo}>
        <IconGlyph name="redo" size={14} />
        {l.redo}
      </ActionButton>
    </Toolbar>
  );
}
