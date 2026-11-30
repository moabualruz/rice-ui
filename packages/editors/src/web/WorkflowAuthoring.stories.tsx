import '@moabualruz/rice-ui-web/stylex.css';
import { I18nProvider } from '@moabualruz/rice-ui-web';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { sequentialIds, workflowContext } from '../../test/fixtures/workflow-context.mjs';
import { WorkflowEditor } from '../workflow/controller.js';
import { WorkflowAuthoring } from './WorkflowAuthoring.js';

// The editor is the document owner; each story builds a fresh one over the synthetic draft (no service, no authority).
const editorFor = (overrides: Record<string, unknown> = {}) => new WorkflowEditor(workflowContext(overrides), sequentialIds('story'));

const meta = {
  title: 'Editors/WorkflowAuthoring',
  component: WorkflowAuthoring,
  args: { editor: editorFor(), onExport: () => {} },
  render: (args) => <WorkflowAuthoring {...args} editor={args.editor} />,
} satisfies Meta<typeof WorkflowAuthoring>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { render: (args) => <WorkflowAuthoring {...args} editor={editorFor()} /> };
export const ReadOnly: Story = {
  render: (args) => <WorkflowAuthoring {...args} editor={editorFor({ capability: { status: 'stale', allowed: [], offlineEditing: false } })} />,
};
export const NoDraft: Story = { render: (args) => <WorkflowAuthoring {...args} editor={new WorkflowEditor(null, sequentialIds('story'))} /> };
export const ImportError: Story = {
  render: (args) => {
    const editor = editorFor();
    editor.previewImport('{');
    return <WorkflowAuthoring {...args} editor={editor} />;
  },
};
export const LongLabels: Story = {
  render: (args) => {
    const context = workflowContext();
    const long = 'Rebook the traveller on the next available connection after the missed flight and confirm the handover';
    return <WorkflowAuthoring {...args} editor={editorFor({ presentation: { ...context.presentation, labels: { reroute: long, eligibility: long } } })} />;
  },
};
export const Compact: Story = { render: (args) => <WorkflowAuthoring {...args} density="compact" editor={editorFor()} /> };
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  render: (args) => (
    <I18nProvider
      locale="ar"
      messages={{
        'workflowAuthoring.save': 'حفظ المسودة',
        'workflowAuthoring.outline': 'العناصر',
        'workflowAuthoring.inspector': 'المفتش',
        'workflowAuthoring.undo': 'تراجع عن التعديل الدلالي',
      }}
    >
      <WorkflowAuthoring {...args} editor={editorFor()} />
    </I18nProvider>
  ),
};
