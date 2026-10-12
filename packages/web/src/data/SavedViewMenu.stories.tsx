import { createSavedViews, emptyView, type ViewStorage } from '@moabualruz/rice-ui-core/data';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { SavedViewMenu } from './SavedViewMenu';

const memory = (seed: Record<string, string> = {}): ViewStorage => {
  const data = new Map(Object.entries(seed));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const blocked: ViewStorage = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('blocked');
  },
};
const filled = () => {
  const views = createSavedViews({ storage: memory(), key: 'runs' });
  void views.save('Failing last week', { ...emptyView(), search: 'failed', density: 'compact' });
  void views.save('Slow lint and a very long name that keeps going to see how a long name wraps inside the saved view panel', {
    ...emptyView(),
    search: 'lint',
    sort: [{ id: 'ms', desc: true }],
  });
  return views;
};

const meta = {
  title: 'Data/SavedViewMenu',
  component: SavedViewMenu,
  args: { view: emptyView(), onApply: () => {}, savedViews: createSavedViews({ storage: memory(), key: 'runs' }) },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof SavedViewMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithViews: Story = { args: { savedViews: filled() } };
export const StorageBlocked: Story = { args: { savedViews: createSavedViews({ storage: blocked, key: 'runs' }) } };
export const CorruptStorage: Story = { args: { savedViews: createSavedViews({ storage: memory({ runs: '{x' }), key: 'runs' }) } };
