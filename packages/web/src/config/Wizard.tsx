import { buildFields, type ConfigLabels, defaultConfigLabels, useWizard, type WizardStatus } from '@moabualruz/rice-ui-core/config';
import { accessibleName, type WizardProps } from '@moabualruz/rice-ui-core/contracts';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ActionButton } from '../aria/ActionButton';
import { Dialog } from '../aria/Dialog';
import { Badge } from '../ui/kit';
import { ChangeList } from './ChangeList';
import { ConfigFields } from './ConfigFields';
import { c } from './styles';

// Wizard walks a configuration through ordered steps: a step list with each step's status (done, current, upcoming,
// needs attention) in words and glyphs, Back and Next that refuse to pass a step with errors, a draft that resumes after
// a reload (kept inside try and catch, with a working in-memory default), and an unsaved-changes guard: the browser's
// beforeunload while edits are unsaved, and a confirm dialog on Cancel.

const statusTone: Record<WizardStatus, 'success' | 'info' | 'danger' | 'neutral'> = { done: 'success', current: 'info', error: 'danger', upcoming: 'neutral' };

// Wizard takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md); its name is `aria-label` or
// `accessibilityLabel`. The native only onDirtyChange is ignored: beforeunload guards the page.
export type { WizardProps } from '@moabualruz/rice-ui-core/contracts';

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
  renderReview,
  labels,
  ...name
}: WizardProps) {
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
  const heading = useRef<HTMLHeadingElement>(null);
  const position = useId();
  const current = wizard.finished ? 'review' : wizard.index;
  const previous = useRef<number | string | null>(null);
  useEffect(() => {
    if (previous.current !== null && previous.current !== current && !wizard.loadingDraft) heading.current?.focus();
    previous.current = wizard.loadingDraft ? null : current;
  }, [current, wizard.loadingDraft]);

  const [leaving, setLeaving] = useState(false);
  const stepFields = fields.filter((f) => wizard.step.keys.includes(f.key));

  useEffect(() => {
    if (!wizard.confirmLeave) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [wizard.confirmLeave]);

  // Like the native wizard: no editing and no Next/Finish until the saved draft has loaded, so an edit cannot race the restore.
  if (wizard.loadingDraft) {
    // biome-ignore lint/a11y/useSemanticElements: the group keeps the wizard's accessible name while it loads
    return <div role="group" aria-label={accessibleName(name, 'web')} aria-busy="true" {...stylex.props(c.root)} />;
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout
    <div role="group" aria-label={accessibleName(name, 'web')} {...stylex.props(c.root)}>
      <nav aria-label={l.steps}>
        <ol {...stylex.props(c.steps)}>
          {steps.map((step, i) => {
            const status = wizard.statuses[i] as WizardStatus;
            const reachable = i <= wizard.index || status === 'done' || status === 'error';
            return (
              <li key={step.id}>
                <button
                  type="button"
                  disabled={!reachable}
                  aria-current={status === 'current' ? 'step' : undefined}
                  onClick={() => wizard.go(i)}
                  {...stylex.props(c.step, status === 'current' && c.stepCurrent, !reachable && c.stepDisabled)}
                >
                  <span>{step.title}</span>
                  <Badge tone={statusTone[status]}>{l.stepStatus[status]}</Badge>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {wizard.resumed && (
        <div role="status" {...stylex.props(c.notice)}>
          <span>{l.draftRestored}</span>
          <ActionButton small onPress={wizard.reset}>
            {l.startOver}
          </ActionButton>
        </div>
      )}
      {wizard.draftDegraded && (
        <div role="status" {...stylex.props(c.notice)}>
          {l.draftNotSaved}
        </div>
      )}

      {wizard.finished ? (
        <section aria-label={l.reviewHeading} {...stylex.props(c.panel)}>
          <h3 ref={heading} tabIndex={-1} {...stylex.props(c.heading)}>
            {l.reviewHeading}
          </h3>
          <ChangeList changes={wizard.changes} labels={l} />
          {renderReview?.({ changes: wizard.changes, typed: wizard.typed })}
          <div {...stylex.props(c.actions)}>
            <ActionButton onPress={() => wizard.back()}>{l.back}</ActionButton>
          </div>
        </section>
      ) : (
        <section aria-label={wizard.step.title} {...stylex.props(c.panel)}>
          <h3 ref={heading} tabIndex={-1} aria-describedby={position} {...stylex.props(c.heading)}>
            {wizard.step.title}
          </h3>
          <p id={position} {...stylex.props(c.explain)}>
            {l.stepOf(wizard.index + 1, steps.length)}
          </p>
          {wizard.step.description && <p {...stylex.props(c.explain)}>{wizard.step.description}</p>}
          <ConfigFields fields={stepFields} api={wizard} labels={l} editLayer={editLayer} layers={layers} />
          <div {...stylex.props(c.actions)}>
            <ActionButton isDisabled={wizard.index === 0} onPress={wizard.back}>
              {l.back}
            </ActionButton>
            <ActionButton variant="primary" isDisabled={!wizard.canNext} onPress={wizard.next}>
              {wizard.isLast ? l.finish : l.next}
            </ActionButton>
            {onCancel && (
              <ActionButton variant="ghost" onPress={() => (wizard.confirmLeave ? setLeaving(true) : onCancel())}>
                {l.cancel}
              </ActionButton>
            )}
          </div>
        </section>
      )}

      <Dialog
        title={l.leaveTitle}
        role="alertdialog"
        isOpen={leaving}
        onOpenChange={setLeaving}
        actions={(close) => (
          <>
            <ActionButton onPress={close}>{l.stay}</ActionButton>
            <ActionButton
              variant="danger"
              onPress={() => {
                close();
                onCancel?.();
              }}
            >
              {l.leave}
            </ActionButton>
          </>
        )}
      >
        {l.leaveBody}
      </Dialog>
    </div>
  );
}
