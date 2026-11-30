import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { PageDiagnostics } from './PageDiagnostics';
import { ScrollRegion } from './ScrollRegion';

const rows = Array.from({ length: 30 }, (_, index) => `Run ${index + 1} finished in 42 seconds.`).map((row) => <p key={row}>{row}</p>);

const meta = { title: 'Page/ScrollRegion', component: ScrollRegion, args: { label: 'Recent runs', maxHeight: 160, children: rows } } satisfies Meta<typeof ScrollRegion>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Short: Story = { args: { children: <p>One run.</p> } };
export const LongText: Story = {
  args: { children: <p>A-single-unbroken-identifier-that-is-long-enough-to-wrap-anywhere-instead-of-scrolling-sideways-at-narrow-widths.</p> },
};
// PageDiagnostics shares the page lane: a compact section under a page.
export const Diagnostics: Story = {
  render: (args) => (
    <>
      <ScrollRegion {...args} />
      <PageDiagnostics label="Fixture controls">
        <ActionButton>Reset fixture</ActionButton>
      </PageDiagnostics>
    </>
  ),
};
