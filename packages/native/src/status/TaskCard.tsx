import { defaultTaskCardLabels, type TaskAction, type TaskCardProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { presentControlStatus } from '@moabualruz/rice-ui-core/status';
import { Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';
import { InlineStatus } from './InlineStatus.tsx';
import { toneColors } from './tone.ts';

// TaskCard names a piece of work, says its status in words (InlineStatus) with a tone glyph, who owns it and when it is
// due, and offers its actions, as on the web. A blocked action is disabled with its reason as text and in its name.

export type { TaskAction, TaskActionPermission, TaskCardLabels, TaskCardProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultTaskCardLabels };

export function TaskCard({ title, reference, status, owner, deadline, nextAction, actions = [], density = 'comfortable', labels, statusLabels }: TaskCardProps) {
  const t = useTheme();
  const l = useLabels('taskCard', labels);
  const words = useLabels('controlStatus', statusLabels);
  const direction = useI18n().direction ?? 'inherit';
  const p = presentControlStatus(status, words);
  const glyph = toneColors(t, p.tone).glyph;
  const compact = density === 'compact';
  const renderAction = (action: TaskAction, next: boolean) => {
    const permission = action.permission ?? { kind: 'allowed' };
    const denied = permission.kind === 'denied' ? permission.reason || l.noPermission : undefined;
    const waiting = action.intent !== 'inspect' && p.blocksSubmit ? (p.detail ?? p.label) : undefined;
    const reason = denied ?? waiting;
    return (
      <View key={action.id} style={{ gap: t.sp2, maxWidth: '100%' }}>
        <Button
          variant={next || action.primary ? 'primary' : 'default'}
          disabled={reason !== undefined}
          accessibilityLabel={reason ? `${action.label}. ${reason}` : action.label}
          onPress={action.onPress}
        >
          {action.label}
        </Button>
        {reason ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{reason}</Text> : null}
      </View>
    );
  };
  const rest = actions.filter((action) => action.id !== nextAction?.id);
  return (
    <View
      testID="task-card"
      accessibilityLabel={title}
      style={{
        direction,
        gap: compact ? t.sp4 : t.sp5,
        padding: compact ? t.sp5 : t.sp7,
        borderRadius: compact ? t.rMd : t.rLg,
        borderWidth: 1,
        borderColor: t.border,
        backgroundColor: t.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.sp5 }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ width: 40, height: 40, borderRadius: t.rPill, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface2 }}
        >
          <Text style={{ color: t.fg2, fontSize: t.fs2 }}>{glyph}</Text>
        </View>
        <View style={{ flex: 1, gap: t.sp2 }}>
          {reference ? <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{reference}</Text> : null}
          <Text role="heading" style={{ color: t.fg, fontSize: t.fs3, fontWeight: '600' }}>
            {title}
          </Text>
        </View>
      </View>
      <InlineStatus status={status} labels={statusLabels} />
      {owner || deadline ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp5 }}>
          {owner ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{formatMessage(l.owner, { owner })}</Text> : null}
          {deadline ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{formatMessage(l.due, { deadline })}</Text> : null}
        </View>
      ) : null}
      {nextAction || rest.length > 0 ? (
        <View accessibilityLabel={l.actions} testID="task-card-actions" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: t.sp4 }}>
          {nextAction ? renderAction(nextAction, true) : null}
          {rest.map((action) => renderAction(action, false))}
        </View>
      ) : null}
    </View>
  );
}
