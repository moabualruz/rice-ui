import type { Meta, StoryObj } from '@storybook/react-vite';

import { ErrorState } from './states';

const meta = {
  title: 'Data/ErrorState',
  component: ErrorState,
  args: {
    error: { class: 'unavailable-backend', code: 'index-offline', message: 'The index did not answer.', correlationId: 'req-7f3a', retry: { retryable: true, afterSeconds: 30 } },
    onRetry: () => {},
  },
} satisfies Meta<typeof ErrorState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NotRetryable: Story = {
  args: {
    error: {
      class: 'denied',
      code: 'scope-missing',
      message: 'You may not read this list.',
      correlationId: 'req-91c2',
      requiredScopes: ['work.read'],
      retry: { retryable: false },
    },
  },
};
export const InvalidFields: Story = {
  args: {
    error: { class: 'invalid', code: 'bad-limit', message: 'The limit is too large.', correlationId: 'req-5d10', fields: [{ pointer: '/limit', code: 'too-large' }] },
    onRetry: undefined,
  },
};
export const LongText: Story = {
  args: {
    error: {
      class: 'conflict',
      code: 'stale-version',
      message: 'The generation was changed by another client while this view was open; reload to see the current version and apply the change again. '.repeat(3),
      correlationId: 'req-0000000000000000000000000000000000000001',
      currentVersion: 'v42',
    },
  },
};
