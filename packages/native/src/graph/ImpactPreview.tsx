import type { ImpactPreviewProps } from '@moabualruz/rice-ui-core/contracts';
import { adviceText, canConfirmImpact, defaultImpactLabels, type ImpactLabels, impactIdentity, neutralize, summarizeImpact } from '@moabualruz/rice-ui-core/graph';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Switch } from '../forms/Switch.tsx';
import { TextField } from '../forms/TextField.tsx';
import { Badge } from '../status/Badge.tsx';
import { useTheme } from '../theme.tsx';

// The native ImpactPreview (ticket rice-ui-v1/22): what a change would touch before it happens, with the same rules as the web:
// a category nobody counted reads "Unknown" and is never zero, an observed zero is 0, advice with an unknown denominator shows no
// percent, blockers close the whole gate, and the confirm button stays on the screen, disabled, with its reason beside it until the
// acknowledgement is on and, when asked, the exact phrase is typed. Confirming only calls onConfirm.

// ImpactPreview takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { ImpactPreviewProps } from '@moabualruz/rice-ui-core/contracts';

export function ImpactPreview({ title, categories, blockedBy = [], advice = [], onConfirm, onCancel, confirmLabel, phrase, danger, labels }: ImpactPreviewProps) {
  const t = useTheme();
  const l = useMemo<ImpactLabels>(() => ({ ...defaultImpactLabels, ...labels }), [labels]);
  const summary = useMemo(() => summarizeImpact(categories, blockedBy), [categories, blockedBy]);
  const identity = impactIdentity({ title, categories, confirmLabel, phrase });
  const [given, setGiven] = useState({ identity, acknowledged: false, typed: '' });
  const { acknowledged, typed } = given.identity === identity ? given : { acknowledged: false, typed: '' };
  const setAcknowledged = (value: boolean) => setGiven({ identity, acknowledged: value, typed });
  const setTyped = (value: string) => setGiven({ identity, acknowledged, typed: value });
  const ok = canConfirmImpact({ blockers: blockedBy, acknowledged, phrase, typed });
  return (
    <ScrollView accessibilityLabel={title ?? l.title} testID="impact-preview" contentContainerStyle={{ gap: t.sp6, padding: t.sp2 }}>
      <Text role="heading" style={{ color: t.fg, fontSize: t.fs4, fontWeight: '700' }}>
        {neutralize(title ?? l.title)}
      </Text>
      <View style={{ gap: t.sp3 }}>
        {categories.map((c) => {
          const known = c.count !== undefined && c.count !== null && Number.isFinite(c.count);
          const value = known ? l.count(c) : l.unknownCount;
          return (
            <View
              key={c.id}
              accessible
              accessibilityLabel={`${neutralize(c.label)}: ${value}`}
              style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.sp5, minHeight: 32 }}
            >
              <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg2, fontSize: t.fs2, flexShrink: 1 }}>
                {neutralize(c.label)}
              </Text>
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ color: known ? t.fg : t.unknownFg, fontSize: t.fs2, fontWeight: known ? '700' : '400', fontStyle: known ? 'normal' : 'italic' }}
              >
                {value}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{l.summary(summary.counted, summary.unknown.length)}</Text>
      <View style={{ gap: t.sp3 }}>
        <Text role="heading" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
          {l.blockedBy}
        </Text>
        {blockedBy.length === 0 ? (
          <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{l.noBlockers}</Text>
        ) : (
          blockedBy.map((b) => (
            <View
              key={b.id}
              accessible
              accessibilityLabel={`${l.blockedBy}: ${neutralize(b.label)}. ${neutralize(b.reason)}`}
              style={{ padding: t.sp4, borderRadius: t.rMd, borderWidth: 1, borderColor: t.danger, backgroundColor: t.dangerSoft, gap: t.sp2 }}
            >
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp3, alignItems: 'center' }}
              >
                <Badge decorative tone="danger">
                  {l.blockedBy}
                </Badge>
                <Text style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>{neutralize(b.label)}</Text>
              </View>
              <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg2, fontSize: t.fs1 }}>
                {neutralize(b.reason)}
              </Text>
            </View>
          ))
        )}
      </View>
      {advice.length > 0 ? (
        <View style={{ gap: t.sp3 }}>
          <Text role="heading" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
            {l.advice}
          </Text>
          {advice.map((a) => (
            <View key={a.id} accessible accessibilityLabel={`${neutralize(a.label)}: ${adviceText(a, l)}`} style={{ minHeight: 32, gap: t.sp1 }}>
              <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg, fontSize: t.fs2 }}>
                {neutralize(a.label)}
              </Text>
              <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg2, fontSize: t.fs1 }}>
                {adviceText(a, l)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ gap: t.sp4 }}>
        <Switch label={l.acknowledge} value={acknowledged} onValueChange={setAcknowledged} isDisabled={blockedBy.length > 0} />
        {phrase !== undefined ? <TextField label={l.typePhrase(phrase)} value={typed} onChange={setTyped} isDisabled={blockedBy.length > 0} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
          <Button variant={danger ? 'danger' : 'primary'} disabled={!ok} onPress={onConfirm}>
            {confirmLabel ?? l.confirm}
          </Button>
          {onCancel ? <Button onPress={onCancel}>{l.cancel}</Button> : null}
        </View>
        {blockedBy.length > 0 ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{l.blockedNote}</Text> : null}
      </View>
    </ScrollView>
  );
}
