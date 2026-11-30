import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useId } from 'react';

// Card is a framed surface on the tokens for a block of related content. With a title it is a region named by its
// heading (a section labelled by the title), so a screen reader can list and jump to it; without one it is plain
// layout. Actions sit at the end of the header row, the footer under the body.

const s = stylex.create({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: t.sp5,
    minWidth: 0,
    padding: t.sp6,
    borderRadius: t.rLg,
    backgroundColor: t.surface,
    color: t.fg,
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.border}`,
  },
  dense: { padding: t.sp4, gap: t.sp3 },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: t.sp4, flexWrap: 'wrap', minWidth: 0 },
  titles: { display: 'grid', gap: t.sp2, minWidth: 0, flex: 1 },
  title: { margin: 0, fontSize: t.fs3, fontWeight: t.fwEmph, lineHeight: t.lhSnug, overflowWrap: 'anywhere' },
  description: { margin: 0, fontSize: t.fs1, color: t.fg3, overflowWrap: 'anywhere' },
  actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp3 },
  body: { minWidth: 0, overflowWrap: 'anywhere' },
  footer: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: t.sp3,
    paddingBlockStart: t.sp4,
    borderBlockStartWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockStartColor: t.border,
  },
});

export type CardProps = {
  /** The heading; when given the card is a region named by it. */
  title?: ReactNode;
  /** Heading level of the title. Defaults to 3. */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  description?: ReactNode;
  /** Buttons or links at the end of the header row. */
  actions?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  /** Tighter padding for cards in a grid. */
  dense?: boolean;
};

export function Card({ title, level = 3, description, actions, footer, children, dense }: CardProps) {
  const titleId = useId();
  const Heading = `h${level}` as const;
  const titled = title !== undefined && title !== null;
  const header =
    titled || description || actions ? (
      <div {...stylex.props(s.header)}>
        <div {...stylex.props(s.titles)}>
          {titled ? (
            <Heading id={titleId} {...stylex.props(s.title)}>
              {title}
            </Heading>
          ) : null}
          {description ? <p {...stylex.props(s.description)}>{description}</p> : null}
        </div>
        {actions ? <div {...stylex.props(s.actions)}>{actions}</div> : null}
      </div>
    ) : null;
  const content = (
    <>
      {header}
      {children !== undefined && children !== null ? <div {...stylex.props(s.body)}>{children}</div> : null}
      {footer ? <div {...stylex.props(s.footer)}>{footer}</div> : null}
    </>
  );
  return titled ? (
    <section aria-labelledby={titleId} {...stylex.props(s.card, dense && s.dense)}>
      {content}
    </section>
  ) : (
    <div {...stylex.props(s.card, dense && s.dense)}>{content}</div>
  );
}
