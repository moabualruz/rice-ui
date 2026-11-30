import { defaultEditHistoryControlsLabels, type EditHistoryControlsProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { View } from 'react-native';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';

// EditHistoryControls are the Undo and Redo buttons of an edit history (useEditHistory in @moabualruz/rice-ui-core),
// as on the web: each names the step it reverts or reapplies and is disabled when there is none. The row is a toolbar
// for VoiceOver and TalkBack and mirrors in right to left.

export type { EditHistoryControlsLabels, EditHistoryControlsProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultEditHistoryControlsLabels };

export function EditHistoryControls({ canUndo, canRedo, onUndo, onRedo, undoAction, redoAction, labels }: EditHistoryControlsProps) {
  const t = useTheme();
  const l = useLabels('editHistory', labels);
  const direction = useI18n().direction ?? 'inherit';
  return (
    <View role="toolbar" accessibilityLabel={l.name} testID="edit-history" style={{ direction, flexDirection: 'row', flexWrap: 'wrap', gap: t.sp3 }}>
      <Button disabled={!canUndo} accessibilityLabel={canUndo && undoAction ? formatMessage(l.undoNamed, { action: undoAction }) : l.undo} onPress={onUndo}>
        {l.undo}
      </Button>
      <Button disabled={!canRedo} accessibilityLabel={canRedo && redoAction ? formatMessage(l.redoNamed, { action: redoAction }) : l.redo} onPress={onRedo}>
        {l.redo}
      </Button>
    </View>
  );
}
