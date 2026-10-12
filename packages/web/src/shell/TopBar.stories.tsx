import type { Meta, StoryObj } from '@storybook/react-vite';

import { SearchButton, TopBar } from './TopBar';

const meta = {
  title: 'Shell/TopBar',
  component: TopBar,
  args: {
    brand: 'rice-observe',
    breadcrumb: <span>All workspaces / rice / rice-ui</span>,
    breadcrumbLabel: 'Scope',
    children: <SearchButton label="Search items, repos, people" shortcut="Ctrl+K" onPress={() => {}} />,
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof TopBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const BrandOnly: Story = { args: { breadcrumb: undefined, children: undefined } };
export const LongText: Story = {
  args: {
    brand: 'a product with a long name',
    breadcrumb: <span>All workspaces / a workspace with a very long name / a repository with an even longer name than that</span>,
    children: <SearchButton label="Search items, repositories, people and every view of the product" shortcut="Ctrl+K" onPress={() => {}} />,
  },
};
