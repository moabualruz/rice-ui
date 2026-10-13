import type { Meta, StoryObj } from '@storybook/react-vite';

import { ImpactPreview } from './ImpactPreview';
import { ADVICE, BLOCKERS, CATEGORIES } from './samples';

const meta = {
  title: 'Graph/ImpactPreview',
  component: ImpactPreview,
  parameters: { layout: 'padded' },
  args: { title: 'Delete the source "gateway"', categories: CATEGORIES, advice: ADVICE, onConfirm: () => {}, onCancel: () => {}, confirmLabel: 'Delete the source' },
} satisfies Meta<typeof ImpactPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Blocked: Story = { args: { blockedBy: BLOCKERS } };
export const TypedPhrase: Story = { args: { phrase: 'DELETE', danger: true } };
export const NothingAffected: Story = { args: { categories: [{ id: 'docs', label: 'Documents', count: 0 }], advice: [] } };
export const AllUnknown: Story = {
  args: {
    categories: [
      { id: 'a', label: 'Documents' },
      { id: 'b', label: 'Views', count: null },
    ],
    advice: [],
  },
};
export const LongText: Story = {
  args: {
    title: 'Retire every generation of the binding that was migrated last quarter and the three before it',
    categories: [{ id: 'a', label: 'Generations that are older than the retention window and have no live reference', count: 1234567 }],
    blockedBy: [{ id: 'b', label: 'A binding with a very long name that goes on and on and on in one unbroken stretch', reason: `${'reason_'.repeat(30)}` }],
  },
};
export const Dense: Story = {
  args: {
    categories: Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, label: `Category ${i}`, count: i % 5 === 0 ? undefined : i * 3 })),
    advice: Array.from({ length: 25 }, (_, i) => ({ id: `a${i}`, label: `Advice ${i}`, relevant: i, total: i % 3 === 0 ? undefined : i * 4 })),
  },
};
export const Adversarial: Story = {
  args: {
    title: '<img src=x onerror=alert(1)>',
    categories: [{ id: 'x', label: 'a\u202egnp.exe\u0000', count: 1 }],
    blockedBy: [{ id: 'b', label: '<script>alert(1)</script>', reason: 'zero\u200bwidth' }],
  },
};
