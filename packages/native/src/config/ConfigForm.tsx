import {
  buildFields,
  type ConfigLabels,
  type ConfigProblem,
  type ConfigSchemaResult,
  defaultConfigLabels,
  type EffectiveEntry,
  type JsonSchemaNode,
  type LayerName,
  type LayerResolution,
  type PlannedChange,
  type SchemaValidator,
  useConfigForm,
} from '@moabualruz/rice-ui-core/config';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';
import { ChangeList } from './ChangeList.tsx';
import { ConfigFields } from './ConfigFields.tsx';

// ConfigForm renders a CFG-0 configuration (rice-contracts config/v1) on React Native: the product's key list and values
// JSON Schema plus the effective values with the layer each came from. The same core hook and rules as the web form:
// winning layer, validation problems, a read-only explain panel, the pending changes, slots for the dry run and the
// apply plan, and a secret key that takes a reference only and never shows, logs or stores a raw credential.
export type ConfigPreviewContext = { changes: PlannedChange[]; typed: Record<string, unknown>; hasErrors: boolean };

export type ConfigFormProps = {
  schema: ConfigSchemaResult;
  valuesSchema?: JsonSchemaNode;
  effective: readonly EffectiveEntry[];
  layers?: readonly LayerResolution[];
  validator?: SchemaValidator;
  serverProblems?: readonly ConfigProblem[];
  editLayer?: LayerName;
  renderDryRun?: (context: ConfigPreviewContext) => ReactNode;
  renderApplyPlan?: (context: ConfigPreviewContext) => ReactNode;
  onChange?: (state: { typed: Record<string, unknown>; changes: PlannedChange[]; hasErrors: boolean; dirty: boolean }) => void;
  labels?: Partial<ConfigLabels>;
  accessibilityLabel: string;
};

export function ConfigForm({
  schema,
  valuesSchema,
  effective,
  layers,
  validator,
  serverProblems,
  editLayer = 'committed-project-file',
  renderDryRun,
  renderApplyPlan,
  onChange,
  labels,
  accessibilityLabel,
}: ConfigFormProps) {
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
  const form = useConfigForm({ fields, validator, serverProblems });
  const [panel, setPanel] = useState<'dry-run' | 'apply-plan' | undefined>();
  useEffect(() => {
    onChange?.({ typed: form.typed, changes: form.changes, hasErrors: form.hasErrors, dirty: form.dirty });
  }, [form.typed, form.changes, form.hasErrors, form.dirty, onChange]);
  const context: ConfigPreviewContext = { changes: form.changes, typed: form.typed, hasErrors: form.hasErrors };
  const errors = form.problems.filter((p) => p.severity === 'error');
  return (
    <ScrollView
      accessibilityLabel={accessibilityLabel}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: t.sp8, padding: t.sp6 }}
      testID="config-form"
    >
      <ConfigFields fields={fields} api={form} labels={l} editLayer={editLayer} layers={layers} />
      <View style={{ gap: t.sp4, padding: t.sp5, borderRadius: t.rLg, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
        <Pressable accessible={false} onPress={() => Keyboard.dismiss()}>
          <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '700' }}>
            {l.pendingChanges(form.changes.length)}
          </Text>
        </Pressable>
        <ChangeList changes={form.changes} labels={l} />
        {errors.length > 0 && <Text style={{ color: t.danger, fontSize: t.fs1 }}>{l.problemsHeading(errors.length)}</Text>}
        {renderDryRun && (
          <Button disabled={form.hasErrors} onPress={() => setPanel(panel === 'dry-run' ? undefined : 'dry-run')}>
            {l.preview}
          </Button>
        )}
        {renderApplyPlan && (
          <Button variant="primary" disabled={form.hasErrors || form.changes.length === 0} onPress={() => setPanel(panel === 'apply-plan' ? undefined : 'apply-plan')}>
            {l.applyPlan}
          </Button>
        )}
        {panel === 'dry-run' && renderDryRun && <View testID="dry-run-panel">{renderDryRun(context)}</View>}
        {panel === 'apply-plan' && renderApplyPlan && <View testID="apply-plan-panel">{renderApplyPlan(context)}</View>}
      </View>
    </ScrollView>
  );
}
