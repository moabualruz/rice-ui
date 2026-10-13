import { ApiError, parseApiErrorObject, useLoad } from '@moabualruz/rice-ui-core';
import { act, renderHook } from '@testing-library/react-native';

// useLoad's structured failure on the React Native runtime (ticket 27); the web runtime is covered in core.
const body = { class: 'denied', code: 'scope-missing', message: 'The caller lacks a required scope.', correlationId: 'corr-01HZX3', requiredScopes: ['review:report:write'] };

test('loadError exposes code, class, correlation id and retryable on native', async () => {
  const { result } = await renderHook(() => useLoad(() => Promise.reject(new ApiError(403, body)), []));
  await act(async () => {});
  expect(result.current.error).toContain('The caller lacks a required scope.');
  expect(result.current.loadError).toMatchObject({ status: 403, class: 'denied', code: 'scope-missing', correlationId: 'corr-01HZX3', retryable: false });
});

test('a contract retry word makes a failure retryable on native, and the parser keeps unknown fields', async () => {
  jest.useFakeTimers();
  const retry = {
    class: 'unavailable-backend',
    code: 'store-unreachable',
    message: 'The shared store did not answer.',
    correlationId: 'corr-01HZX5',
    retry: { retryable: true, afterSeconds: 1 },
    note: 'x',
  };
  expect(parseApiErrorObject(retry)?.extra).toEqual({ note: 'x' });
  const load = jest.fn().mockRejectedValueOnce(new ApiError(503, retry)).mockResolvedValueOnce('ok');
  const { result } = await renderHook(() => useLoad(load, []));
  await act(async () => {});
  expect(result.current.loadError).toMatchObject({ code: 'store-unreachable', retryable: true, retryAfterMs: 1000 });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1000);
  });
  expect(result.current.data).toBe('ok');
  expect(result.current.loadError).toBeNull();
  jest.useRealTimers();
});
