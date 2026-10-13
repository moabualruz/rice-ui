import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { Diff, type DiffProps } from './Diff';
import { createShikiHighlighter } from './highlight';
import type { Highlighter } from './parts';
import { AFTER, BEFORE, bigChange, PATCH } from './samples';

// A stand in highlighter: keywords and strings by pattern. A product passes its own (the shiki adapter is documented in docs/viewers.md).
const KEYWORDS = /\b(const|export|function|return|for|of|if|continue|new)\b/g;
const highlight: Highlighter = (lines) =>
  lines.map((line) => {
    const out: { text: string; kind?: 'keyword' | 'string' | 'comment' }[] = [];
    const comment = line.indexOf('//');
    const code = comment >= 0 ? line.slice(0, comment) : line;
    let at = 0;
    for (const m of code.matchAll(KEYWORDS)) {
      if (m.index > at) out.push({ text: code.slice(at, m.index) });
      out.push({ text: m[0], kind: 'keyword' });
      at = m.index + m[0].length;
    }
    if (at < code.length) out.push({ text: code.slice(at) });
    if (comment >= 0) out.push({ text: line.slice(comment), kind: 'comment' });
    return out;
  });

// The stories take a flat set of props (a patch, or a before and an after), so an arg can switch between the two inputs.
type DemoProps = Omit<Extract<DiffProps, { patch: string }>, 'patch'> & { patch?: string; before?: string; after?: string; context?: number };
function DiffDemo({ patch, before, after, context, ...rest }: DemoProps) {
  return patch !== undefined ? <Diff {...rest} patch={patch} /> : <Diff {...rest} before={before ?? ''} after={after ?? ''} context={context} />;
}

const meta = {
  title: 'Viewers/Diff',
  component: DiffDemo,
  parameters: { layout: 'padded' },
  args: { label: 'Changes to resolver.ts', patch: PATCH },
} satisfies Meta<typeof DiffDemo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Split: Story = { args: { defaultMode: 'split' } };
export const Highlighted: Story = { args: { language: 'typescript', highlight } };
export const HighlightedWithShiki: Story = { args: { language: 'typescript', highlight: createShikiHighlighter({ langs: ['typescript'] }) } };
export const BeforeAndAfter: Story = { args: { label: 'Changes to rice.yaml', patch: undefined, before: BEFORE, after: AFTER } };
export const WithHunkControls: Story = {
  args: {
    renderHunkControls: ({ hunk }) => (
      <>
        <ActionButton small>{`Freeze change ${hunk.index + 1}`}</ActionButton>
        <ActionButton small variant="ghost">
          Discard
        </ActionButton>
      </>
    ),
  },
};
export const Selected: Story = { args: { anchor: 'diff-f0-R13' } };
export const NoChanges: Story = { args: { patch: undefined, before: 'same\n', after: 'same\n' } };
export const InvalidPatch: Story = { args: { patch: 'this is not a patch' } };
export const LongText: Story = {
  args: {
    label: 'A very long label for the changes to the resolver configuration of every repository in the workspace',
    patch: undefined,
    before: 'short\n',
    after: `short\n${'a_very_long_unbroken_identifier_'.repeat(40)}\n`,
    maxLineChars: 300,
  },
};
export const Dense: Story = { args: { patch: undefined, ...bigChange(400), context: 1 } };
export const Adversarial: Story = {
  args: {
    label: 'Hostile content',
    patch: undefined,
    before: 'ok\n',
    after: [
      '<img src=x onerror="alert(1)">',
      '<script>alert(1)</script>',
      'invoice\u202egnp.exe',
      'nul\u0000 bell\u0007',
      'zero\u200bwidth',
      `giant ${'x'.repeat(30_000)}`,
      'bad bytes ��',
      '',
    ].join('\n'),
    maxLineChars: 200,
  },
};
