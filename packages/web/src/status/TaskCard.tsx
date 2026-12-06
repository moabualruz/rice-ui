import { defaultTaskCardLabels, type TaskAction, type TaskCardProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { presentControlStatus } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { InlineStatus } from './InlineStatus';

// TaskCard names a piece of work, says its status in words (InlineStatus) with a tone glyph, who owns it and when it is
// due, and offers its actions. An action the person may not take, or one a pending, unknown or offline status blocks,
// is disabled with the reason as visible text and in its name; inspect actions stay available.

export type { TaskAction, TaskActionPermission, TaskCardLabels, TaskCardProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultTaskCardLabels };

const s = stylex.create({
  card: {
    display: 'grid',
    gap: t.sp5,
    minWidth: 0,
    padding: t.sp7,
    borderRadius: t.rLg,
    backgroundColor: t.surface,
    color: t.fg,
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.border}`,
  },
  compact: { gap: t.sp4, padding: t.sp5, borderRadius: t.rMd },
  heading: { display: 'flex', alignItems: 'flex-start', gap: t.sp5, minWidth: 0 },
  glyph: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: '40px',
    height: '40px',
    borderRadius: t.rPill,
    backgroundColor: t.surface2,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    color: t.fg2,
  },
  glyphSuccess: { backgroundColor: t.successSoft, boxShadow: `inset 0 0 0 1px ${t.success}`, color: t.success },
  glyphInfo: { backgroundColor: t.infoSoft, boxShadow: `inset 0 0 0 1px ${t.info}`, color: t.info },
  glyphWarn: { backgroundColor: t.warnSoft, boxShadow: `inset 0 0 0 1px ${t.warn}`, color: t.warn },
  glyphDanger: { backgroundColor: t.dangerSoft, boxShadow: `inset 0 0 0 1px ${t.danger}`, color: t.danger },
  glyphStale: { backgroundColor: t.staleBg, boxShadow: `inset 0 0 0 1px ${t.staleBorder}`, color: t.staleFg },
  glyphPartial: { backgroundColor: t.partialBg, boxShadow: `inset 0 0 0 1px ${t.partialBorder}`, color: t.partialFg },
  glyphUnknown: { backgroundColor: t.unknownBg, boxShadow: `inset 0 0 0 1px ${t.unknownBorder}`, color: t.unknownFg },
  identity: { display: 'grid', gap: t.sp2, minWidth: 0, flexGrow: 1 },
  reference: { margin: 0, color: t.fg3, fontSize: t.fs1, overflowWrap: 'anywhere' },
  title: { margin: 0, fontSize: t.fs3, fontWeight: t.fwAnnounce, lineHeight: t.lhSnug, overflowWrap: 'anywhere' },
  meta: { display: 'flex', flexWrap: 'wrap', gap: t.sp5, margin: 0, color: t.fg2, fontSize: t.fs1 },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: t.sp4,
    margin: 0,
    padding: 0,
    paddingBlockStart: t.sp4,
    borderWidth: 0,
    borderBlockStartWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockStartColor: t.border,
    minWidth: 0,
  },
  action: { display: 'grid', gap: t.sp2, minWidth: 0, maxWidth: '100%' },
  reason: { margin: 0, color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
});

const glyphTone = {
  neutral: undefined,
  success: s.glyphSuccess,
  info: s.glyphInfo,
  warn: s.glyphWarn,
  danger: s.glyphDanger,
  stale: s.glyphStale,
  partial: s.glyphPartial,
  unknown: s.glyphUnknown,
} as const;

export function TaskCard({ title, reference, status, owner, deadline, nextAction, actions = [], density = 'comfortable', labels, statusLabels }: TaskCardProps) {
  const l = useLabels('taskCard', labels);
  const words = useLabels('controlStatus', statusLabels);
  const p = presentControlStatus(status, words);
  const titleId = useId();
  const renderAction = (action: TaskAction, next: boolean) => {
    const permission = action.permission ?? { kind: 'allowed' };
    const denied = permission.kind === 'denied' ? permission.reason || l.noPermission : undefined;
    const waiting = action.intent !== 'inspect' && p.blocksSubmit ? (p.detail ?? p.label) : undefined;
    const reason = denied ?? waiting;
    return (
      <span key={action.id} {...stylex.props(s.action)}>
        <ActionButton
          small={density === 'compact'}
          variant={next || action.primary ? 'primary' : 'default'}
          isDisabled={reason !== undefined}
          aria-label={reason ? `${action.label}. ${reason}` : undefined}
          onPress={action.onPress}
        >
          {action.label}
        </ActionButton>
        {reason ? <span {...stylex.props(s.reason)}>{reason}</span> : null}
      </span>
    );
  };
  const rest = actions.filter((action) => action.id !== nextAction?.id);
  return (
    <article aria-labelledby={titleId} {...stylex.props(s.card, density === 'compact' && s.compact)}>
      <div {...stylex.props(s.heading)}>
        <span aria-hidden="true" data-glyph={toneGlyph[p.tone].shape} {...stylex.props(s.glyph, glyphTone[p.tone])}>
          {toneGlyph[p.tone].glyph}
        </span>
        <div {...stylex.props(s.identity)}>
          {reference ? <p {...stylex.props(s.reference)}>{reference}</p> : null}
          <h3 id={titleId} {...stylex.props(s.title)}>
            {title}
          </h3>
        </div>
      </div>
      <InlineStatus status={status} labels={statusLabels} />
      {owner || deadline ? (
        <p {...stylex.props(s.meta)}>
          {owner ? <span>{formatMessage(l.owner, { owner })}</span> : null}
          {deadline ? <span>{formatMessage(l.due, { deadline })}</span> : null}
        </p>
      ) : null}
      {nextAction || rest.length > 0 ? (
        <fieldset aria-label={l.actions} {...stylex.props(s.actions)}>
          {nextAction ? renderAction(nextAction, true) : null}
          {rest.map((action) => renderAction(action, false))}
        </fieldset>
      ) : null}
    </article>
  );
}
