import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import type { ToastTone } from './toast';

// Notice is the inline counterpart of a toast: a message that stays in the page next to the thing it is about (a
// form, a table, a screen). Danger is an alert (announced at once); the other tones are a status (announced politely)
// or, with `live={false}`, plain content for a message that is already on screen at load. The tone is a glyph and the
// product's title, never a color alone.

const s = stylex.create({
  notice: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: t.sp5,
    padding: t.sp5,
    borderRadius: t.rMd,
    backgroundColor: t.surface,
    color: t.fg,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    borderInlineStartWidth: '4px',
    borderInlineStartStyle: 'solid',
  },
  info: { backgroundColor: t.infoSoft, borderInlineStartColor: t.info },
  success: { backgroundColor: t.successSoft, borderInlineStartColor: t.success },
  warn: { backgroundColor: t.warnSoft, borderInlineStartColor: t.warn },
  danger: { backgroundColor: t.dangerSoft, borderInlineStartColor: t.danger },
  glyph: { flexShrink: 0, lineHeight: t.lhSnug },
  glyphInfo: { color: t.info },
  glyphSuccess: { color: t.success },
  glyphWarn: { color: t.warn },
  glyphDanger: { color: t.danger },
  body: { display: 'grid', gap: t.sp2, minWidth: 0, flex: 1 },
  title: { fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  text: { color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: t.sp3, marginBlockStart: t.sp2 },
});

export type NoticeProps = {
  title: string;
  tone?: ToastTone;
  children?: ReactNode;
  /** Buttons or links after the message. */
  actions?: ReactNode;
  /** False renders plain content with no live region. Defaults to true. */
  live?: boolean;
};

const toneGlyphStyle = {
  info: s.glyphInfo,
  success: s.glyphSuccess,
  warn: s.glyphWarn,
  danger: s.glyphDanger,
} as const;

export function Notice({ title, tone = 'info', children, actions, live = true }: NoticeProps) {
  const role = !live ? undefined : tone === 'danger' ? 'alert' : 'status';
  return (
    <div role={role} data-tone={tone} {...stylex.props(s.notice, s[tone])}>
      <span aria-hidden="true" data-glyph={toneGlyph[tone].shape} {...stylex.props(s.glyph, toneGlyphStyle[tone])}>
        {toneGlyph[tone].glyph}
      </span>
      <div {...stylex.props(s.body)}>
        <span {...stylex.props(s.title)}>{title}</span>
        {children ? <div {...stylex.props(s.text)}>{children}</div> : null}
        {actions ? <div {...stylex.props(s.actions)}>{actions}</div> : null}
      </div>
    </div>
  );
}
