import { canonicalJson, MODEL_BOUNDS, type WorkflowModel } from '@moabualruz/rice-flow-model';
import type { Presentation, SourceMapping } from './types.js';

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).every((key) => keys.includes(key)) && keys.every((key) => key in value);
const bytes = (value: unknown) => {
  let count = 0;
  for (const char of canonicalJson(value)) {
    const code = char.codePointAt(0)!;
    count += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
  }
  return count;
};
export function presentationValid(value: unknown, model: WorkflowModel): value is Presentation {
  if (
    !object(value) ||
    !exact(value, ['positions', 'labels', 'viewport', 'collapsed']) ||
    !object(value.positions) ||
    !object(value.labels) ||
    !object(value.viewport) ||
    !exact(value.viewport, ['x', 'y', 'zoom']) ||
    !Array.isArray(value.collapsed)
  )
    return false;
  const ids = new Set(model.nodes.map((node) => node.id)),
    finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
  return (
    Object.entries(value.positions).every(([id, point]) => ids.has(id) && object(point) && exact(point, ['x', 'y']) && finite(point.x) && finite(point.y)) &&
    Object.entries(value.labels).every(([id, label]) => ids.has(id) && typeof label === 'string' && label.length <= MODEL_BOUNDS['workflow.model.maxLabelChars']) &&
    finite(value.viewport.x) &&
    finite(value.viewport.y) &&
    finite(value.viewport.zoom) &&
    (value.viewport.zoom as number) >= 0.1 &&
    (value.viewport.zoom as number) <= 4 &&
    value.collapsed.every((id) => typeof id === 'string' && ids.has(id)) &&
    new Set(value.collapsed).size === value.collapsed.length &&
    bytes(value) <= MODEL_BOUNDS['workflow.layout.maxJsonBytes']
  );
}
export function sourcesValid(value: unknown, model: WorkflowModel): value is readonly SourceMapping[] {
  if (!Array.isArray(value) || value.length > 150) return false;
  const ids = new Set(model.nodes.map((node) => node.id));
  return (
    value.every(
      (item) =>
        object(item) &&
        exact(item, ['resource', 'revision', 'sha256', 'nodeIds']) &&
        typeof item.resource === 'string' &&
        item.resource.length > 0 &&
        item.resource.length <= 2048 &&
        typeof item.revision === 'string' &&
        item.revision.length > 0 &&
        item.revision.length <= 128 &&
        typeof item.sha256 === 'string' &&
        /^[a-f0-9]{64}$/.test(item.sha256) &&
        Array.isArray(item.nodeIds) &&
        item.nodeIds.length <= 150 &&
        item.nodeIds.every((id) => typeof id === 'string' && ids.has(id)) &&
        new Set(item.nodeIds).size === item.nodeIds.length,
    ) && bytes(value) <= 65536
  );
}
