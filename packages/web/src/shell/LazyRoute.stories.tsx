import type { Meta, StoryObj } from '@storybook/react-vite';

import { LazyRoute } from './LazyRoute';

const loadRoute = () => import('./LazyRouteExample');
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
        <button type="button" onClick={retry}>
          Retry route
        </button>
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
        <button type="button" onClick={retry}>
          Retry route
        </button>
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
