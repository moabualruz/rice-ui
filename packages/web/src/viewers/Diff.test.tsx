import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Diff } from './Diff';
import type { Highlighter } from './parts';

const PATCH = `--- a/src/a.ts
+++ b/src/a.ts
@@ -1,5 +1,6 @@
 one
-two
+TWO
+two and a half
 three
 four
 five
@@ -20,3 +20,3 @@
 twenty
-twenty one
+twenty-one
 twenty two
`;

const rows = () => screen.getAllByRole('row').filter((r) => r.hasAttribute('data-nav') && !r.hasAttribute('data-hunk'));

test('a line is a row named by what happened to it, so added and removed are told in words and not only by color or marker', () => {
  render(<Diff label="Changes to a.ts" patch={PATCH} />);
  expect(screen.getByRole('grid', { name: 'Changes to a.ts' })).toBeInTheDocument();
  expect(rows().map((r) => r.getAttribute('aria-label'))).toEqual([
    'Unchanged line 1: one',
    'Removed line 2: two',
    'Added line 2: TWO',
    'Added line 3: two and a half',
    'Unchanged line 4: three',
    'Unchanged line 5: four',
    'Unchanged line 6: five',
    'Unchanged line 20: twenty',
    'Removed line 21: twenty one',
    'Added line 21: twenty-one',
    'Unchanged line 22: twenty two',
  ]);
  expect(within(screen.getByRole('toolbar')).getByText('3 added, 2 removed')).toBeInTheDocument();
});

test('each hunk is a named group with a heading, and the file has one', () => {
  render(<Diff label="Changes" patch={PATCH} />);
  expect(screen.getAllByRole('rowgroup').map((g) => g.getAttribute('aria-label'))).toEqual(['Change 1 of 2: @@ -1,5 +1,6 @@', 'Change 2 of 2: @@ -20,3 +20,3 @@']);
  expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('File b/src/a.ts');
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(2);
});

test('before and after text work, and a product replaces the words', () => {
  render(<Diff label="Config" before={'a\nb\nc\n'} after={'a\nB\nc\n'} labels={{ removedLine: (n) => `Retiree ${n}`, addedLine: (n) => `Ajoutee ${n}` }} />);
  expect(rows().map((r) => r.getAttribute('aria-label'))).toContain('Retiree 2: b');
  expect(rows().map((r) => r.getAttribute('aria-label'))).toContain('Ajoutee 2: B');
});

test('split mode puts a removed line beside the line that replaced it; the toggle reports the change', async () => {
  const onModeChange = vi.fn();
  render(<Diff label="Changes" patch={PATCH} onModeChange={onModeChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'Split' }));
  expect(onModeChange).toHaveBeenCalledWith('split');
  const replaced = rows().find((r) => r.getAttribute('aria-label')?.startsWith('Removed line 2'));
  expect(replaced?.getAttribute('aria-label')).toBe('Removed line 2: two. Added line 2: TWO');
  expect(screen.getByRole('button', { name: 'Split' })).toHaveAttribute('aria-pressed', 'true');
});

