import type { Meta, StoryObj } from '@storybook/react-vite';

import { PlatformAvailability } from './PlatformAvailability';

const meta = { title: 'Docs/Platform availability', component: PlatformAvailability, parameters: { layout: 'padded' } } satisfies Meta<typeof PlatformAvailability>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AllComponents: Story = {};
