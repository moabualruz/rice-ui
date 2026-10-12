import type { Meta, StoryObj } from '@storybook/react-vite';

import { Failed } from './kit';

const meta = { title: 'Kit/Failed', component: Failed, args: { what: 'the frontier', error: 'Error: 503 service unavailable (request req-7f3a)' } } satisfies Meta<typeof Failed>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithRetry: Story = { args: { retry: () => undefined } };
export const LongError: Story = { args: { error: `Error: ${'upstream connection reset by peer while reading the response body; '.repeat(8)}`, retry: () => undefined } };
