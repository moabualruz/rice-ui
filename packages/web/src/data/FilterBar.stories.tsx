import { type Density, emptyView } from '@moabualruz/rice-ui-core/data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ActionButton } from '../aria/ActionButton';

import { FilterBar } from './FilterBar';

const columns = [
  { id: 'name', label: 'Name' },
  { id: 'status', label: 'Status' },
  { id: 'ms', label: 'Duration' },
];

function Demo({ initialSearch = '', children }: { initialSearch?: string; children?: React.ReactNode }) {
  const [search, setSearch] = useState(initialSearch);
  const [hidden, setHidden] = useState<string[]>(emptyView().columns.hidden);
  const [density, setDensity] = useState<Density>('comfortable');
  return (
    <FilterBar
      aria-label="Filter runs"
      search={search}
      onSearchChange={setSearch}
      columns={columns}
      hiddenColumns={hidden}
      onHiddenColumnsChange={setHidden}
      density={density}
      onDensityChange={setDensity}
      hasFilters={search !== ''}
      onClear={() => setSearch('')}
    >
      {children}
    </FilterBar>
  );
}

const meta = { title: 'Data/FilterBar', component: Demo, parameters: { layout: 'padded' } } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithFilters: Story = { args: { initialSearch: 'lint' } };
export const Dense: Story = {
  args: {
    children: (
      <>
        {['Status', 'Branch', 'Owner', 'Agent', 'Runner', 'Window'].map((name) => (
          <ActionButton key={name}>{`${name} filter`}</ActionButton>
        ))}
      </>
    ),
  },
};
export const LongText: Story = {
  args: { initialSearch: 'a search phrase that is long enough to be wider than the room the field has on a narrow screen of a phone held upright' },
};
