import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function responsePolicy(response) {
  const schema = response?.headers?.['Cache-Control']?.schema;
  if (typeof schema?.const === 'string') return schema.const;
  if (Array.isArray(schema?.enum) && schema.enum.length === 1 && typeof schema.enum[0] === 'string') return schema.enum[0];
  return undefined;
}

function responseKind(status) {
  if (/^[45]XX$/.test(status)) return 'error';
  const numericStatus = Number(status);
  if (!Number.isInteger(numericStatus)) return 'other';
  if (numericStatus >= 400 && numericStatus <= 599) return 'error';
  if (numericStatus >= 200 && numericStatus <= 299 || numericStatus === 304) return 'success';
  return 'other';
}

export default function cachePolicy(operation, _options, { path, rule }) {
  if (!operation || typeof operation !== 'object') return;
  const rulesetSource = rule.owner.source;
  if (!rulesetSource) throw new Error('Spectral ruleset source is unavailable');
  const rulesetPath = rulesetSource.startsWith('file:') ? fileURLToPath(rulesetSource) : rulesetSource;
  const cacheClasses = JSON.parse(readFileSync(resolve(dirname(rulesetPath), 'cache-classes.json'), 'utf8')).classes;
  const cacheClass = operation['x-rice-cache-class'];
  const expectedSuccess = cacheClasses[cacheClass]?.cacheControl;
  const results = [];
  if (!expectedSuccess) {
    results.push({
      message: `Operation has an unknown Rice cache class: ${cacheClass ?? '(missing)'}.`,
      path: [...path, 'x-rice-cache-class'],
    });
    return results;
  }
  for (const [status, response] of Object.entries(operation.responses ?? {})) {
    const kind = responseKind(status);
    const expected = kind === 'error' ? 'no-store' : kind === 'success' ? expectedSuccess : undefined;
    if (expected === undefined) continue;
    if (responsePolicy(response) !== expected) {
      results.push({
        message: `Response ${status} must declare Cache-Control ${expected}.`,
        path: [...path, 'responses', status, 'headers', 'Cache-Control'],
      });
    }
  }
  return results;
}
