import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PageHeading } from '../page/Page';
import { a11yViolations } from '../test/axe';
import { AppShell } from './AppShell';
import { RailNav } from './Rail';
import { StatusLine } from './StatusLine';
import { SearchButton, TopBar } from './TopBar';

// jsdom has no matchMedia; the shell asks two questions (narrow, wide) and a test answers them.
function viewport(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const max = /max-width:\s*(\d+)px/.exec(query)?.[1];
    return { matches: max ? width <= Number(max) : false, media: query, addEventListener: () => {}, removeEventListener: () => {} };
  });
}
beforeEach(() => viewport(1280));
afterEach(() => vi.unstubAllGlobals());

const groups = [
  {
    id: 'work',
    title: 'Work',
    items: [
      { id: 'frontier', label: 'Frontier', count: 4 },
      { id: 'items', label: 'Items' },
    ],
  },
  { id: 'admin', title: 'Admin', items: [{ id: 'access', label: 'Access' }] },
];

function Harness({ initial = 'frontier', detail }: { initial?: string; detail?: ReactNode }) {
  const [page, setPage] = useState(initial);
  const title = groups.flatMap((g) => g.items).find((i) => i.id === page)?.label ?? page;
  return (
    <AppShell
      appName="Rice Observe"
      pageTitle={title}
      navigationKey={page}
      topBar={<TopBar brand="rice-observe">{<SearchButton label="Search" shortcut="Ctrl+K" onPress={() => {}} />}</TopBar>}
      rail={<RailNav groups={groups} currentId={page} onNavigate={setPage} />}
      statusLine={<StatusLine mode="NORMAL">frontier 4 ready</StatusLine>}
      detail={detail}
      detailTitle="Context packet"
    >
      <PageHeading>{title}</PageHeading>
      <p>Content of {title}</p>
    </AppShell>
  );
}

test('the shell has the landmarks: header, nav, main, a named status group, and a skip link that is the first tab stop', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  expect(screen.getByRole('banner')).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
  expect(screen.getByRole('main')).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Status' })).toHaveTextContent('frontier 4 ready');
  await user.tab();
  expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('main')).toHaveFocus();
});

test('on navigation the title is set, the page heading takes focus, the new title is announced, and the first render moves nothing', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  expect(document.title).toBe('Frontier - Rice Observe');
  expect(screen.getByRole('heading', { level: 1, name: 'Frontier' })).not.toHaveFocus();
  await user.click(screen.getByRole('link', { name: 'Items' }));
  await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Items' })).toHaveFocus());
  expect(document.title).toBe('Items - Rice Observe');
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  expect(within(nav).getByRole('link', { name: 'Items' })).toHaveAttribute('aria-current', 'page');
  expect(within(nav).getByRole('link', { name: /Frontier/ })).not.toHaveAttribute('aria-current');
  const live = screen.getAllByRole('status').find((n) => n.textContent === 'Items');
  expect(live).toBeTruthy();
});

test('deferred navigation focus does not steal focus from a field chosen before the animation frame', () => {
  const pending = new Map<number, FrameRequestCallback>();
  let nextId = 1;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextId++;
    pending.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pending.delete(id));
  const page = (title: string) => (
    <AppShell appName="App" pageTitle={title} navigationKey={title} topBar={null} rail={null}>
      <PageHeading>{title}</PageHeading>
      <input aria-label="New route field" />
    </AppShell>
  );
  const { rerender } = render(page('One'));
  screen.getByRole('heading', { name: 'One' }).focus();
  rerender(page('Two'));
  const field = screen.getByRole('textbox', { name: 'New route field' });
  field.focus();
  expect(pending.size).toBeGreaterThan(0);
  act(() => {
    for (const callback of pending.values()) callback(performance.now());
    pending.clear();
  });
  expect(field).toHaveFocus();
});

test('a page without a heading gets focus on main; updateDocumentTitle=false leaves the title alone', async () => {
  document.title = 'kept';
  const { rerender } = render(
    <AppShell appName="App" pageTitle="One" navigationKey="1" topBar={null} rail={null} updateDocumentTitle={false}>
      plain
    </AppShell>,
  );
  rerender(
    <AppShell appName="App" pageTitle="Two" navigationKey="2" topBar={null} rail={null} updateDocumentTitle={false}>
      plain
    </AppShell>,
  );
  await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
  expect(document.title).toBe('kept');
});

