import { BANNER_ERROR_LIMIT, type BannerConflictResolution, type BannerLabels, type BannerProps, bannerTone, defaultBannerLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { ActionButton } from '../aria/ActionButton';
import { Notice } from '../overlays/Notice';
import { IconGlyph } from '../ui/Icon';

// Banner is the structured recovery message, drawn through Notice so it shares its tones, glyphs and announcement:
// a form error summary that moves to each field, a revision conflict resolved field by field, or unsent changes kept
// on this device. A plain message is a Notice.

export type { BannerConflictItem, BannerConflictResolution, BannerError, BannerLabels, BannerProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultBannerLabels };

const s = stylex.create({
  list: { display: 'grid', gap: t.sp3, margin: 0, padding: 0, listStyle: 'none' },
  item: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.sp3, minWidth: 0 },
  row: { display: 'grid', gap: t.sp2, minWidth: 0, paddingBlock: t.sp3, borderBlockStartWidth: '1px', borderBlockStartStyle: 'solid', borderBlockStartColor: t.border },
  field: { color: t.fg, fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  text: { margin: 0, overflowWrap: 'anywhere' },
  conflictValue: {
    margin: 0,
    paddingBlock: t.sp2,
    paddingInline: t.sp3,
    borderRadius: t.rSm,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    fontFamily: t.fontMono,
    fontSize: t.fs1,
    overflowWrap: 'anywhere',
  },
  actions: { display: 'flex', flexWrap: 'wrap', gap: t.sp3 },
  group: { margin: 0, padding: 0, borderWidth: 0, minWidth: 0 },
});

function ConflictRows({ resolution, l }: { resolution: BannerConflictResolution; l: BannerLabels }) {
  return (
    <ul {...stylex.props(s.list)}>
      {resolution.items.map((item) => (
        <li key={item.field} {...stylex.props(s.row)}>
          <span {...stylex.props(s.field)}>{item.label}</span>
          <p {...stylex.props(s.conflictValue)}>{formatMessage(l.conflictYours, { value: item.mine || l.conflictEmpty })}</p>
          <p {...stylex.props(s.conflictValue)}>{formatMessage(l.conflictCurrent, { value: item.current || l.conflictEmpty })}</p>
          <span {...stylex.props(s.actions)}>
            <ActionButton small aria-label={formatMessage(l.keepMineFor, { action: l.keepMine, field: item.label })} onPress={() => resolution.onKeepMine(item.field)}>
              {l.keepMine}
            </ActionButton>
            <ActionButton small aria-label={formatMessage(l.useCurrentFor, { action: l.useCurrent, field: item.label })} onPress={() => resolution.onUseCurrent(item.field)}>
              {l.useCurrent}
            </ActionButton>
          </span>
        </li>
      ))}
    </ul>
  );
}

const conflictTitle = (l: BannerLabels, revision: number | undefined) => (revision === undefined ? l.conflictChanged : formatMessage(l.conflictChangedAt, { revision }));

export function Banner(props: BannerProps) {
  const l = useLabels('banner', props.labels);
  const tone = bannerTone(props);
  if (props.kind === 'errors') {
    const { errors, onNavigate } = props;
    if (errors.length === 0) return null;
    const shown = errors.slice(0, BANNER_ERROR_LIMIT);
    const more = errors.length > shown.length ? formatMessage(l.errorsMore, { count: errors.length - shown.length }) : null;
    return (
      <Notice tone={tone} title={errors.length === 1 ? l.errorsOne : formatMessage(l.errorsMany, { count: errors.length })}>
        <ul {...stylex.props(s.list)}>
          {shown.map((error) => (
            <li key={error.id} {...stylex.props(s.item)}>
              <span {...stylex.props(s.text)}>
                {error.label}: {error.message}
              </span>
              <ActionButton small aria-label={formatMessage(l.goToFieldNamed, { action: l.goToField, field: error.label })} onPress={() => onNavigate(error.id)}>
                {l.goToField}
                <IconGlyph name="forward" size={14} />
              </ActionButton>
            </li>
          ))}
        </ul>
        {more ? <p {...stylex.props(s.text)}>{more}</p> : null}
      </Notice>
    );
  }
  if (props.kind === 'conflict') {
    if (props.items.length === 0) return null;
    return (
      <fieldset aria-label={l.conflictGroup} {...stylex.props(s.group)}>
        <Notice tone={tone} title={conflictTitle(l, props.serverRevision)}>
          <ConflictRows resolution={props} l={l} />
        </Notice>
      </fieldset>
    );
  }
  const { subject, savedAt, serverRevision, onRestore, onDiscard, resolution } = props;
  const when = savedAt ?? l.draftEarlier;
  const message = serverRevision === undefined ? formatMessage(l.draftKept, { subject, when }) : formatMessage(l.draftConflict, { subject, when, revision: serverRevision });
  return (
    <section aria-label={formatMessage(l.draftUnsent, { subject })}>
      <Notice
        tone={tone}
        live={false}
        title={message}
        actions={
          <>
            {resolution ? null : (
              <ActionButton small variant="primary" onPress={onRestore}>
                {serverRevision === undefined ? l.draftRestore : l.draftReview}
              </ActionButton>
            )}
            <ActionButton small variant="danger" aria-label={formatMessage(l.draftDiscardFor, { action: l.draftDiscard, subject })} onPress={onDiscard}>
              {l.draftDiscard}
            </ActionButton>
          </>
        }
      >
        {resolution && resolution.items.length > 0 ? (
          <fieldset aria-label={l.conflictGroup} {...stylex.props(s.group)}>
            <ConflictRows resolution={resolution} l={l} />
          </fieldset>
        ) : null}
      </Notice>
    </section>
  );
}
