// A DecisionEditor on the synthetic decision model for the renderer tests (web vitest and native jest). The ports are
// synthetic and record their calls; they certify no service, evaluator or authority.
import type { DecisionModel } from '@moabualruz/rice-flow-model';
import { DecisionEditor } from '../src/decision/controller.ts';
import type { DecisionAction, DecisionContext, DecisionPorts } from '../src/decision/types.ts';
import { decisionTests } from '../src/decision/values.ts';
import decisionModel from './fixtures/decision-model.json';

export const actions: DecisionAction[] = ['edit', 'save', 'validate', 'simulate', 'request-review', 'review', 'publish', 'activate', 'rollback', 'inspect'];
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export function decisionContext(allowed: readonly DecisionAction[] = actions): DecisionContext {
  const model = clone(decisionModel) as unknown as DecisionModel;
  return {
    scopeKey: 'synthetic/staff/decision',
    namespace: 'synthetic.protected.decision',
    configurationId: 'cfg.synthetic.decision',
    configurationRevision: 8,
    serverRevision: model.revision,
    actorPrincipalId: 'synthetic.reviewer',
    model,
    sources: [],
    capability: { status: 'current', allowed, offlineEditing: false },
    catalogue: {
      status: 'current',
      reference: 'catalogue.synthetic.exact',
      profile: clone(model.profile),
      evaluator: clone(model.evaluator),
      hitPolicies: ['UNIQUE', 'FIRST'],
      tests: decisionTests,
      types: ['boolean', 'string', 'enum', 'integer', 'money-exact-decimal', 'instant', 'local-date', 'time-zone'],
    },
  };
}

export function newIds() {
  let value = 0;
  return () => `00000000-0000-4000-8000-${String(++value).padStart(12, '0')}`;
}

export function decisionEditor(ports: DecisionPorts = {}, allowed?: readonly DecisionAction[]) {
  return new DecisionEditor(decisionContext(allowed), newIds(), ports);
}

/** An Arabic catalog for the RTL tests: the product supplies its words; rice-ui ships English only. */
export const arabicDecisionMessages = {
  'decisionAuthoring.title': 'تأليف القرارات',
  'decisionAuthoring.save': 'حفظ المسودة',
  'decisionAuthoring.order': 'القرارات والأولوية الدلالية',
  'decisionAuthoring.selectRules': 'اختيار القواعد',
} as const;
