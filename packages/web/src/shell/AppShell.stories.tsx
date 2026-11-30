import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { PageHeading } from '../page/Page';
import { AppShell } from './AppShell';
import { RailNav } from './Rail';
import { StatusLine } from './StatusLine';
import { SearchButton, TopBar } from './TopBar';

const groups = [
  {
    id: 'work',
    title: 'Work',
    items: [
      { id: 'frontier', label: 'Frontier', icon: 'i-graph', count: 12 },
      { id: 'items', label: 'Items', icon: 'i-open', count: 340 },
      { id: 'reports', label: 'Reports', icon: 'i-check' },
    ],
  },
  {
    id: 'admin',
    title: 'Admin',
    items: [
      { id: 'access', label: 'Access' },
      { id: 'sources', label: 'Sources' },
    ],
  },
];

function Demo({ detail, longTitle, many }: { detail?: boolean; longTitle?: boolean; many?: boolean }) {
  const [page, setPage] = useState('frontier');
  const [open, setOpen] = useState(false);
  const all = many
    ? Array.from({ length: 4 }, (_, i) => ({ ...groups[0], id: `g${i}`, title: `Group ${i + 1}`, items: groups[0]?.items.map((it) => ({ ...it, id: `${it.id}${i}` })) ?? [] }))
    : groups;
  const title = longTitle
    ? 'Frontier of every connected repository and every linked branch in the workspace'
    : (all.flatMap((g) => g.items).find((i) => i.id === page)?.label ?? page);
  return (
    <AppShell
      appName="Rice Observe"
      pageTitle={title}
      navigationKey={page}
      topBar={
        <TopBar brand="rice-observe" breadcrumb={<span>All workspaces / rice</span>} breadcrumbLabel="Scope">
          <SearchButton label="Search items, repos, people" shortcut="Ctrl+K" onPress={() => {}} />
        </TopBar>
      }
      rail={<RailNav groups={all} currentId={page} onNavigate={setPage} />}
      statusLine={
        <StatusLine
          mode="NORMAL"
          hints={[
            [['↑', '↓'], 'move'],
            [['↵'], 'open'],
            [['/'], 'search'],
          ]}
        >
          frontier 12 ready, 3 blocked
        </StatusLine>
      }
      detail={detail ? <p style={{ margin: 0 }}>The context packet of the selected item.</p> : undefined}
      detailTitle="Context packet"
      isDetailOpen={open}
      onDetailOpenChange={setOpen}
    >
      <PageHeading>{title}</PageHeading>
      <p>Content of the page.</p>
      {detail ? <ActionButton onPress={() => setOpen(true)}>Open details</ActionButton> : null}
    </AppShell>
  );
}

const meta = { title: 'Shell/AppShell', component: Demo, parameters: { layout: 'fullscreen' } } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithDetail: Story = { args: { detail: true } };
export const LongText: Story = { args: { longTitle: true } };
export const Dense: Story = { args: { many: true } };
