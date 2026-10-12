import type { Meta, StoryObj } from '@storybook/react-vite';

// The negative control for the accessibility gate: a control with no accessible name. The catalog run skips
// stories tagged `negative`; a separate CI job runs only this one and must FAIL on axe's button-name rule
// (e2e/negative-control.spec.ts). If this story ever passed axe the gate could not be trusted.
const meta = { title: 'Docs/Negative control', tags: ['negative'], render: () => <button type="button" /> } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const UnnamedButton: Story = {};