test('the per hunk controls slot receives the file and the hunk; the viewer never applies anything', async () => {
  const seen: string[] = [];
  render(
    <Diff
      label="Changes"
      patch={PATCH}
      renderHunkControls={({ file, hunk }) => (
        <button type="button" onClick={() => seen.push(`${file.newName}#${hunk.index}`)}>
          {`Freeze ${hunk.index + 1}`}
        </button>
      )}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Freeze 2' }));
  expect(seen).toEqual(['b/src/a.ts#1']);
});

test('arrow keys, Home, End and the bracket keys move between rows and changes; Enter selects the anchor', async () => {
  const user = userEvent.setup();
  const onAnchor = vi.fn();
  render(<Diff label="Changes" patch={PATCH} onAnchor={onAnchor} />);
  const grid = screen.getByRole('grid');
  const tabStops = () => grid.querySelectorAll('[data-nav][tabindex="0"]');
  expect(tabStops()).toHaveLength(1);
  (tabStops()[0] as HTMLElement).focus();
  await user.keyboard('{ArrowDown}');
  expect(document.activeElement).toHaveAttribute('aria-label', 'Unchanged line 1: one');
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(document.activeElement).toHaveAttribute('aria-label', 'Added line 2: TWO');
  await user.keyboard('{Enter}');
  expect(onAnchor).toHaveBeenCalledWith('diff-f0-R2');
  expect(tabStops()).toHaveLength(1);
  await user.keyboard(']');
  expect(document.activeElement).toHaveAttribute('data-hunk');
  expect(document.activeElement?.textContent).toContain('Change 2 of 2');
  await user.keyboard('[[');
  expect(document.activeElement?.textContent).toContain('Change 1 of 2');
  await user.keyboard('{End}');
  expect(document.activeElement).toHaveAttribute('aria-label', 'Unchanged line 22: twenty two');
  await user.keyboard('{Home}');
  expect(document.activeElement).toHaveAttribute('data-hunk');
  await user.keyboard('{PageDown}');
  expect(document.activeElement).toHaveAttribute('aria-label', 'Removed line 21: twenty one');
  await user.keyboard('{PageUp}');
  expect(document.activeElement).toHaveAttribute('data-hunk');
});

test('the toolbar buttons step through the changes', async () => {
  const user = userEvent.setup();
  render(<Diff label="Changes" patch={PATCH} />);
  await user.click(screen.getByRole('button', { name: 'Next change' }));
  expect(document.activeElement?.textContent).toContain('Change 2 of 2');
  await user.click(screen.getByRole('button', { name: 'Previous change' }));
  expect(document.activeElement?.textContent).toContain('Change 1 of 2');
});

test('the selected anchor is marked and a click on a line number reports it', async () => {
  const onAnchor = vi.fn();
  render(<Diff label="Changes" patch={PATCH} anchor="diff-f0-R3" onAnchor={onAnchor} />);
  expect(document.getElementById('diff-f0-R3')).toHaveAttribute('aria-current', 'location');
  fireEvent.click(document.getElementById('diff-f0-R4')?.querySelector('[role="gridcell"]') as HTMLElement);
  expect(onAnchor).toHaveBeenCalledWith('diff-f0-R4');
});

test('no changes and an invalid patch are said in words', () => {
  const { rerender } = render(<Diff label="Changes" before="same" after="same" />);
  expect(screen.getByRole('status')).toHaveTextContent('No changes');
  rerender(<Diff label="Changes" patch="this is not a patch" />);
  expect(screen.getByRole('alert')).toHaveTextContent('This change cannot be shown (invalid-patch)');
  rerender(<Diff label="Changes" patch={PATCH} maxChars={20} />);
  expect(screen.getByRole('alert')).toHaveTextContent('input-too-large');
});

test('hostile text is shown as text; control and bidi characters become visible markers; a giant line is cut with its count', () => {
  const giant = 'x'.repeat(5000);
  const after = ['<img src=x onerror="alert(1)">', '<script>alert(1)</script>', 'evil\u202egnp.exe', 'nul\u0000byte', giant].join('\n');
  const { container } = render(<Diff label="Hostile" before={'ok\n'} after={after} maxLineChars={200} />);
  expect(container.querySelector('img, script')).toBeNull();
  const text = container.textContent ?? '';
  expect(text).toContain('<img src=x onerror="alert(1)">');
  expect(text).toContain('evil<U+202E>gnp.exe');
  expect(text).toContain('nul<U+0000>byte');
  expect(text).toContain('4800 more characters not shown');
  expect(text.includes('\u202e')).toBe(false);
  expect(screen.getAllByRole('row').every((r) => (r.getAttribute('aria-label') ?? '').length < 400)).toBe(true);
});

test('rendering is bounded: lines past maxLines wait behind a Show more button', async () => {
  const before = Array.from({ length: 60 }, (_, i) => `l${i}`).join('\n');
  const after = Array.from({ length: 60 }, (_, i) => `m${i}`).join('\n');
  render(<Diff label="Big" before={before} after={after} maxLines={50} />);
  expect(rows()).toHaveLength(50);
  await userEvent.click(screen.getByRole('button', { name: /Show \d+ more lines/ }));
  expect(rows()).toHaveLength(100);
  await userEvent.click(screen.getByRole('button', { name: /Show \d+ more lines/ }));
  expect(rows()).toHaveLength(122);
  expect(screen.queryByRole('button', { name: /more lines/ })).toBeNull();
});

test('a highlighter colors tokens by kind, asynchronously, and a failing one leaves the code plain', async () => {
  const highlight: Highlighter = async (lines) => lines.map((text) => [{ text: text.slice(0, 3), kind: 'keyword' }, { text: text.slice(3) }]);
  const { container, rerender } = render(<Diff label="Code" before={'const a = 1\n'} after={'const b = 2\n'} language="typescript" highlight={highlight} />);
  await vi.waitFor(() => expect(within(screen.getByRole('grid')).getAllByText('con').length).toBeGreaterThan(0));
  expect(container.querySelector('[aria-label="Added line 1: const b = 2"]')).not.toBeNull();
  rerender(<Diff label="Code" before={'const a = 1\n'} after={'const b = 2\n'} language="typescript" highlight={async () => Promise.reject(new Error('no grammar'))} />);
  await vi.waitFor(() => expect(screen.getByText('const b = 2')).toBeInTheDocument());
});

test('axe finds no violations in either layout', async () => {
  const { container } = render(<Diff label="Changes" patch={PATCH} anchor="diff-f0-R2" renderHunkControls={() => <button type="button">Approve</button>} />);
  expect(await a11yViolations()).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: 'Split' }));
  expect(await a11yViolations()).toEqual([]);
  expect(container).toBeTruthy();
});
