import { useEditHistory } from '@moabualruz/rice-ui-core';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { I18nProvider } from '../i18n/I18nProvider';
import { EditHistoryControls } from './EditHistoryControls';

const noop = () => {};

const meta = {
  title: 'Status/EditHistoryControls',
  component: EditHistoryControls,
  args: { canUndo: true, canRedo: true, onUndo: noop, onRedo: noop, undoAction: 'Rename the route', redoAction: 'Change the pickup date' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof EditHistoryControls>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NothingToUndo: Story = { args: { canUndo: false, canRedo: false, undoAction: undefined, redoAction: undefined } };
export const LongText: Story = { args: { labels: { undo: 'Undo the last change to this record', redo: 'Redo the change you just undid' } } };

function Live() {
  const h = useEditHistory();
  const n = h.undoCount + 1;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <ActionButton small onPress={() => h.commit({ label: `Edit ${n}`, changes: [{ field: 'name', before: String(n - 1), after: String(n) }] })}>
        Make an edit
      </ActionButton>
      <EditHistoryControls canUndo={h.canUndo} canRedo={h.canRedo} onUndo={h.undo} onRedo={h.redo} undoAction={h.nextUndo?.label} redoAction={h.nextRedo?.label} />
    </div>
  );
}
export const WithHistory: Story = { render: () => <Live /> };
export const ArabicRtl: Story = {
  args: { undoAction: 'إعادة التسمية', redoAction: undefined, canRedo: false },
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{ 'editHistory.name': 'سجل التعديلات', 'editHistory.undo': 'تراجع', 'editHistory.redo': 'إعادة', 'editHistory.undoNamed': 'تراجع عن {action}' }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
