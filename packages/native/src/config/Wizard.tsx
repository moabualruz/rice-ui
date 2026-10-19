import {
  buildFields,
  type ConfigLabels,
  type ConfigProblem,
  type ConfigSchemaResult,
  type DraftStore,
  defaultConfigLabels,
  type EffectiveEntry,
  type JsonSchemaNode,
  type LayerName,
  type LayerResolution,
  type PlannedChange,
  type SchemaValidator,
  useWizard,
  type WizardStatus,
  type WizardStep,
} from '@moabualruz/rice-ui-core/config';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Dialog } from '../Dialog.tsx';
import { Badge } from '../status/Badge.tsx';
import { useTheme } from '../theme.tsx';
import { ChangeList } from './ChangeList.tsx';
import { ConfigFields } from './ConfigFields.tsx';

// Wizard walks a configuration through ordered steps on React Native: a step list with each step's status in words and
// glyphs, Back and Next that refuse to pass a step with errors, a draft that resumes (inside try and catch, with a
// working in-memory default), and an unsaved-changes guard: the Android Back button asks before leaving while edits are
// unsaved, and Cancel asks too. iOS swipe-back belongs to the navigator; the product reads the guard from onDirtyChange.
const statusTone: Record<WizardStatus, 'success' | 'info' | 'danger' | 'neutral'> = { done: 'success', current: 'info', error: 'danger', upcoming: 'neutral' };

export type WizardProps = {
  schema: ConfigSchemaResult;
  valuesSchema?: JsonSchemaNode;
  effective: readonly EffectiveEntry[];
  steps: readonly WizardStep[];
  layers?: readonly LayerResolution[];
  validator?: SchemaValidator;
  serverProblems?: readonly ConfigProblem[];
  editLayer?: LayerName;
  draft?: DraftStore;
  onFinish?: (typed: Record<string, unknown>, changes: PlannedChange[]) => void;
  onCancel?: () => void;
  /** Called when the unsaved-changes state changes, for a navigator's own back gesture guard. */
  onDirtyChange?: (confirmLeave: boolean) => void;
  renderReview?: (context: { changes: PlannedChange[]; typed: Record<string, unknown> }) => ReactNode;
  labels?: Partial<ConfigLabels>;
  accessibilityLabel: string;
};

