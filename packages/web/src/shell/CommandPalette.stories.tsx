import type { PaletteSection } from '@moabualruz/rice-ui-core/shell';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { CommandPalette, type CommandPaletteProps } from './CommandPalette';
import { useCommandPalette, useShortcutRegistry } from './useShortcuts';

const sections: PaletteSection[] = [
  {
    id: 'go',
    title: 'Go to',
    items: [
      { id: 'f', label: 'Frontier', section: 'go', hint: 'G F' },
      { id: 'r', label: 'Reports', section: 'go', hint: 'G R' },
      { id: 'a', label: 'Access', section: 'go' },
    ],
  },
  {
    id: 'cmd',
    title: 'Commands',
    items: [
      { id: 'reload', label: 'Reload data', section: 'cmd', hint: 'Mod+R' },
      { id: 'theme', label: 'Toggle light or dark mode', section: 'cmd' },
    ],
  },
];

// Mod+K toggles the palette (the registry and the hook are the ones a product uses); the story starts open unless startOpen is false.
function Demo({ startOpen = true, ...props }: Partial<CommandPaletteProps> & { startOpen?: boolean }) {
  const registry = useShortcutRegistry();
  const { isOpen: open, setOpen } = useCommandPalette(registry);
  // biome-ignore lint/correctness/useExhaustiveDependencies: opens once on mount
  useEffect(() => {
    if (startOpen) setOpen(true);
  }, []);
  return (
    <div style={{ minHeight: 480 }}>
      <ActionButton onPress={() => setOpen(true)}>Open palette</ActionButton>
      <CommandPalette isOpen={open} onOpenChange={setOpen} sections={sections} onSelect={() => {}} {...props} />
    </div>
  );
}

const meta = { title: 'Shell/CommandPalette', component: Demo, parameters: { layout: 'padded' } } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
export const Closed: Story = { args: { startOpen: false } };
export const WithRecent: Story = {
  args: {
    recent: [
      { id: 'i1', label: 'Fix the flaky build', section: 'items', description: 'Issue in rice-ui' },
      { id: 'i2', label: 'Retire the old drawer', section: 'items', description: 'Task in rice-observe' },
    ],
  },
};
export const Searching: Story = { args: { search: () => new Promise(() => {}) } };
export const FoundOnServer: Story = {
  args: { search: async (q) => [{ id: 'items', title: 'Items', items: [{ id: `x-${q}`, label: `Item about ${q}`, section: 'items', description: 'Issue' }] }], debounceMs: 0 },
};
export const LongText: Story = {
  args: {
    sections: [
      {
        id: 'go',
        title: 'Go to',
        items: [
          {
            id: 'long',
            label: 'A destination whose name is long enough to need truncation in a narrow palette on a phone',
            section: 'go',
            description: 'And a description that is also much longer than the room the palette gives it',
            hint: 'Mod+Shift+P',
          },
        ],
      },
    ],
  },
};
export const Dense: Story = {
  args: {
    sections: [{ id: 'many', title: 'Everything', items: Array.from({ length: 60 }, (_, i) => ({ id: `m${i}`, label: `Destination ${i + 1}`, section: 'many' })) }],
    emptyLimit: 60,
  } as Partial<CommandPaletteProps>,
};
