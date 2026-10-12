import type { Meta, StoryObj } from '@storybook/react-vite';

import { EvidencePanel } from './EvidencePanel';

const read = [
  { id: 'r1', label: 'Build log', revision: 'a1b2c3d' },
  { id: 'r2', label: 'Test report', revision: 'rev 14', href: '#report' },
  { id: 'r3', label: 'Coverage summary' },
];

const meta = { title: 'Status/EvidencePanel', component: EvidencePanel, parameters: { layout: 'padded' }, args: { read, reliedOn: [read[1]] } } satisfies Meta<
  typeof EvidencePanel
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { read: [], reliedOn: [] } };
export const NothingReliedOn: Story = { args: { reliedOn: [] } };
export const RelianceWithoutRead: Story = { args: { reliedOn: [read[1], { id: 'x9', label: 'Signed attestation', revision: 'v2' }] } };
export const LongText: Story = {
  args: {
    read: [{ id: 'long', label: 'The complete output of every job of every workflow run of the pipeline for the head commit of the release branch', revision: 'a'.repeat(40) }],
    reliedOn: [],
  },
};
export const Dense: Story = {
  args: {
    read: Array.from({ length: 40 }, (_, i) => ({ id: `e${i}`, label: `Evidence item ${i + 1}`, revision: `r${i}` })),
    reliedOn: [{ id: 'e3', label: 'Evidence item 4', revision: 'r3' }],
  },
};
