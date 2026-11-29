import { safeUrl } from '@moabualruz/rice-ui-core';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Lexer, type Token, type Tokens } from 'marked';
import { Fragment, type ReactNode, useMemo } from 'react';

// Markdown renders GitHub-flavored Markdown as React elements: the marked lexer (MIT) turns the text into tokens and
// this file turns each token into an element on the kit tokens. Nothing is set as HTML: raw HTML in the source is shown
// as its text, links and images keep only relative, http, https and mailto URLs (core safeUrl), and an image with an
// unsafe source shows its alternative text. Headings start one level below the page heading by default, so content
// never adds a second page title. Task list boxes are shown as read-only checkboxes.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp4, minWidth: 0, color: t.fg, lineHeight: t.lhBody, overflowWrap: 'anywhere' },
  heading: { margin: 0, lineHeight: t.lhSnug, fontWeight: t.fwEmph, color: t.fg },
  h1: { fontSize: t.fs5 },
  h2: { fontSize: t.fs4 },
  h3: { fontSize: t.fs3 },
  h4: { fontSize: t.fs2 },
  p: { margin: 0 },
  list: { margin: 0, paddingInlineStart: t.sp8, display: 'grid', gap: t.sp2 },
  // Set explicitly: a host stylesheet with a reset (Tailwind preflight) removes the browser's list markers.
  bullets: { listStyleType: 'disc' },
  numbers: { listStyleType: 'decimal' },
  task: { listStyleType: 'none', marginInlineStart: `calc(-1 * ${t.sp6})` },
  box: { marginInlineEnd: t.sp3, accentColor: t.accent },
  quote: { margin: 0, paddingInlineStart: t.sp5, borderInlineStartWidth: '3px', borderInlineStartStyle: 'solid', borderInlineStartColor: t.borderStrong, color: t.fg2 },
  pre: { margin: 0, padding: t.sp5, borderRadius: t.rMd, backgroundColor: t.surfaceSunk, overflowX: 'auto', fontFamily: t.fontMono, fontSize: t.fs1, lineHeight: t.lhSnug },
  code: { fontFamily: t.fontMono, fontSize: '0.93em', paddingInline: t.sp1, borderRadius: t.rXs, backgroundColor: t.surfaceSunk },
  // Block padding makes an inline link a 24 px tall pointer target without moving the lines around it.
  link: { color: t.accentText, textDecorationLine: 'underline', textUnderlineOffset: '2px', paddingBlock: '4px' },
  img: { maxWidth: '100%', height: 'auto', borderRadius: t.rSm },
  hr: { width: '100%', borderWidth: 0, borderBlockStartWidth: '1px', borderBlockStartStyle: 'solid', borderBlockStartColor: t.border, margin: 0 },
  tableWrap: { overflowX: 'auto', minWidth: 0 },
  table: { borderCollapse: 'collapse', minWidth: '100%' },
  cell: { paddingBlock: t.sp2, paddingInline: t.sp4, borderBlockEndWidth: '1px', borderBlockEndStyle: 'solid', borderBlockEndColor: t.border, textAlign: 'start' },
  th: { fontWeight: t.fwEmph, borderBlockEndColor: t.borderStrong },
  center: { textAlign: 'center' },
  end: { textAlign: 'end' },
  del: { color: t.fg3 },
});