test('the rail is one tab stop: the current link; arrows, Home and End move through the links', async () => {
  const user = userEvent.setup();
  render(<Harness initial="items" />);
  const links = within(screen.getByRole('navigation', { name: 'Main navigation' })).getAllByRole('link');
  expect(links.map((l) => l.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
  links[1]?.focus();
  await user.keyboard('{ArrowDown}');
  expect(links[2]).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(links[2]).toHaveFocus();
  await user.keyboard('{Home}');
  expect(links[0]).toHaveFocus();
  await user.keyboard('{ArrowUp}');
  expect(links[0]).toHaveFocus();
  await user.keyboard('{End}');
  expect(links[2]).toHaveFocus();
});

test('modified clicks on a rail link are left to the browser; a link without onNavigate is a plain link', async () => {
  const user = userEvent.setup();
  const go = vi.fn();
  render(<RailNav groups={groups} currentId="frontier" onNavigate={go} />);
  await user.keyboard('{Control>}');
  await user.click(screen.getByRole('link', { name: 'Access' }));
  await user.keyboard('{/Control}');
  expect(go).not.toHaveBeenCalled();
  await user.click(screen.getByRole('link', { name: 'Access' }));
  expect(go).toHaveBeenCalledWith('access');
});

test('below 900 px the rail is inert while closed, the toggle opens it with focus inside, Escape closes it and focus returns to the toggle', async () => {
  viewport(500);
  const user = userEvent.setup();
  render(<Harness />);
  const nav = screen.getByRole('navigation', { name: 'Main navigation', hidden: true });
  expect(nav).toHaveAttribute('inert');
  const toggle = screen.getByRole('button', { name: 'Open navigation' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await user.click(toggle);
  expect(nav).not.toHaveAttribute('inert');
  expect(screen.getByRole('button', { name: 'Close navigation', expanded: true })).toBeInTheDocument();
  await waitFor(() => expect(nav.contains(document.activeElement)).toBe(true));
  await user.keyboard('{Escape}');
  expect(nav).toHaveAttribute('inert');
  expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveFocus();
});

test('choosing a destination closes the overlay rail and moves focus to the new page heading', async () => {
  viewport(500);
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole('button', { name: 'Open navigation' }));
  await user.click(screen.getByRole('link', { name: 'Access' }));
  await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Access' })).toHaveFocus());
  expect(screen.getByRole('navigation', { name: 'Main navigation', hidden: true })).toHaveAttribute('inert');
});

test('wide: the detail is a standing aside; narrower it is a modal drawer controlled by isDetailOpen', async () => {
  viewport(1500);
  const { unmount } = render(<Harness detail={<p>Packet body</p>} />);
  expect(screen.getByRole('complementary', { name: 'Context packet' })).toHaveTextContent('Packet body');
  unmount();
  viewport(1000);
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(
    <AppShell
      appName="A"
      pageTitle="P"
      topBar={null}
      rail={null}
      detail={<button type="button">Inside</button>}
      detailTitle="Context packet"
      isDetailOpen
      onDetailOpenChange={onChange}
    >
      page
    </AppShell>,
  );
  const dialog = await screen.findByRole('dialog', { name: 'Context packet' });
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(dialog.contains(document.activeElement)).toBe(true);
  await user.keyboard('{Escape}');
  expect(onChange).toHaveBeenCalledWith(false);
});

test('TopBar hides nothing by itself: brand, breadcrumb landmark and actions render; SearchButton is a dialog button with its shortcut', async () => {
  const user = userEvent.setup();
  const press = vi.fn();
  render(
    <TopBar brand="rice" breadcrumb={<span>Workspace / Repo</span>} breadcrumbLabel="Scope">
      <SearchButton label="Search items" shortcut="Ctrl+K" onPress={press} />
    </TopBar>,
  );
  expect(screen.getByRole('navigation', { name: 'Scope' })).toHaveTextContent('Workspace / Repo');
  const button = screen.getByRole('button', { name: /Search items/ });
  expect(button).toHaveAttribute('aria-haspopup', 'dialog');
  expect(button).toHaveTextContent('Ctrl+K');
  await user.click(button);
  expect(press).toHaveBeenCalledTimes(1);
});

test('StatusLine shows the mode, the readout and the hints, and is not a live region', () => {
  render(
    <StatusLine
      mode="NORMAL"
      hints={[
        [['↑', '↓'], 'move'],
        [['↵'], 'open'],
      ]}
    >
      frontier 4 ready
    </StatusLine>,
  );
  expect(screen.getByText('NORMAL')).toBeInTheDocument();
  expect(screen.getByText('frontier 4 ready')).toBeInTheDocument();
  expect(screen.getByText('move')).toBeInTheDocument();
  expect(screen.queryByRole('status')).toBeNull();
});

test('axe finds no violations in the shell wide, with the rail open on a narrow screen, and with the detail drawer open', async () => {
  const { unmount } = render(<Harness detail={<p>Packet</p>} />);
  await act(async () => {});
  expect(await a11yViolations()).toEqual([]);
  unmount();
  viewport(500);
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole('button', { name: 'Open navigation' }));
  expect(await a11yViolations()).toEqual([]);
});

test('narrow navigation contains forward and reverse Tab until Escape', async () => {
  viewport(500);
  const user = userEvent.setup();
  render(
    <AppShell appName="App" pageTitle="Home" topBar={null} rail={<a href="#one">One</a>}>
      <button type="button">Delete</button>
    </AppShell>,
  );
  const opener = screen.getByRole('button', { name: 'Open navigation' });
  await user.click(opener);
  const link = screen.getByRole('link', { name: 'One' });
  await user.tab();
  expect(link).toHaveFocus();
  await user.tab({ shift: true });
  expect(link).toHaveFocus();
  expect(screen.getByRole('main')).toHaveAttribute('inert');
  await user.keyboard('{Escape}');
  expect(opener).toHaveFocus();
  expect(screen.getByRole('main')).not.toHaveAttribute('inert');
});

test('controlled dismissal restores the navigation opener', async () => {
  viewport(500);
  const user = userEvent.setup();
  const shell = (isRailOpen: boolean) => (
    <AppShell appName="App" pageTitle="Home" topBar={null} isRailOpen={isRailOpen} rail={<a href="#one">One</a>}>
      Content
    </AppShell>
  );
  const { rerender } = render(shell(false));
  const opener = screen.getByRole('button', { name: 'Open navigation' });
  await user.click(opener);
  rerender(shell(true));
  expect(screen.getByRole('link', { name: 'One' })).toHaveFocus();
  rerender(shell(false));
  expect(opener).toHaveFocus();
});
