import type { Meta, StoryObj } from '@storybook/react-vite';

import { Markdown } from './Markdown';

const sample = `# Rate limits

Each key has a **request** limit and a *spend* limit. See [the guide](https://example.com/limits) or \`GET /v1/limits\`.

- [x] Requests per minute
- [ ] Tokens per day
- Spend per month

| Limit | Default | Scope |
| :-- | --: | :-: |
| Requests | 600 | key |
| Spend | 100 | team |

> A refused request returns 429 with a retry hint.

\`\`\`json
{ "limit": 600, "window": "1m" }
\`\`\`
`;

const meta = { title: 'Viewers/Markdown', component: Markdown, args: { children: sample }, parameters: { layout: 'padded' } } satisfies Meta<typeof Markdown>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Region: Story = { args: { label: 'Release notes', children: '## 2.0.0\n\n1. Tabs\n2. Disclosure\n3. Markdown' } };
export const UnsafeContent: Story = {
  args: { children: 'A [script link](javascript:alert(1)) stays text, ![tracker](javascript:x) shows its text and <b>raw HTML</b> is shown as written.' },
};
export const Empty: Story = { args: { children: '' } };
export const LongText: Story = {
  args: {
    children: `${'A long paragraph about the organization routing policy and every upstream account it may use. '.repeat(20)}\n\n${'averyveryverylongwordwithoutanybreakopportunity'.repeat(6)}`,
  },
};
export const Dense: Story = {
  args: { children: Array.from({ length: 30 }, (_, i) => `- Item ${i + 1} with \`code ${i}\``).join('\n') },
};
