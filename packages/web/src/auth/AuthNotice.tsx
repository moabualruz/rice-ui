import type { AuthNoticeProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import * as stylex from '@stylexjs/stylex';

import { AuthActions, AuthForm, toneOf } from './shared';

// AuthNotice is a page of plain text with actions (docs/auth.md): Keycloak info, error, terms, verify email, logout
// confirm, page expired, identity provider link, delete confirm, OAuth grant and the WebAuthn prompts, or an app's
// sign-in result. Paragraphs keep their line breaks, the list sits under them, `children` between the text and the
// actions. With a formAction the actions with a name post as submit buttons. A tone adds a glyph and an edge, never a
// color alone. Nothing is rendered as markup.

const s = stylex.create({
  body: { display: 'flex', alignItems: 'flex-start', gap: t.sp5, minWidth: 0, color: t.fg },
  toned: { padding: t.sp5, borderRadius: t.rMd, backgroundColor: t.surface, borderInlineStartWidth: '4px', borderInlineStartStyle: 'solid' },
  success: { borderInlineStartColor: t.success },
  info: { borderInlineStartColor: t.info },
  warn: { borderInlineStartColor: t.warn },
  danger: { borderInlineStartColor: t.danger },
  glyph: { flexShrink: 0, lineHeight: t.lhBody },
  text: { display: 'grid', gap: t.sp4, minWidth: 0, flex: 1 },
  paragraph: { margin: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere', lineHeight: t.lhBody },
  list: { margin: 0, paddingInlineStart: t.sp7, display: 'grid', gap: t.sp2, overflowWrap: 'anywhere' },
  page: { display: 'grid', gap: t.sp6, minWidth: 0 },
});

export type { AuthNoticeProps } from '@moabualruz/rice-ui-core/contracts';

export function AuthNotice({ tone, paragraphs, items, actions, children, formAction, hiddenFields, testID }: AuthNoticeProps) {
  const kitTone = tone ? toneOf(tone) : undefined;
  const text = (
    <div data-tone={kitTone} {...stylex.props(s.body, kitTone && s.toned, kitTone && s[kitTone])}>
      {kitTone ? (
        <span aria-hidden="true" data-glyph={toneGlyph[kitTone].shape} {...stylex.props(s.glyph)}>
          {toneGlyph[kitTone].glyph}
        </span>
      ) : null}
      <div {...stylex.props(s.text)}>
        {paragraphs.map((paragraph, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the paragraphs are a fixed list from props; their order is their identity
          <p key={index} {...stylex.props(s.paragraph)}>
            {paragraph}
          </p>
        ))}
        {items?.length ? (
          <ul {...stylex.props(s.list)}>
            {items.map((item, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the items are a fixed list from props; their order is their identity
              <li key={index}>{item}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
  if (formAction !== undefined)
    return (
      <AuthForm formAction={formAction} hiddenFields={hiddenFields} submit={null} actions={actions} testID={testID}>
        {text}
        {children}
      </AuthForm>
    );
  return (
    <div data-testid={testID} {...stylex.props(s.page)}>
      {text}
      {children}
      <AuthActions actions={actions} />
    </div>
  );
}
