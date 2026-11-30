// Catalog cases of the authoring editors (WorkflowAuthoring and DecisionAuthoring from @moabualruz/rice-ui-editors/native),
// shown on their own screen (EXPO_PUBLIC_RICE_SCREEN=editors). The editors run on the synthetic models of the editors
// tests through the headless package root, with no host ports: edits, undo and the section panes work, saving and
// governance stay disabled because no host grants them.
import type { DecisionModel, WorkflowModel } from '@moabualruz/rice-flow-model';
import { DecisionEditor, decision, WorkflowEditor } from '@moabualruz/rice-ui-editors';
import { DecisionAuthoring, WorkflowAuthoring } from '@moabualruz/rice-ui-editors/native';
import { I18nProvider } from '@moabualruz/rice-ui-native';
import { type ReactElement, useState } from 'react';
import { decisionModel, workflowModel } from '../../../packages/editors/test/fixtures/models.mjs';

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const ids = (prefix: string) => {
  let next = 0;
  return () => `${prefix}-${++next}`;
};

function workflowEditor(readOnly = false) {
  const model = copy(workflowModel) as WorkflowModel;
  return new WorkflowEditor(
    {
      scopeKey: 'catalog/workflow',
      namespace: 'catalog.workflow',
      serverRevision: model.revision,
      model,
      presentation: { positions: {}, labels: {}, viewport: { x: 0, y: 0, zoom: 1 }, collapsed: [] },
      sources: [],
      capability: { status: 'current', allowed: readOnly ? [] : ['edit'], offlineEditing: false },
    },
    ids('catalog-node'),
  );
}

function decisionEditor(readOnly = false) {
  const model = copy(decisionModel) as DecisionModel;
  return new DecisionEditor(
    {
      scopeKey: 'catalog/decision',
      namespace: 'catalog.decision',
      configurationId: 'catalog.decision',
      configurationRevision: 1,
      serverRevision: model.revision,
      actorPrincipalId: 'catalog.viewer',
      model,
      sources: [],
      capability: { status: 'current', allowed: readOnly ? [] : ['edit'], offlineEditing: false },
      catalogue: {
        status: 'current',
        reference: 'catalogue.synthetic',
        profile: copy(model.profile),
        evaluator: copy(model.evaluator),
        hitPolicies: ['UNIQUE', 'FIRST'],
        tests: decision.decisionTests,
        types: [...decision.decisionTypes],
      },
    },
    ids('catalog-rule'),
  );
}

// One editor per mounted case, kept across re-renders.
function Workflow({ readOnly = false }: { readOnly?: boolean }) {
  const [editor] = useState(() => workflowEditor(readOnly));
  return <WorkflowAuthoring editor={editor} />;
}

function Decision({ readOnly = false, density }: { readOnly?: boolean; density?: 'comfortable' | 'compact' }) {
  const [editor] = useState(() => decisionEditor(readOnly));
  return <DecisionAuthoring editor={editor} density={density} />;
}

// convention-ok: catalog fixture copy, the product side of the i18n contract
const ARABIC = { 'workflowAuthoring.save': 'حفظ المسودة', 'decisionAuthoring.title': 'تأليف القرارات' };

export const EDITOR_CASES: Record<string, Record<string, () => ReactElement>> = {
  WorkflowAuthoring: {
    default: () => <Workflow />,
    readOnly: () => <Workflow readOnly />,
    empty: () => <WorkflowAuthoring editor={new WorkflowEditor(null, ids('empty'))} />,
    arabic: () => (
      <I18nProvider locale="ar" messages={ARABIC}>
        <Workflow />
      </I18nProvider>
    ),
  },
  DecisionAuthoring: {
    default: () => <Decision />,
    compact: () => <Decision density="compact" />,
    empty: () => <DecisionAuthoring editor={new DecisionEditor(null, ids('empty'))} />,
    arabic: () => (
      <I18nProvider locale="ar" messages={ARABIC}>
        <Decision />
      </I18nProvider>
    ),
  },
};
