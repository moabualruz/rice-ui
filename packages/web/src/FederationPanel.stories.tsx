import { type FederationRow, type FederationState, federationRows, readPanelRecord } from '@moabualruz/rice-ui-core/federation';
import type { Meta, StoryObj } from '@storybook/react-vite';
import fixture from '../../core/test/fixtures/federation-v1/panel-review-with-pending.json';
import { FederationPanel } from './FederationPanel';

const panel = readPanelRecord(fixture, fixture.project);
const rows = federationRows(panel, Date.parse(panel.sources[0].evaluatedAt));
const meta = {
  title: 'Federation/Linked context',
  component: FederationPanel,
  args: { view: { rows, noSibling: false, loading: false } },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof FederationPanel>;
export default meta;
type Story = StoryObj<typeof meta>;
const stateView = (state: FederationState) => ({
  rows: [
    { key: state, product: 'rice-review', kind: 'source' as const, label: 'Review source', state, count: 'unknown' as const, denominator: 'unknown' as const, unit: 'reports' },
  ],
  noSibling: false,
  loading: false,
});

export const Default: Story = {};
export const Stale: Story = { args: { view: { rows: rows.map((row) => (row.state === 'ok' ? { ...row, state: 'stale' } : row)), noSibling: false, loading: false } } };
export const Pending: Story = { args: { view: stateView('pending') } };
export const Unavailable: Story = { args: { view: stateView('unavailable') } };
export const Denied: Story = { args: { view: stateView('denied') } };
export const UnsupportedVersion: Story = { args: { view: stateView('unsupported-version') } };
export const Loading: Story = { args: { view: { rows: [], noSibling: false, loading: true } } };
export const Empty: Story = { args: { view: { rows: [], noSibling: true, loading: false } } };
export const Standalone: Story = { args: { view: { rows, noSibling: true, loading: false } } };
export const LongText: Story = {
  args: { view: { rows: [{ ...rows[0], label: 'A source with a long descriptive instance name that wraps at a narrow catalog width' }], noSibling: false, loading: false } },
};
export const Dense: Story = {
  args: { view: { rows: Array.from({ length: 30 }, (_, i): FederationRow => ({ ...rows[i % rows.length], key: String(i) })), noSibling: false, loading: false } },
};
export const OwnerAuthentication: Story = {
  args: {
    view: {
      rows: [
        {
          key: 'catalog-owner',
          product: 'rice-catalog',
          kind: 'reference',
          label: 'Catalog owner context',
          state: 'ok',
          version: '1',
          link: {
            product: 'rice-catalog',
            label: 'Open Catalog owner context',
            project: 'p1',
            object: { kind: 'catalog.project', id: 'p1' },
            version: '1',
            href: 'https://catalog.example.org/projects/p1/versions/1',
            authentication: 'owner',
            action: 'view',
          },
        },
      ],
      noSibling: false,
      loading: false,
    },
    onOpenOwner: (link) => window.dispatchEvent(new CustomEvent('rice-ui-open-owner', { detail: link })),
  },
};
