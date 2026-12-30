import { act, renderHook, waitFor } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import valuesSchema from '../test/fixtures/config/values.schema.json' with { type: 'json' };
import fixture from '../test/fixtures/config/wizard-five-step.json' with { type: 'json' };
import { ajvValidator } from './ajv.js';
import { buildFields, type ConfigProblem, type JsonSchemaNode } from './config.js';
import { createDraftStore, type DraftStorage } from './draftStore.js';
import { useConfigForm, useWizard } from './useConfigForm.js';
import type { WizardStep } from './wizard.js';

const fields = buildFields(fixture.schema as never, valuesSchema as JsonSchemaNode, fixture.effective as never);
const validator = ajvValidator(valuesSchema as JsonSchemaNode);
const steps = fixture.steps as WizardStep[];
const answers = fixture.answers as Record<string, unknown>;

describe('useConfigForm', () => {
  test('partial initial values never show inherited fields in forms or wizards', () => {
    const key = '__proto__';
    const options = { fields, steps, initial: {} };
    const { result } = renderHook(() => [useConfigForm(options), useWizard(options)]);
    for (const form of result.current) expect(form.values[key]).toBeUndefined();
    act(() => {
      for (const form of result.current) form.set('other', 'value');
    });
    for (const form of result.current) expect(form.values[key]).toBeUndefined();
  });

  test('a __proto__ field survives validation and change preview', () => {
    const key = '__proto__';
    const fields = buildFields({ product: 'example', configSchemaVersion: '1', keys: [{ key, type: 'string', secret: false, default: 'blue' }] });
    const validator = vi.fn(() => []);
    const { result } = renderHook(() => useConfigForm({ fields, validator }));
    expect(result.current.values[key]).toBe('blue');
    act(() => result.current.set(key, 'green'));
    expect(validator).toHaveBeenLastCalledWith({ [key]: 'green' });
    expect(result.current.changes).toEqual([{ key, kind: 'changed', before: 'blue', after: 'green' }]);
    const empty = renderHook(() => useConfigForm({ fields, initial: {} }));
    expect(Object.hasOwn(empty.result.current.typed, key)).toBe(false);
    act(() => empty.result.current.set(key, 'green'));
    expect(empty.result.current.changes).toEqual([{ key, kind: 'added', after: 'green' }]);
  });

  test('starts from the effective values, validates on change and plans the difference', () => {
    const { result } = renderHook(() => useConfigForm({ fields, validator }));
    expect(result.current.values['server.listen']).toBe('127.0.0.1:8080');
    expect(result.current.dirty).toBe(false);
    expect(result.current.changes).toEqual([]);
    act(() => result.current.set('retention.reportsDays', '0'));
    expect(result.current.hasErrors).toBe(true);
    expect(result.current.problemsFor('retention.reportsDays').map((p) => p.code)).toEqual(['schema-minimum']);
    act(() => result.current.set('retention.reportsDays', '120'));
    expect(result.current.hasErrors).toBe(false);
    expect(result.current.dirty).toBe(true);
    expect(result.current.changes).toEqual([{ key: 'retention.reportsDays', kind: 'changed', before: 90, after: 120 }]);
    act(() => result.current.reset());
    expect(result.current.dirty).toBe(false);
  });
  test('a raw credential is a problem on its field, absent from the typed document and the plan', () => {
    const canary = fixture.invalid['forge.apiToken'];
    const { result } = renderHook(() => useConfigForm({ fields, validator }));
    act(() => result.current.set('forge.apiToken', canary));
    expect(result.current.problemsFor('forge.apiToken').map((p) => p.code)).toEqual(['secret-not-a-reference']);
    expect(JSON.stringify([result.current.typed, result.current.problems, result.current.changes])).not.toContain(canary);
  });
  test('a severity change renews a server answer after editing', () => {
    const warning: ConfigProblem = { key: 'retention.reportsDays', code: 'bound', severity: 'warning', message: 'Check limit' };
    const { result, rerender } = renderHook((problem: ConfigProblem) => useConfigForm({ fields, serverProblems: [problem] }), { initialProps: warning });
    act(() => result.current.set('retention.reportsDays', '120'));
    expect(result.current.problems).toEqual([]);
    rerender({ ...warning, severity: 'error' });
    expect(result.current.hasErrors).toBe(true);
  });

  test('the strongest problem supplies the message', () => {
    const warning: ConfigProblem = { key: 'retention.reportsDays', code: 'bound', severity: 'warning', message: 'Check limit' };
    const error: ConfigProblem = { ...warning, severity: 'error', message: 'Limit exceeded' };
    for (const [local, server] of [
      [warning, error],
      [error, warning],
    ] as const) {
      const { result } = renderHook(() => useConfigForm({ fields, validator: () => [local], serverProblems: [server] }));
      expect(result.current.hasErrors).toBe(true);
      expect(result.current.problems).toEqual([error]);
    }
  });

  test('a parent that keeps the changes in its state settles, with and without server problems', () => {
    for (const problems of [undefined, () => [{ code: 'bad-address', key: 'server.listen', message: 'No.', severity: 'error' as const }]]) {
      let calls = 0;
      const { unmount } = renderHook(() => {
        const [, keep] = useState<unknown>(null);
        const { changes } = useConfigForm({ fields, validator, serverProblems: problems?.() });
        useEffect(() => {
          if (++calls < 20) keep(changes.slice());
        }, [changes]);
      });
      expect(calls).toBeLessThan(5);
      unmount();
    }
  });

  test('server problems are shown until the field they name changes', () => {
    const server: ConfigProblem[] = [{ code: 'bad-address', key: 'server.listen', message: 'The listen address is not host:port.', severity: 'error' }];
    const { result } = renderHook(() => useConfigForm({ fields, validator, serverProblems: server }));
    expect(result.current.problemsFor('server.listen').map((p) => p.code)).toEqual(['bad-address']);
    act(() => result.current.set('server.listen', '0.0.0.0:1'));
    expect(result.current.problemsFor('server.listen')).toEqual([]);
  });
  test.each([
    ['form', (server: ConfigProblem[]) => useConfigForm({ fields, validator, serverProblems: server })],
    ['wizard', (server: ConfigProblem[]) => useWizard({ fields, steps, validator, serverProblems: server })],
  ])('a new answer of the server counts for a field that was edited before (%s)', (_name, use) => {
    const answer = (message: string): ConfigProblem[] => [{ code: 'bad-address', key: 'server.listen', message, severity: 'error' }];
    const { result, rerender } = renderHook(({ server }) => use(server), { initialProps: { server: [] as ConfigProblem[] } });
    act(() => result.current.set('server.listen', '0.0.0.0:1'));
    rerender({ server: answer('Port 1 is taken.') });
    expect(result.current.problemsFor('server.listen').map((p) => p.message)).toEqual(['Port 1 is taken.']);
    act(() => result.current.set('server.listen', '0.0.0.0:2'));
    expect(result.current.problemsFor('server.listen')).toEqual([]);
    // The same answer in a new array is no new answer: the page only rendered again.
    rerender({ server: answer('Port 1 is taken.') });
    expect(result.current.problemsFor('server.listen')).toEqual([]);
    rerender({ server: answer('Port 2 is taken.') });
    expect(result.current.problemsFor('server.listen').map((p) => p.message)).toEqual(['Port 2 is taken.']);
  });
  test('the same server problem and local problem are not shown twice', () => {
    const server: ConfigProblem[] = [{ code: 'schema-minimum', key: 'retention.reportsDays', message: 'Server says no.', severity: 'error' }];
    const { result } = renderHook(() => useConfigForm({ fields, validator, serverProblems: server, initial: { 'retention.reportsDays': '0' } }));
    expect(result.current.problemsFor('retention.reportsDays')).toHaveLength(1);
  });
});

