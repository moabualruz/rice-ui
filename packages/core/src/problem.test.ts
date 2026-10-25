import { expect, test } from 'vitest';

import { ApiError } from './client.js';
import { normalizeProblem } from './problem.js';
import { toLoadError } from './useLoad.js';

test('normalizes canonical Problem Details without dereferencing its type URI', () => {
  expect(
    normalizeProblem({
      type: 'https://errors.example.test/problems/rate-limited',
      title: 'Too many requests',
      status: 429,
      detail: 'Retry later',
      code: 'rate-limited',
      correlation_id: 'request-123',
    }),
  ).toEqual({
    type: 'https://errors.example.test/problems/rate-limited',
    title: 'Too many requests',
    status: 429,
    detail: 'Retry later',
    code: 'rate-limited',
    correlationId: 'request-123',
  });
  expect(normalizeProblem({ code: 'not-a-problem-details-object' })).toBeUndefined();
});

test('ApiError and shared load errors retain canonical problem type and code', () => {
  const error = new ApiError(429, { type: 'https://errors.example.test/rate-limit', title: 'Rate limited', detail: 'Slow down', code: 'rate-limited' });
  expect(error.message).toBe('Slow down');
  expect(toLoadError(error, false)).toMatchObject({
    status: 429,
    message: 'Slow down',
    problem: { type: 'https://errors.example.test/rate-limit', code: 'rate-limited' },
  });
});
