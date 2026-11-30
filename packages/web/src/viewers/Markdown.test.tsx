import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { decodeEntities, Markdown } from './Markdown';

test('headings start below the page heading, lists, emphasis, code and quotes render as elements', () => {
  const { container } = render(
    <Markdown>
      {'# Title\n\n## Sub\n\nSome **bold**, *em*, ~~old~~ and `a<b>` &amp; more.\n\n> quoted\n\n1. one\n2. two\n\n3. three\n\n---\n\n```json\n{"a":1}\n```\n\nline  \nbreak'}
    </Markdown>,
  );
  expect(screen.getByRole('heading', { level: 2, name: 'Title' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 3, name: 'Sub' })).toBeInTheDocument();
  expect(container.querySelector('strong')).toHaveTextContent('bold');
  expect(container.querySelector('em')).toHaveTextContent('em');
  expect(container.querySelector('del')).toHaveTextContent('old');
  expect(container.querySelector('code')).toHaveTextContent('a<b>');
  expect(screen.getByText(/& more\./)).toBeInTheDocument();
  expect(container.querySelector('blockquote')).toHaveTextContent('quoted');
  expect(screen.getAllByRole('listitem').map((li) => li.textContent?.trim())).toEqual(['one', 'two', 'three']);
  expect(container.querySelector('hr')).not.toBeNull();
  expect(container.querySelector('pre')).toHaveAttribute('data-language', 'json');
  expect(container.querySelector('pre code')).toHaveTextContent('{"a":1}');
  expect(container.querySelector('br')).not.toBeNull();
});

test('heading offset 0 keeps the source levels and levels stop at h6; an ordered list keeps its start', () => {
  const { container } = render(<Markdown headingOffset={0}>{'# One\n\n###### Six\n\n4. four\n5. five'}</Markdown>);
  expect(screen.getByRole('heading', { level: 1, name: 'One' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 6, name: 'Six' })).toBeInTheDocument();
  expect(container.querySelector('ol')).toHaveAttribute('start', '4');
});

test('safe links and images render; script and data URLs become text; raw HTML is shown as text', () => {
  const { container } = render(
    <Markdown>
      {'[ok](https://example.com "Home") [rel](/docs) [bad](javascript:alert(1)) ![pic](/a.png) ![x](data:image/png;base64,AA)\n\n<div onclick="x">raw</div>\n\nInline <b>tag</b>.'}
    </Markdown>,
  );
  expect(screen.getByRole('link', { name: 'ok' })).toHaveAttribute('href', 'https://example.com');
  expect(screen.getByRole('link', { name: 'ok' })).toHaveAttribute('rel', 'noreferrer noopener');
  expect(screen.getByRole('link', { name: 'rel' })).toHaveAttribute('href', '/docs');
  expect(screen.queryByRole('link', { name: 'bad' })).toBeNull();
  expect(screen.getByText('bad')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'pic' })).toHaveAttribute('src', '/a.png');
  expect(container.querySelectorAll('img')).toHaveLength(1);
  expect(screen.getByText('<div onclick="x">raw</div>')).toBeInTheDocument();
  expect(container.querySelector('b')).toBeNull();
  expect(container.innerHTML).not.toContain('javascript:');
});

test('a product can allow another protocol', () => {
  render(<Markdown protocols={['ftp:']}>{'[file](ftp://example.com/f) [web](https://example.com)'}</Markdown>);
  expect(screen.getByRole('link', { name: 'file' })).toHaveAttribute('href', 'ftp://example.com/f');
  expect(screen.queryByRole('link', { name: 'web' })).toBeNull();
});

test('tables keep headers with column scope and alignment; task items are read-only checkboxes', () => {
  render(<Markdown>{'| a | b | c |\n|:-|:-:|-:|\n| 1 | 2 | 3 |\n\n- [x] done\n- [ ] open\n\n- loose\n\n- items'}</Markdown>);
  const table = screen.getByRole('table');
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent),
  ).toEqual(['a', 'b', 'c']);
  expect(within(table).getAllByRole('columnheader')[0]).toHaveAttribute('scope', 'col');
  expect(
    within(table)
      .getAllByRole('cell')
      .map((cell) => cell.textContent),
  ).toEqual(['1', '2', '3']);
  const boxes = screen.getAllByRole('checkbox');
  expect(boxes).toHaveLength(2);
  expect(boxes[0]).toBeChecked();
  expect(boxes[1]).not.toBeChecked();
  expect(boxes[0]).toBeDisabled();
  expect(screen.getByRole('checkbox', { name: 'done' })).toBe(boxes[0]);
  expect(screen.getByText('loose').tagName).toBe('P');
});

test('a label makes a named region; empty text renders nothing', () => {
  const { container, rerender } = render(<Markdown label="Release notes">{'Hello'}</Markdown>);
  expect(screen.getByRole('region', { name: 'Release notes' })).toHaveTextContent('Hello');
  rerender(<Markdown>{''}</Markdown>);
  expect(container.textContent).toBe('');
});

test('entities decode: named, decimal and hex; unknown and out of range stay as written', () => {
  expect(decodeEntities('&amp; &LT; &gt; &quot; &apos; &#65; &#x42; &bogus; &#0; &#x110000;')).toBe('& < > " \' A B &bogus; &#0; &#x110000;');
});

test('axe finds no violations', async () => {
  render(<Markdown label="Notes">{'# T\n\nText with [a link](https://example.com).\n\n| a | b |\n|-|-|\n| 1 | 2 |\n\n- [x] done'}</Markdown>);
  expect(await a11yViolations()).toEqual([]);
});

test('a tight list keeps its nested lists, their structure and their text', () => {
  const { container } = render(<Markdown>{'- fruit\n  - apple\n  - pear\n- veg\n  1. leek\n- [x] done\n  - sub'}</Markdown>);
  const outer = container.querySelector('ul') as HTMLElement;
  const items = [...outer.children];
  expect(items).toHaveLength(3);
  expect(items[0].querySelector('ul')?.textContent).toBe('applepear');
  expect([...(items[0].querySelector('ul')?.children ?? [])].map((li) => li.textContent)).toEqual(['apple', 'pear']);
  expect(items[1].querySelector('ol li')?.textContent).toBe('leek');
  expect(items[0].firstChild?.textContent).toBe('fruit');
  expect(screen.getByRole('checkbox', { name: 'done' })).toBeChecked();
  expect(items[2].querySelector('ul li')?.textContent).toBe('sub');
});