export type MarkdownProps = {
  /** The Markdown text. */
  children: string;
  /** Levels added to each heading: 1 renders `#` as h2 (the default), 0 renders it as h1. Levels stop at h6. */
  headingOffset?: number;
  /** URL protocols links and images may use; relative URLs are always kept. Defaults to http, https and mailto. */
  protocols?: readonly string[];
  /** An accessible name for the rendered content when it stands alone as a region. */
  label?: string;
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

// marked keeps entity text as written; decode the common named ones and the numeric forms, so `&amp;` reads as `&`.
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? match;
    const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    // convention-ok: comparison operators, not JSX text
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

type Context = { offset: number; protocols?: readonly string[] };

// The plain words of a token tree, for the accessible name of a task box.
function plainText(tokens: Token[] | undefined): string {
  return (tokens ?? [])
    .map((token) => ('tokens' in token && token.tokens ? plainText(token.tokens) : token.type === 'checkbox' ? '' : 'text' in token ? decodeEntities(String(token.text)) : ''))
    .join('')
    .trim();
}

function inline(tokens: Token[] | undefined, c: Context): ReactNode[] {
  return (tokens ?? []).map((token, i) => {
    const key = `${token.type}-${i}`;
    switch (token.type) {
      case 'strong':
        return <strong key={key}>{inline(token.tokens, c)}</strong>;
      case 'em':
        return <em key={key}>{inline(token.tokens, c)}</em>;
      case 'del':
        return (
          <del key={key} {...stylex.props(s.del)}>
            {inline(token.tokens, c)}
          </del>
        );
      case 'codespan':
        return (
          <code key={key} {...stylex.props(s.code)}>
            {token.text}
          </code>
        );
      case 'br':
        return <br key={key} />;
      case 'link': {
        const href = safeUrl(token.href, c.protocols);
        const content = inline(token.tokens, c);
        return href ? (
          <a key={key} href={href} title={token.title ?? undefined} rel="noreferrer noopener" {...stylex.props(s.link)}>
            {content}
          </a>
        ) : (
          <span key={key}>{content}</span>
        );
      }
      case 'image': {
        const src = safeUrl(token.href, c.protocols);
        return src ? (
          <img key={key} src={src} alt={decodeEntities(token.text)} title={token.title ?? undefined} {...stylex.props(s.img)} />
        ) : (
          <span key={key}>{decodeEntities(token.text)}</span>
        );
      }
      case 'checkbox':
        return null;
      case 'text':
        return 'tokens' in token && token.tokens ? <span key={key}>{inline(token.tokens, c)}</span> : decodeEntities(token.text);
      default:
        // escape, html and anything a later marked adds: its text, never its markup.
        return 'text' in token ? decodeEntities(String(token.text)) : null;
    }
  });
}

const headingStyle = [s.h1, s.h2, s.h3, s.h4, s.h4, s.h4] as const;

function blocks(tokens: Token[], c: Context): ReactNode[] {
  return tokens.map((token, i) => {
    const key = `${token.type}-${i}`;
    switch (token.type) {
      case 'heading': {
        const level = Math.min(6, Math.max(1, (token as Tokens.Heading).depth + c.offset));
        const Tag = `h${level}` as 'h1';
        return (
          <Tag key={key} {...stylex.props(s.heading, headingStyle[level - 1])}>
            {inline(token.tokens, c)}
          </Tag>
        );
      }
      case 'paragraph':
        return (
          <p key={key} {...stylex.props(s.p)}>
            {inline(token.tokens, c)}
          </p>
        );
      case 'blockquote':
        return (
          <blockquote key={key} {...stylex.props(s.quote)}>
            {blocks((token as Tokens.Blockquote).tokens, c)}
          </blockquote>
        );
      case 'code': {
        const code = token as Tokens.Code;
        return (
          <pre key={key} data-language={code.lang || undefined} {...stylex.props(s.pre)}>
            <code>{code.text}</code>
          </pre>
        );
      }
      case 'list': {
        const list = token as Tokens.List;
        const items = list.items.map((item, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional and never reordered
          <li key={`item-${n}`} {...stylex.props(item.task && s.task)}>
            {item.task ? (
              <input
                type="checkbox"
                checked={Boolean(item.checked)}
                readOnly
                disabled
                aria-label={plainText(item.tokens.filter((part) => part.type !== 'list'))}
                {...stylex.props(s.box)}
              />
            ) : null}
            {item.loose
              ? blocks(item.tokens, c)
              : // A tight item holds inline text and may hold block children (a nested list): text inline, blocks as blocks.
                item.tokens.map((part, p) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional and never reordered
                  <Fragment key={`part-${p}`}>
                    {part.type === 'text' || part.type === 'checkbox' ? inline('tokens' in part && part.tokens ? part.tokens : [part], c) : blocks([part], c)}
                  </Fragment>
                ))}
          </li>
        ));
        return list.ordered ? (
          <ol key={key} start={typeof list.start === 'number' && list.start !== 1 ? list.start : undefined} {...stylex.props(s.list, s.numbers)}>
            {items}
          </ol>
        ) : (
          <ul key={key} {...stylex.props(s.list, s.bullets)}>
            {items}
          </ul>
        );
      }
      case 'table': {
        const table = token as Tokens.Table;
        const align = (a: Tokens.TableCell['align']) => (a === 'center' ? s.center : a === 'right' ? s.end : null);
        return (
          <div key={key} {...stylex.props(s.tableWrap)}>
            <table {...stylex.props(s.table)}>
              <thead>
                <tr>
                  {table.header.map((cell, n) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional and never reordered
                    <th key={`h-${n}`} scope="col" {...stylex.props(s.cell, s.th, align(cell.align))}>
                      {inline(cell.tokens, c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, r) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional and never reordered
                  <tr key={`r-${r}`}>
                    {row.map((cell, n) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional and never reordered
                      <td key={`c-${n}`} {...stylex.props(s.cell, align(cell.align))}>
                        {inline(cell.tokens, c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      case 'hr':
        return <hr key={key} {...stylex.props(s.hr)} />;
      case 'space':
      case 'def':
        return null;
      case 'html':
        return (
          <p key={key} {...stylex.props(s.p)}>
            {token.text}
          </p>
        );
      default:
        return 'tokens' in token && token.tokens ? (
          <p key={key} {...stylex.props(s.p)}>
            {inline(token.tokens, c)}
          </p>
        ) : 'text' in token ? (
          <p key={key} {...stylex.props(s.p)}>
            {decodeEntities(String(token.text))}
          </p>
        ) : null;
    }
  });
}

export function Markdown({ children, headingOffset = 1, protocols, label }: MarkdownProps) {
  const tokens = useMemo(() => Lexer.lex(children, { gfm: true }), [children]);
  const content = blocks(tokens, { offset: headingOffset, protocols });
  return label ? (
    <section aria-label={label} {...stylex.props(s.root)}>
      {content}
    </section>
  ) : (
    <div {...stylex.props(s.root)}>{content}</div>
  );
}
