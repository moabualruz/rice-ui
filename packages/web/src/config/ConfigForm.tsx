import { buildFields, type ConfigLabels, defaultConfigLabels, useConfigForm } from '@moabualruz/rice-ui-core/config';
import { accessibleName, type ConfigFormProps, type ConfigPreviewContext } from '@moabualruz/rice-ui-core/contracts';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useMemo, useState } from 'react';
import { ActionButton } from '../aria/ActionButton';
import { ChangeList } from './ChangeList';
import { ConfigFields } from './ConfigFields';
import { c } from './styles';

// ConfigForm renders a CFG-0 configuration (rice-contracts config/v1): the product's key list and values JSON Schema
// plus the effective values with the layer each came from. It shows the winning layer, validation problems, a read-only
// explain panel, the pending changes, and slots for the dry-run and the apply plan that the product wires to its api/v1.
// A secret key takes a reference only (openbao://, env:, file:, stdin); a raw credential is refused and never rendered,
// logged or stored.

// ConfigForm takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md); its name is `aria-label`
// or `accessibilityLabel`.
export type { ConfigFormProps, ConfigPreviewContext } from '@moabualruz/rice-ui-core/contracts';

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
  ...name
}: ConfigFormProps) {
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
    <form aria-label={accessibleName(name, 'web')} noValidate onSubmit={(e) => e.preventDefault()} {...stylex.props(c.root)}>
      <ConfigFields fields={fields} api={form} labels={l} editLayer={editLayer} layers={layers} />
      <section aria-label={l.pendingChanges(form.changes.length)} {...stylex.props(c.panel)}>
        <h3 {...stylex.props(c.heading)}>{l.pendingChanges(form.changes.length)}</h3>
        <ChangeList changes={form.changes} labels={l} />
        {errors.length > 0 && <p {...stylex.props(c.problems)}>{l.problemsHeading(errors.length)}</p>}
        <div {...stylex.props(c.actions)}>
          {renderDryRun && (
            <ActionButton isDisabled={form.hasErrors} onPress={() => setPanel(panel === 'dry-run' ? undefined : 'dry-run')}>
              {l.preview}
            </ActionButton>
          )}
          {renderApplyPlan && (
            <ActionButton variant="primary" isDisabled={form.hasErrors || form.changes.length === 0} onPress={() => setPanel(panel === 'apply-plan' ? undefined : 'apply-plan')}>
              {l.applyPlan}
            </ActionButton>
          )}
        </div>
        {panel === 'dry-run' && renderDryRun && <div {...stylex.props(c.panel)}>{renderDryRun(context)}</div>}
        {panel === 'apply-plan' && renderApplyPlan && <div {...stylex.props(c.panel)}>{renderApplyPlan(context)}</div>}
      </section>
    </form>
  );
}
