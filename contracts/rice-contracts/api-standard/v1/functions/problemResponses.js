const methods = ['get', 'put', 'post', 'delete', 'head', 'options', 'patch', 'trace'];
const requiredFields = ['type', 'title', 'status', 'detail', 'instance', 'code', 'correlation_id'];
const stringFields = ['type', 'title', 'detail', 'instance', 'code', 'correlation_id'];

function isProblemSchema(schema) {
  if (!schema || typeof schema !== 'object' || schema.type !== 'object' || !Array.isArray(schema.required)) return false;
  if (!requiredFields.every((field) => schema.required.includes(field))) return false;
  const properties = schema.properties;
  if (!properties || typeof properties !== 'object') return false;
  if (!stringFields.every((field) => properties[field]?.type === 'string')) return false;
  return properties.status?.type === 'integer' && properties.status.minimum <= 400 && properties.status.maximum >= 599;
}

function isErrorResponse(status) {
  const numericStatus = Number(status);
  return /^[45]XX$/.test(status) || Number.isInteger(numericStatus) && numericStatus >= 400 && numericStatus <= 599;
}

export default function problemResponses(operation, _options, { path }) {
  if (!operation || typeof operation !== 'object') return;
  const results = [];
  for (const [status, response] of Object.entries(operation.responses ?? {})) {
    if (!isErrorResponse(status)) continue;
    const problemSchema = response?.content?.['application/problem+json']?.schema;
    if (!isProblemSchema(problemSchema)) {
      results.push({
        message: `Error response ${status} must declare application/problem+json with the complete Rice problem schema.`,
        path: [...path, 'responses', status, 'content', 'application/problem+json', 'schema'],
      });
    }
  }
  return results;
}
