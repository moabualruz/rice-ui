import { BANNER_ERROR_LIMIT, type BannerConflictResolution, type BannerLabels, type BannerProps, bannerTone, defaultBannerLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Notice } from '../overlays/Notice.tsx';
import { useTheme } from '../theme.tsx';

// Banner is the structured recovery message, drawn through Notice as on the web: a form error summary that moves to
// each field, a revision conflict resolved field by field, or unsent changes kept on this device.

export type { BannerConflictItem, BannerConflictResolution, BannerError, BannerLabels, BannerProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultBannerLabels };

function ConflictRows({ resolution, l }: { resolution: BannerConflictResolution; l: BannerLabels }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.sp3 }}>
      {resolution.items.map((item) => (
        <View key={item.field} testID={`banner-conflict-${item.field}`} style={{ gap: t.sp2, paddingTop: t.sp3, borderTopWidth: 1, borderTopColor: t.border }}>
          <Text style={{ color: t.fg, fontSize: t.fs1, fontWeight: '600' }}>{item.label}</Text>
          <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{formatMessage(l.conflictYours, { value: item.mine || l.conflictEmpty })}</Text>
          <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{formatMessage(l.conflictCurrent, { value: item.current || l.conflictEmpty })}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp3 }}>
            <Button accessibilityLabel={formatMessage(l.keepMineFor, { action: l.keepMine, field: item.label })} onPress={() => resolution.onKeepMine(item.field)}>
              {l.keepMine}
            </Button>
            <Button accessibilityLabel={formatMessage(l.useCurrentFor, { action: l.useCurrent, field: item.label })} onPress={() => resolution.onUseCurrent(item.field)}>
              {l.useCurrent}
            </Button>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Banner(props: BannerProps) {
  const t = useTheme();
  const l = useLabels('banner', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const tone = bannerTone(props);
  if (props.kind === 'errors') {
    const { errors, onNavigate } = props;
    if (errors.length === 0) return null;
    const shown = errors.slice(0, BANNER_ERROR_LIMIT);
    const more = errors.length > shown.length ? formatMessage(l.errorsMore, { count: errors.length - shown.length }) : null;
    return (
      <View testID="banner-errors" style={{ direction }}>
        <Notice tone={tone} title={errors.length === 1 ? l.errorsOne : formatMessage(l.errorsMany, { count: errors.length })}>
          <View style={{ gap: t.sp3 }}>
            {shown.map((error) => (
              <View key={error.id} style={{ gap: t.sp2 }}>
                <Text style={{ color: t.fg2, fontSize: t.fs1 }}>
                  {error.label}: {error.message}
                </Text>
                <Button variant="ghost" accessibilityLabel={formatMessage(l.goToFieldNamed, { action: l.goToField, field: error.label })} onPress={() => onNavigate(error.id)}>
                  {l.goToField}
                </Button>
              </View>
            ))}
            {more ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{more}</Text> : null}
          </View>
        </Notice>
      </View>
    );
  }
  if (props.kind === 'conflict') {
    if (props.items.length === 0) return null;
    return (
      <View testID="banner-conflict" accessibilityLabel={l.conflictGroup} style={{ direction }}>
        <Notice tone={tone} title={props.serverRevision === undefined ? l.conflictChanged : formatMessage(l.conflictChangedAt, { revision: props.serverRevision })}>
          <ConflictRows resolution={props} l={l} />
        </Notice>
      </View>
    );
  }
  const { subject, savedAt, serverRevision, onRestore, onDiscard, resolution } = props;
  const when = savedAt ?? l.draftEarlier;
  const message = serverRevision === undefined ? formatMessage(l.draftKept, { subject, when }) : formatMessage(l.draftConflict, { subject, when, revision: serverRevision });
  return (
    <View testID="banner-recovery" accessibilityLabel={formatMessage(l.draftUnsent, { subject })} style={{ direction }}>
      <Notice
        tone={tone}
        live={false}
        title={message}
        actions={
          <>
            {resolution ? null : (
              <Button variant="primary" onPress={onRestore}>
                {serverRevision === undefined ? l.draftRestore : l.draftReview}
              </Button>
            )}
            <Button accessibilityLabel={formatMessage(l.draftDiscardFor, { action: l.draftDiscard, subject })} onPress={onDiscard}>
              {l.draftDiscard}
            </Button>
          </>
        }
      >
        {resolution && resolution.items.length > 0 ? <ConflictRows resolution={resolution} l={l} /> : null}
      </Notice>
    </View>
  );
}