export function Wizard({
  schema,
  valuesSchema,
  effective,
  steps,
  layers,
  validator,
  serverProblems,
  editLayer = 'committed-project-file',
  draft,
  onFinish,
  onCancel,
  onDirtyChange,
  renderReview,
  labels,
  accessibilityLabel,
}: WizardProps) {
  const t = useTheme();
  const l = useMemo<ConfigLabels>(
    () => ({
      ...defaultConfigLabels,
      ...labels,
      layers: { ...defaultConfigLabels.layers, ...labels?.layers },
      stepStatus: { ...defaultConfigLabels.stepStatus, ...labels?.stepStatus },
    }),
    [labels],
  );
  const fields = useMemo(() => buildFields(schema, valuesSchema, effective), [schema, valuesSchema, effective]);
  const wizard = useWizard({ fields, steps, validator, serverProblems, draft, onFinish });
  const [leaving, setLeaving] = useState(false);
  const stepFields = fields.filter((f) => wizard.step.keys.includes(f.key));

  useEffect(() => {
    onDirtyChange?.(wizard.confirmLeave);
  }, [wizard.confirmLeave, onDirtyChange]);

  useEffect(() => {
    if (!wizard.confirmLeave) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setLeaving(true);
      return true;
    });
    return () => subscription.remove();
  }, [wizard.confirmLeave]);

  if (wizard.loadingDraft) return <ActivityIndicator accessibilityLabel={accessibilityLabel} testID="wizard-loading" />;

  return (
    <ScrollView
      accessibilityLabel={accessibilityLabel}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: t.sp6, padding: t.sp6 }}
      testID="wizard"
    >
      <View accessibilityLabel={l.steps} style={{ gap: t.sp3 }} testID="wizard-steps">
        {steps.map((step, i) => {
          const status = wizard.statuses[i] as WizardStatus;
          const reachable = i <= wizard.index || status === 'done' || status === 'error';
          return (
            <Pressable
              key={step.id}
              role="button"
              accessibilityLabel={`${step.title}, ${l.stepStatus[status]}`}
              accessibilityState={{ selected: status === 'current', disabled: !reachable }}
              disabled={!reachable}
              onPress={() => wizard.go(i)}
              style={{
                minHeight: 44,
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: t.sp4,
                paddingHorizontal: t.sp5,
                borderWidth: 1,
                borderRadius: t.rMd,
                borderColor: status === 'current' ? t.accent : t.borderStrong,
                opacity: reachable ? 1 : 0.55,
              }}
              testID={`step-${step.id}`}
            >
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1, fontWeight: status === 'current' ? '700' : '400' }}
              >
                {step.title}
              </Text>
              <Badge decorative tone={statusTone[status]}>
                {l.stepStatus[status]}
              </Badge>
            </Pressable>
          );
        })}
      </View>

      {wizard.resumed && (
        <View accessibilityLiveRegion="polite" style={{ gap: t.sp3, padding: t.sp4, borderRadius: t.rMd, backgroundColor: t.surface2 }} testID="draft-restored">
          <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{l.draftRestored}</Text>
          <Button onPress={wizard.reset}>{l.startOver}</Button>
        </View>
      )}
      {wizard.draftDegraded && (
        <View accessibilityLiveRegion="polite" style={{ padding: t.sp4, borderRadius: t.rMd, backgroundColor: t.surface2 }} testID="draft-degraded">
          <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{l.draftNotSaved}</Text>
        </View>
      )}

      {wizard.finished ? (
        <View style={{ gap: t.sp4, padding: t.sp5, borderRadius: t.rLg, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }} testID="wizard-review">
          <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '700' }}>
            {l.reviewHeading}
          </Text>
          <ChangeList changes={wizard.changes} labels={l} />
          {renderReview?.({ changes: wizard.changes, typed: wizard.typed })}
          <Button onPress={() => wizard.back()}>{l.back}</Button>
        </View>
      ) : (
        <View style={{ gap: t.sp5, padding: t.sp5, borderRadius: t.rLg, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }} testID="wizard-step">
          {/* A press on the step heading puts the keyboard away; the heading is not a control, so it is not an accessibility element. */}
          <Pressable accessible={false} onPress={() => Keyboard.dismiss()} style={{ gap: t.sp3 }} testID="step-heading">
            <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '700' }}>
              {wizard.step.title}
            </Text>
            <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{l.stepOf(wizard.index + 1, steps.length)}</Text>
            {wizard.step.description ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{wizard.step.description}</Text> : null}
          </Pressable>
          <ConfigFields fields={stepFields} api={wizard} labels={l} editLayer={editLayer} layers={layers} />
          <Button disabled={wizard.index === 0} onPress={wizard.back}>
            {l.back}
          </Button>
          <Button variant="primary" disabled={!wizard.canNext} onPress={wizard.next}>
            {wizard.isLast ? l.finish : l.next}
          </Button>
          {onCancel && (
            <Button variant="ghost" onPress={() => (wizard.confirmLeave ? setLeaving(true) : onCancel())}>
              {l.cancel}
            </Button>
          )}
        </View>
      )}

      <Dialog
        visible={leaving}
        role="alertdialog"
        title={l.leaveTitle}
        onRequestClose={() => setLeaving(false)}
        actions={
          <>
            <Button onPress={() => setLeaving(false)}>{l.stay}</Button>
            <Button
              variant="danger"
              onPress={() => {
                setLeaving(false);
                onCancel?.();
              }}
            >
              {l.leave}
            </Button>
          </>
        }
      >
        {l.leaveBody}
      </Dialog>
    </ScrollView>
  );
}
