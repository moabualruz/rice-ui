import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { LazyRoute } from './LazyRoute';

const loadRoute = () => import('./LazyRouteExample');
const loadInventoryRoute = () => import('./LazyRouteInventoryExample');

function TwoRoutesDemo() {
  const [route, setRoute] = useState<'activity' | 'inventory'>('activity');
  const loading = <div role="status">Loading route</div>;
  const error = (cause: Error, retry: () => void) => (
    <div role="alert">
      {cause.message}
      <ActionButton small onPress={retry}>
        Retry route
      </ActionButton>
    </div>
  );
  return (
    <div>
      <nav aria-label="Lazy routes">
        <ActionButton small aria-pressed={route === 'activity'} onPress={() => setRoute('activity')}>
          Activity route
        </ActionButton>
        <ActionButton small aria-pressed={route === 'inventory'} onPress={() => setRoute('inventory')}>
          Inventory route
        </ActionButton>
      </nav>
      {route === 'activity' ? (
        <LazyRoute load={loadRoute} props={{ title: 'Activity route' }} loading={loading} error={error} />
      ) : (
        <LazyRoute load={loadInventoryRoute} props={{ title: 'Inventory route' }} loading={loading} error={error} />
      )}
    </div>
  );
}
const pendingRoute = () => new Promise<typeof import('./LazyRouteExample')>(() => {});
const failedRoute = () => new Promise<typeof import('./LazyRouteExample')>((_resolve, reject) => reject(new Error('Route unavailable')));
const denseRows = Array.from({ length: 40 }, (_, i) => `Deferred route row ${i + 1}`);
const meta = {
  title: 'Shell/LazyRoute',
  component: LazyRoute,
  args: {
    load: loadRoute,
    props: {},
    loading: <div role="status">Loading route</div>,
    error: (error, retry) => (
      <div role="alert">
        {error.message}
        <ActionButton small onPress={retry}>
          Retry route
        </ActionButton>
      </div>
    ),
  },
} satisfies Meta<typeof LazyRoute>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { load: async () => ({ default: () => <main aria-disabled="true">Disabled route</main> }) } };
export const Loading: Story = { args: { load: pendingRoute } };
export const Empty: Story = { args: { load: async () => ({ default: () => <main /> }) } };
export const ErrorState: Story = {
  args: {
    load: failedRoute,
    error: (error, retry) => (
      <div role="alert">
        {error.message}
        <ActionButton small onPress={retry}>
          Retry route
        </ActionButton>
      </div>
    ),
  },
};
export const LongText: Story = {
  args: {
    load: async () => ({
      default: () => (
        <main>
          <p>{'Deferred route content '.repeat(40)}</p>
        </main>
      ),
    }),
  },
};
export const Dense: Story = {
  args: {
    load: async () => ({
      default: () => (
        <main>
          {denseRows.map((row) => (
            <p key={row}>{row}</p>
          ))}
        </main>
      ),
    }),
  },
};
export const TwoRoutes: Story = { render: () => <TwoRoutesDemo /> };
