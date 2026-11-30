import type { DecisionIntent, DecisionModel, ModelDiagnostic } from './types.js';
import { validateDecisionAuthoring } from './validation.js';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export function semanticIds(model: DecisionModel) {
  return new Set(
    model.decisions.flatMap((table) => [
      'table:' + table.id,
      ...table.rules.map((rule) => 'rule:' + table.id + ':' + rule.id),
      ...table.outputs.map((output) => 'output:' + table.id + ':' + output.id),
    ]),
  );
}
/** Complete grouped canonical transactions. Removing dependencies requires an explicit valid repair in the same batch. */
export function applyDecisionIntents(original: DecisionModel, intents: readonly DecisionIntent[], used: ReadonlySet<string>, baseRevision: number) {
  const model = copy(original),
    error = (code: string, message: string) => ({ status: 'invalid' as const, diagnostics: [{ path: [], code, message }] as ModelDiagnostic[] });
  try {
    for (const intent of intents) {
      if (intent.kind === 'inputs') {
        model.inputs = copy(intent.inputs);
        continue;
      }
      if (intent.kind === 'context') {
        model.context = copy(intent.context);
        continue;
      }
      if (intent.kind === 'table.insert') {
        if (model.decisions.some((table) => table.id === intent.table.id)) return error('identity.duplicate-table', 'Decision identity already exists');
        const index = intent.before ? model.decisions.findIndex((table) => table.id === intent.before) : model.decisions.length;
        if (index < 0) return error('authoring.order-target', 'Explicit placement target is absent');
        model.decisions.splice(index, 0, copy(intent.table));
        continue;
      }
      if (intent.kind === 'table.replace') {
        const index = model.decisions.findIndex((table) => table.id === intent.id);
        if (index < 0 || intent.table.id !== intent.id) return error('authoring.stable-table', 'Table replacement must preserve its current identity');
        model.decisions[index] = copy(intent.table);
        continue;
      }
      if (intent.kind === 'table.delete') {
        const index = model.decisions.findIndex((table) => table.id === intent.id);
        if (index < 0) return error('authoring.target-absent', 'Decision target is absent');
        model.decisions.splice(index, 1);
        continue;
      }
      if (intent.kind === 'order' && intent.field === 'decisions') {
        if (intent.tableId !== undefined) return error('authoring.order-scope', 'Decision order addresses the model, not a table');
        if (
          intent.ids.length !== model.decisions.length ||
          new Set(intent.ids).size !== intent.ids.length ||
          intent.ids.some((id) => !model.decisions.some((table) => table.id === id))
        )
          return error('authoring.order-set', 'Order must contain the exact current stable identities');
        model.decisions = intent.ids.map((id) => model.decisions.find((table) => table.id === id)!) as DecisionModel['decisions'];
        continue;
      }
      const table = model.decisions.find((table) => table.id === intent.tableId);
      if (!table) return error('authoring.target-absent', 'Decision target is absent');
      if (intent.kind === 'rule.insert') {
        if (table.rules.some((rule) => rule.id === intent.rule.id)) return error('identity.duplicate-rule', 'Rule identity already exists');
        const index = intent.before ? table.rules.findIndex((rule) => rule.id === intent.before) : table.rules.length;
        if (index < 0) return error('authoring.order-target', 'Rule placement target is absent');
        table.rules.splice(index, 0, copy(intent.rule));
      } else if (intent.kind === 'rule.replace') {
        const index = table.rules.findIndex((rule) => rule.id === intent.id);
        if (index < 0 || intent.rule.id !== intent.id) return error('authoring.stable-rule', 'Rule replacement must preserve its current identity');
        table.rules[index] = copy(intent.rule);
      } else if (intent.kind === 'rule.delete') {
        const index = table.rules.findIndex((rule) => rule.id === intent.id);
        if (index < 0) return error('authoring.target-absent', 'Rule target is absent');
        table.rules.splice(index, 1);
      } else if (intent.kind === 'order') {
        if (intent.field === 'decisions') return error('authoring.order-scope', 'Table order addresses rules or columns');
        const rows = table[intent.field],
          idOf = (row: unknown) => (typeof row === 'string' ? row : String(Reflect.get(row as object, intent.field === 'inputs' ? 'name' : 'id')));
        if (
          intent.ids.length !== rows.length ||
          new Set(intent.ids).size !== intent.ids.length ||
          intent.ids.some((id) => !rows.some((row: (typeof rows)[number]) => idOf(row) === id))
        )
          return error('authoring.order-set', 'Order must contain exact current columns or rules');
        Reflect.set(
          table,
          intent.field,
          intent.ids.map((id) => rows.find((row: (typeof rows)[number]) => idOf(row) === id)),
        );
      }
    }
    const old = semanticIds(original),
      next = semanticIds(model);
    for (const id of next) if (!old.has(id) && used.has(id)) return error('authoring.retired-identity', 'A deleted semantic identity cannot be reused');
    model.baseRevision = baseRevision;
    model.revision = original.revision + 1;
    delete model.semanticHash;
    return validateDecisionAuthoring(model);
  } catch {
    return error('authoring.invalid-intent', 'The complete canonical edit could not be applied');
  }
}