describe('useWizard', () => {
  test('switching draft subjects resets edits and resumes only the new subject', async () => {
    const data = new Map<string, string>();
    const storage: DraftStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const second = createDraftStore('second', storage);
    await second.save({ version: 1, index: 1, reached: 1, values: { y: 'saved' } });
    const { result, rerender } = renderHook((subject) => useWizard({ fields, steps, initial: { x: subject, y: '' }, draft: createDraftStore(subject, () => storage) }), {
      initialProps: 'first',
    });
    await waitFor(() => expect(result.current.loadingDraft).toBe(false));
    act(() => result.current.set('x', 'first edit'));
    expect(result.current.values.x).toBe('first edit');
    rerender('second');
    await waitFor(() => expect(result.current.loadingDraft).toBe(false));
    expect(result.current.values).toEqual({ x: 'second', y: 'saved' });
    expect(result.current.index).toBe(1);
    act(() => result.current.set('y', 'second edit'));
    await waitFor(async () => expect((await second.load())?.values).toEqual({ y: 'second edit' }));
  });

  test('changing backing storage also resets the current step before rendering a shorter wizard', async () => {
    const first = createDraftStore('same', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
    const second = createDraftStore('same', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
    const { result, rerender } = renderHook(
      (draft) => {
        const wizard = useWizard({ draft, fields, steps: draft === first ? steps : steps.slice(0, 1) });
        return { ...wizard, title: wizard.step.title };
      },
      { initialProps: first },
    );
    await waitFor(() => expect(result.current.loadingDraft).toBe(false));
    act(() => result.current.next());
    expect(result.current.index).toBe(1);
    rerender(second);
    await waitFor(() => expect(result.current.loadingDraft).toBe(false));
    expect(result.current.index).toBe(0);
  });
  test('walks the five steps with the golden answers, guards while dirty and reports the plan on finish', async () => {
    const onFinish = vi.fn();
    const { result } = renderHook(() => useWizard({ fields, steps, validator, onFinish }));
    expect(result.current.index).toBe(0);
    expect(result.current.statuses).toEqual(['current', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
    expect(result.current.confirmLeave).toBe(false);
    for (let i = 0; i < steps.length; i++) {
      for (const key of (result.current.step as WizardStep).keys) if (key in answers) act(() => result.current.set(key, answers[key]));
      expect(result.current.confirmLeave).toBe(true);
      expect(result.current.canNext).toBe(true);
      act(() => result.current.next());
    }
    expect(result.current.finished).toBe(true);
    expect(result.current.confirmLeave).toBe(false);
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(onFinish.mock.calls[0]?.[0]).toEqual(fixture.expected.typed);
    expect(onFinish.mock.calls[0]?.[1]).toEqual(fixture.expected.changes);
  });
  test('next is blocked by an error on the current step and back and go move freely', () => {
    const { result } = renderHook(() => useWizard({ fields, steps, validator }));
    act(() => result.current.next());
    act(() => result.current.set('retention.reportsDays', '0'));
    expect(result.current.canNext).toBe(false);
    act(() => result.current.next());
    expect(result.current.index).toBe(1);
    expect(result.current.statuses[1]).toBe('current');
    act(() => result.current.back());
    expect(result.current.index).toBe(0);
    expect(result.current.statuses[1]).toBe('error');
    act(() => result.current.go(4));
    expect(result.current.index).toBe(0);
    act(() => result.current.reset());
    expect(result.current.dirty).toBe(false);
  });
  test('saves a draft after an edit and resumes from it, with the step and the values', async () => {
    const data = new Map<string, string>();
    const storage: DraftStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const first = renderHook(() => useWizard({ fields, steps, validator, draft: createDraftStore('d', storage) }));
    await waitFor(() => expect(first.result.current.loadingDraft).toBe(false));
    expect(first.result.current.resumed).toBe(false);
    act(() => first.result.current.set('server.listen', '0.0.0.0:7450'));
    act(() => first.result.current.next());
    await waitFor(() => expect(JSON.parse(data.get('d') ?? '{}')).toMatchObject({ index: 1, values: { 'server.listen': '0.0.0.0:7450' } }));
    first.unmount();

    const second = renderHook(() => useWizard({ fields, steps, validator, draft: createDraftStore('d', storage) }));
    await waitFor(() => expect(second.result.current.resumed).toBe(true));
    expect(second.result.current.index).toBe(1);
    expect(second.result.current.values['server.listen']).toBe('0.0.0.0:7450');
    act(() => second.result.current.reset());
  });
  test('finishing clears the draft', async () => {
    const data = new Map<string, string>();
    const storage: DraftStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const { result } = renderHook(() => useWizard({ fields, steps, validator, draft: createDraftStore('d', storage) }));
    await waitFor(() => expect(result.current.loadingDraft).toBe(false));
    for (let i = 0; i < steps.length; i++) act(() => result.current.next());
    await waitFor(() => expect(result.current.finished).toBe(true));
    await waitFor(() => expect(data.has('d')).toBe(false));
  });
  test('a storage that always throws leaves a working wizard, a memory draft and a degraded flag', async () => {
    const broken: DraftStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const { result } = renderHook(() => useWizard({ fields, steps, validator, draft: createDraftStore('d', broken) }));
    await waitFor(() => expect(result.current.loadingDraft).toBe(false));
    act(() => result.current.set('server.listen', '0.0.0.0:7450'));
    act(() => result.current.next());
    await waitFor(() => expect(result.current.draftDegraded).toBe(true));
    expect(result.current.index).toBe(1);
  });
  test('a raw credential typed into the secret field is never written to the draft', async () => {
    const canary = fixture.invalid['forge.apiToken'];
    const data = new Map<string, string>();
    const storage: DraftStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const { result } = renderHook(() => useWizard({ fields, steps, validator, draft: createDraftStore('d', storage) }));
    await waitFor(() => expect(result.current.loadingDraft).toBe(false));
    act(() => result.current.set('forge.apiToken', canary));
    act(() => result.current.set('server.listen', '0.0.0.0:7450'));
    await waitFor(() => expect(data.get('d')).toContain('0.0.0.0:7450'));
    expect([...data.values()].join('')).not.toContain(canary);
  });
});
