import assert from 'node:assert/strict';
import { canonicalJson, sha256Hex, validateDecisionModel } from '@moabualruz/rice-flow-model';
import { onTestFinished, test } from 'vitest';
import { applyDecisionIntents, DecisionEditor, decisionIdentity, decisionTests, documentDigest, semanticIds } from '../src/decision/index.ts';
import { decisionModel } from './fixtures/models.mjs';

const clone = (value) => JSON.parse(JSON.stringify(value)),
  actions = ['edit', 'save', 'validate', 'simulate', 'request-review', 'review', 'publish', 'activate', 'rollback', 'inspect'],
  types = ['boolean', 'string', 'enum', 'integer', 'money-exact-decimal', 'instant', 'local-date', 'time-zone'],
  newIds = () => {
    let value = 0;
    return () => '00000000-0000-4000-8000-' + String(++value).padStart(12, '0');
  },
  tick = () => new Promise((resolve) => setImmediate(resolve));
function context() {
  assert.equal(validateDecisionModel(decisionModel).status, 'valid', 'the actual owning codec must admit the intended synthetic model before behavior');
  return {
    scopeKey: 'synthetic/staff/decision',
    namespace: 'synthetic.protected.decision',
    configurationId: 'cfg.synthetic.decision',
    configurationRevision: 8,
    serverRevision: decisionModel.revision,
    actorPrincipalId: 'synthetic.reviewer',
    model: clone(decisionModel),
    sources: [],
    capability: { status: 'current', allowed: actions, offlineEditing: false },
    catalogue: {
      status: 'current',
      reference: 'catalogue.synthetic.exact',
      profile: clone(decisionModel.profile),
      evaluator: clone(decisionModel.evaluator),
      hitPolicies: ['UNIQUE', 'FIRST'],
      tests: decisionTests,
      types,
    },
  };
}
function storage() {
  const rows = new Map();
  return {
    rows,
    port: {
      getItem: async (key) => rows.get(key) ?? null,
      setItem: async (key, value) => {
        rows.set(key, value);
      },
      removeItem: async (key) => {
        rows.delete(key);
      },
    },
  };
}
function prepared(input, reference = 'prepared.synthetic.1') {
  return {
    action: input.request.action,
    binding: input.binding,
    reference,
    policyReference: 'policy.synthetic.exact',
    allowed: true,
    reason: 'synthetic unit port',
    authorPrincipalId: 'synthetic.author',
    actorPrincipalId: 'synthetic.reviewer',
    independence: { status: 'current', reference: 'independent.synthetic', reviewerPrincipalId: 'synthetic.reviewer', required: true },
    validationReference: 'validation.synthetic',
    simulationReferences: ['simulation.synthetic'],
    candidate: { reference: 'candidate.synthetic', semanticHash: input.binding.semanticHash, frozen: true },
    release: { reference: 'release.synthetic', semanticHash: input.binding.semanticHash, eligible: true },
    impact: { reference: 'impact.synthetic', status: 'current', summary: 'Synthetic local port fixture only' },
    expectedActiveGeneration: 3,
  };
}
// Resource-free production classes/codec controls with explicitly synthetic private service ports.
// These fixtures never certify current authority, evaluator conformance, installed storage, native ABI/device or live release readiness.
test('web/native equivalent grouped decision commands preserve exact canonical semantics, stable IDs and First order', () => {
  const web = new DecisionEditor(context(), newIds()),
    native = new DecisionEditor(context(), newIds()),
    table = clone(decisionModel.decisions[0]);
  table.id = web.mintId('table');
  assert.equal(table.id, native.mintId('table'));
  table.name = 'قرار اختبار';
  for (const editor of [web, native]) {
    editor.propose({ kind: 'table', value: table });
    assert.equal(editor.applyProposal(), true);
    assert.equal(validateDecisionModel(editor.snapshot().model).status, 'valid');
  }
  const selected = web.snapshot().model.decisions.find((table) => table.hitPolicy === 'FIRST'),
    ids = [...selected.rules.map((rule) => rule.id)].reverse();
  for (const editor of [web, native]) assert.equal(editor.apply('Explicit priority', [{ kind: 'order', tableId: selected.id, field: 'rules', ids }]), true);
  assert.equal(canonicalJson(web.snapshot().model), canonicalJson(native.snapshot().model));
  assert.equal(web.snapshot().semanticHash, native.snapshot().semanticHash);
  const before = web.snapshot().semanticHash;
  web.layout({ ...web.snapshot().presentation, displaySort: 'name' });
  assert.equal(web.snapshot().semanticHash, before);
  assert.deepEqual(
    web
      .snapshot()
      .model.decisions.find((table) => table.id === selected.id)
      .rules.map((rule) => rule.id),
    ids,
  );
  assert.equal(web.apply('Delete explicit table', [{ kind: 'table.delete', id: table.id }]), true);
  assert.equal(web.apply('Retired identity cannot reappear', [{ kind: 'table.insert', table }]), false);
  assert.equal(web.snapshot().diagnostics[0].code, 'authoring.retired-identity');
  web.undo();
  assert.ok(web.snapshot().model.decisions.some((old) => old.id === table.id));
  web.redo();
  assert.equal(
    web.snapshot().model.decisions.some((old) => old.id === table.id),
    false,
  );
});
test('held-inputs before decision dispatch stays held and cannot restore a phantom unknown operation', async () => {
  const saved = storage();
  let held = true,
    dispatches = 0,
    lookups = 0;
  const editor = new DecisionEditor(context(), newIds(), {
    storage: saved.port,
    save: async (input) => {
      if (held) return { status: 'held', operationId: input.operationId, binding: input.binding, reason: 'held-inputs', dispatched: false };
      dispatches++;
      return { status: 'unknown', operationId: input.operationId, binding: input.binding };
    },
    lookup: async () => {
      lookups++;
      throw Error('not dispatched');
    },
  });
  editor.layout({ ...editor.snapshot().presentation, labels: { example: 'Retained input' } });
  const before = clone(editor.snapshot().model);
  await editor.save();
  await tick();
  assert.equal(editor.snapshot().operation.status, 'held');
  assert.equal(editor.snapshot().operation.dispatched, false);
  assert.equal(editor.snapshot().dirty, true);
  assert.deepEqual(editor.snapshot().model, before);
  assert.equal(dispatches, 0);
  assert.equal(editor.allowed('save'), true);
  assert.equal(JSON.parse(saved.rows.get(context().namespace)).pending, null);
  await editor.lookup();
  assert.equal(lookups, 0);
  const restarted = new DecisionEditor(context(), newIds(), { storage: saved.port });
  await restarted.recover();
  assert.equal(restarted.snapshot().operation, null);
  held = false;
  await editor.save();
  assert.equal(dispatches, 1);
  assert.equal(editor.snapshot().operation.status, 'unknown');
  assert.equal(editor.allowed('save'), false);
});
for (const immediateRetry of [false, true])
  test('cancelling a decision save during private persistence fences that invocation, immediate retry: ' + immediateRetry, async () => {
    const saved = storage();
    let releaseWrite, writeStarted;
    const delayed = new Promise((resolve) => {
        releaseWrite = resolve;
      }),
      started = new Promise((resolve) => {
        writeStarted = resolve;
      }),
      dispatches = [];
    let first = true;
    const editor = new DecisionEditor(context(), newIds(), {
      storage: {
        ...saved.port,
        setItem: async (key, value) => {
          if (first) {
            first = false;
            writeStarted();
            await delayed;
          }
          await saved.port.setItem(key, value);
        },
      },
      save: async (input) => {
        input.onDispatch();
        dispatches.push(input.operationId);
        return { status: 'unknown', operationId: input.operationId, binding: input.binding };
      },
    });
    const cancelled = editor.save();
    await started;
    const cancelledId = editor.snapshot().operation.operationId;
    editor.cancel();
    assert.equal(editor.snapshot().operation.status, 'unknown');
    assert.equal(editor.allowed('save'), false);
    if (immediateRetry) {
      await editor.save();
      assert.equal(editor.snapshot().operation.operationId, cancelledId);
      assert.deepEqual(dispatches, []);
    }
    releaseWrite();
    await cancelled;
    await tick();
    assert.deepEqual(dispatches, []);
    assert.equal(editor.snapshot().operation.status, 'held');
    assert.equal(JSON.parse(saved.rows.get(context().namespace)).pending, null);
    const later = editor.save(),
      laterId = editor.snapshot().operation.operationId;
    await later;
    await tick();
    assert.notEqual(laterId, cancelledId);
    assert.deepEqual(dispatches, [laterId]);
    assert.equal(editor.snapshot().operation.operationId, laterId);
    assert.equal(editor.snapshot().operation.status, 'unknown');
    assert.equal(JSON.parse(saved.rows.get(context().namespace)).pending.operationId, laterId);
  });
test('cancelled decision retains its original target until protected undispatched closure and fences delayed callbacks', async () => {
  const inputs = [],
    dispatches = [],
    saved = storage();
  let lookedUp;
  const editor = new DecisionEditor(context(), newIds(), {
    storage: saved.port,
    save: async (input) => {
      inputs.push(input);
      if (inputs.length === 1) return new Promise(() => {});
      input.onDispatch();
      dispatches.push(input.operationId);
      return { status: 'unknown', operationId: input.operationId, binding: input.binding };
    },
    lookup: async (_scope, id) => {
      lookedUp = id;
      return inputs.length === 1
        ? { status: 'held', operationId: id, binding: inputs[0].binding, reason: 'released-undispatched', dispatched: false }
        : { status: 'pending', operationId: id, binding: inputs[1].binding };
    },
  });
  const cancelled = editor.save();
  await tick();
  editor.cancel();
  await cancelled;
  assert.equal(editor.snapshot().operation.status, 'unknown');
  await editor.save();
  assert.equal(inputs.length, 1);
  assert.throws(() => inputs[0].onDispatch(), /cancelled/);
  await editor.lookup();
  assert.equal(lookedUp, inputs[0].operationId);
  assert.equal(editor.snapshot().operation.status, 'held');
  await editor.save();
  await editor.lookup();
  assert.deepEqual(dispatches, [inputs[1].operationId]);
  assert.equal(lookedUp, inputs[1].operationId);
  assert.equal(editor.snapshot().operation.status, 'pending');
});
for (const status of ['pending', 'unknown'])
  test('cancelling a dispatched decision save retains its ' + status + ' lookup target', async () => {
    const saved = storage();
    let original, lookedUp;
    const editor = new DecisionEditor(context(), newIds(), {
      storage: saved.port,
      save: async (input) => {
        input.onDispatch();
        original = input;
        return { status, operationId: input.operationId, binding: input.binding };
      },
      lookup: async (_scope, id) => {
        lookedUp = id;
        return {
          status: 'completed',
          operationId: id,
          binding: original.binding,
          outcome: 'saved',
          reference: 'synthetic.cancel-readback',
          readback: 'confirmed',
          current: context(),
        };
      },
    });
    await editor.save();
    editor.cancel();
    assert.equal(editor.allowed('save'), false);
    await editor.lookup();
    assert.equal(lookedUp, original.operationId);
    assert.equal(editor.snapshot().operation.status, 'completed');
    assert.equal(editor.allowed('save'), true);
  });
test('decision timeout after entering the save owner retains recovery even before the dispatch callback', async () => {
  for (const dispatch of [false, true]) {
    const saved = storage(),
      editor = new DecisionEditor(context(), newIds(), {
        storage: saved.port,
        requestTimeoutMs: 10,
        save: async (input) => {
          if (dispatch) input.onDispatch?.();
          return new Promise(() => {});
        },
      });
    await editor.save();
    await tick();
    assert.equal(editor.snapshot().operation.status, 'unknown');
    assert.equal(editor.allowed('save'), false);
    assert.equal(JSON.parse(saved.rows.get(context().namespace)).pending.operationId, editor.snapshot().operation.operationId);
  }
});
test('cancelling a decision governance commit during private persistence prevents dispatch and permits a later commit', async () => {
  const saved = storage(),
    request = { action: 'request-review', verdict: null, releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'Synthetic exact target' },
    commits = [];
  let releaseWrite,
    writeStarted,
    first = true;
  const delayed = new Promise((resolve) => {
      releaseWrite = resolve;
    }),
    started = new Promise((resolve) => {
      writeStarted = resolve;
    }),
    editor = new DecisionEditor(context(), newIds(), {
      storage: {
        ...saved.port,
        setItem: async (key, value) => {
          if (first) {
            first = false;
            writeStarted();
            await delayed;
          }
          await saved.port.setItem(key, value);
        },
      },
      prepareGovernance: async (input) => prepared(input),
      commitGovernance: async (input) => {
        commits.push(input.operationId);
        return { status: 'unknown', operationId: input.operationId, binding: input.preparation.binding };
      },
    });
  await editor.prepareGovernance(request);
  const cancelled = editor.commitGovernance();
  await started;
  const cancelledId = editor.snapshot().operation.operationId;
  editor.cancel();
  assert.equal(editor.snapshot().operation.status, 'unknown');
  releaseWrite();
  await cancelled;
  await tick();
  const held = editor.snapshot().operation;
  assert.equal(held.status, 'held');
  assert.equal(held.dispatched, false);
  assert.deepEqual(commits, []);
  assert.equal(JSON.parse(saved.rows.get(context().namespace)).pending, null);
  await editor.commitGovernance();
  assert.equal(commits.length, 1);
  assert.notEqual(commits[0], cancelledId);
  assert.equal(editor.snapshot().operation.status, 'unknown');
});
test('cancelling a dispatched decision governance commit preserves its lookup target', async () => {
  const request = { action: 'request-review', verdict: null, releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'Synthetic exact target' };
  let original, lookedUp;
  const editor = new DecisionEditor(context(), newIds(), {
    storage: storage().port,
    prepareGovernance: async (input) => prepared(input),
    commitGovernance: async (input) => {
      original = input;
      return new Promise(() => {});
    },
    lookup: async (_scope, id) => {
      lookedUp = id;
      return {
        status: 'completed',
        operationId: id,
        binding: original.preparation.binding,
        outcome: 'request-review',
        reference: 'synthetic.cancel-readback',
        readback: 'confirmed',
      };
    },
  });
  await editor.prepareGovernance(request);
  const commit = editor.commitGovernance();
  await tick();
  editor.cancel();
  await commit;
  assert.equal(editor.snapshot().operation.status, 'unknown');
  await editor.lookup();
  assert.equal(lookedUp, original.operationId);
  assert.equal(editor.snapshot().operation.status, 'completed');
});
test('an invalid governance readback retains the dispatched operation for lookup', async () => {
  const request = { action: 'request-review', verdict: null, releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'Synthetic exact target' };
  let submitted;
  const editor = new DecisionEditor(context(), newIds(), {
    storage: storage().port,
    prepareGovernance: async (input) => prepared(input),
    commitGovernance: async (input) => {
      submitted = input;
      return {
        status: 'completed',
        operationId: input.operationId,
        binding: input.preparation.binding,
        outcome: 'publish',
        reference: 'synthetic.unexpected-readback',
        readback: 'confirmed',
      };
    },
    lookup: async (_scope, id) => {
      assert.equal(id, submitted.operationId);
      return {
        status: 'completed',
        operationId: id,
        binding: submitted.preparation.binding,
        outcome: request.action,
        reference: 'synthetic.confirmed-readback',
        readback: 'confirmed',
      };
    },
  });

  await editor.prepareGovernance(request);
  await editor.commitGovernance();
  assert.equal(editor.snapshot().operation.status, 'unknown');
  assert.equal(editor.snapshot().operation.operationId, submitted.operationId);
  assert.equal(editor.snapshot().error, 'decision.operation-unknown');

  await editor.lookup();
  assert.equal(editor.snapshot().operation.status, 'completed');
  assert.equal(editor.snapshot().operation.outcome, request.action);
  assert.equal(editor.snapshot().error, null);
});
test('superseded current review preparation refuses dispatch and UNKNOWN reconciliation uses the same original operation', async () => {
  const saved = storage();
  let reference = 'prepared.synthetic.1',
    commits = 0,
    lookupId = null,
    submitted = null;
  const editor = new DecisionEditor(context(), newIds(), {
    storage: saved.port,
    prepareGovernance: async (input) => prepared(input, reference),
    commitGovernance: async (input) => {
      commits++;
      submitted = input;
      return { status: 'unknown', operationId: input.operationId, binding: input.preparation.binding };
    },
    lookup: async (_scope, id) => {
      lookupId = id;
      return { status: 'completed', operationId: id, binding: submitted.preparation.binding, reference: 'readback.synthetic.confirmed', readback: 'confirmed', outcome: 'review' };
    },
  });
  const request = { action: 'review', verdict: 'approve', releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'Synthetic exact target' };
  await editor.prepareGovernance(request);
  reference = 'prepared.synthetic.2';
  await editor.commitGovernance();
  assert.equal(commits, 0);
  assert.equal(editor.snapshot().error, 'decision.stale-preparation');
  await editor.commitGovernance();
  assert.equal(commits, 1);
  assert.equal(editor.snapshot().operation.status, 'unknown');
  const id = editor.snapshot().operation.operationId;
  editor.raw('reason', 'Changed entered reason');
  assert.equal(editor.snapshot().preparation, null);
  await editor.lookup();
  assert.equal(lookupId, id);
  assert.equal(editor.snapshot().operation.status, 'completed');
  assert.equal(editor.snapshot().operation.outcome, 'review');
  const self = new DecisionEditor({ ...context(), actorPrincipalId: 'synthetic.author' }, newIds(), {
    storage: saved.port,
    prepareGovernance: async (input) => ({ ...prepared(input), actorPrincipalId: 'synthetic.author' }),
    commitGovernance: async () => {
      throw new Error('must not dispatch');
    },
  });
  await self.prepareGovernance(request);
  assert.equal(self.snapshot().preparation, null);
  assert.equal(self.snapshot().error, 'decision.independent-review-required');
});
test('simulation binds exact facts/scenario/hash and stale responses never clear a newer model or create release authority', async () => {
  let finish, captured;
  const editor = new DecisionEditor(context(), newIds(), {
      simulate: (input) => {
        captured = input;
        return new Promise((resolve) => {
          finish = resolve;
        });
      },
    }),
    scenario = { id: 'scenario.synthetic', version: '1', sha256: 'a'.repeat(64) },
    run = editor.simulate({ risk: 'synthetic' }, scenario);
  await tick();
  assert.equal(captured.factsHash, documentDigest({ risk: 'synthetic' }));
  assert.equal(editor.apply('Recorded source zone', [{ kind: 'context', context: { clock: 'recorded-decision-instant', zone: 'Asia/Amman' } }]), true);
  finish({ binding: captured.binding, scenario, factsHash: captured.factsHash, reference: 'simulation.synthetic', provenance: 'SIMULATED', status: 'held', trace: [] });
  await run;
  assert.equal(editor.snapshot().simulation, null);
  assert.equal(editor.snapshot().preparation, null);
  const wrong = new DecisionEditor(context(), newIds(), {
    simulate: async (input) => ({
      binding: input.binding,
      scenario: input.scenario,
      factsHash: 'b'.repeat(64),
      reference: 'simulation.wrong',
      provenance: 'SIMULATED',
      status: 'passed',
      trace: [],
    }),
  });
  await wrong.simulate({ risk: 'synthetic' }, scenario);
  assert.equal(wrong.snapshot().simulation, null);
  assert.equal(wrong.snapshot().error, 'decision.simulation-unavailable');
});
test('scoped draft recovery retains Unicode forms and unavailable/unsupported catalogue prevents accepted edits', async () => {
  const saved = storage(),
    editor = new DecisionEditor(context(), newIds(), { storage: saved.port });
  editor.propose({ kind: 'table', tableId: decisionModel.decisions[0].id, value: { ...clone(decisionModel.decisions[0]), name: 'مسودة لم تكتمل' } });
  editor.raw('facts', '{"entered":"بقي النص"}');
  await tick();
  const resumed = new DecisionEditor(context(), newIds(), { storage: saved.port });
  await resumed.recover();
  assert.equal(resumed.snapshot().storage, 'recoverable');
  assert.equal(resumed.restoreRecovery(), true);
  assert.equal(resumed.snapshot().proposal.value.name, 'مسودة لم تكتمل');
  assert.equal(resumed.snapshot().raw.facts, '{"entered":"بقي النص"}');
  const foreign = new DecisionEditor({ ...context(), scopeKey: 'synthetic.foreign' }, newIds(), { storage: saved.port });
  await foreign.recover();
  assert.equal(foreign.snapshot().recovery, null);
  assert.equal(foreign.snapshot().error, 'decision.invalid-private-draft');
  const unsupported = new DecisionEditor({ ...context(), catalogue: { ...context().catalogue, hitPolicies: ['UNIQUE'] } }, newIds());
  assert.equal(unsupported.apply('Existing First must not disappear silently', [{ kind: 'context', context: decisionModel.context }]), false);
  assert.equal(unsupported.snapshot().error, 'decision.unsupported-capability');
  const missing = new DecisionEditor({ ...context(), catalogue: { ...context().catalogue, status: 'unavailable' } }, newIds());
  assert.equal(missing.allowed('edit'), false);
  editor.revoke();
  assert.equal(editor.snapshot().model, null);
  assert.deepEqual(editor.snapshot().raw, {});
});
test('a server revision advanced under an open draft is a conflict: stale refuses save, simulate and governance until an explicit rebase or take-server choice', async () => {
  const advanced = () => ({
    ...context(),
    configurationRevision: 9,
    serverRevision: decisionModel.revision + 1,
    model: { ...clone(decisionModel), revision: decisionModel.revision + 1, baseRevision: decisionModel.revision },
  });
  const calls = [],
    ports = {
      current: async () => advanced(),
      save: async () => {
        calls.push('save');
      },
      simulate: async () => {
        calls.push('simulate');
      },
      prepareGovernance: async () => {
        calls.push('prepare');
      },
      commitGovernance: async () => {
        calls.push('commit');
      },
    };
  const editor = new DecisionEditor(context(), newIds(), ports);
  editor.propose({ kind: 'context', value: { ...decisionModel.context } });
  assert.equal(editor.allowed('save'), true, 'the local fixture is current before the refresh');
  await editor.refreshCurrent();
  assert.equal(editor.snapshot().context.capability.status, 'stale');
  assert.equal(editor.snapshot().current.serverRevision, decisionModel.revision + 1);
  for (const action of ['save', 'validate', 'simulate', 'request-review', 'review', 'publish', 'activate', 'rollback'])
    assert.equal(editor.allowed(action), false, action + ' is refused while stale');
  assert.equal(editor.allowed('edit'), false, 'offline editing is not offered, so the stale draft cannot be edited further');
  await editor.simulate({ risk: 'synthetic' }, { id: 'scenario.synthetic', version: '1', sha256: 'a'.repeat(64) });
  assert.equal(editor.snapshot().error, 'decision.simulation-unavailable');
  await editor.prepareGovernance({ action: 'activate', verdict: null, releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'synthetic' });
  assert.equal(editor.snapshot().error, 'decision.governance-unavailable');
  assert.deepEqual(calls, [], 'no owner is called with a stale binding');
  // Take server: the draft is replaced by the exact current model; keep local: the draft is rebased onto the new server revision.
  const take = new DecisionEditor(context(), newIds(), ports);
  await take.refreshCurrent();
  const serverHash = decisionIdentity(advanced().model);
  assert.equal(take.resolveCurrent(false), true);
  assert.equal(take.snapshot().context.serverRevision, decisionModel.revision + 1);
  assert.equal(take.snapshot().current, null);
  assert.equal(take.snapshot().model.revision, decisionModel.revision + 1);
  assert.equal(take.snapshot().semanticHash, serverHash);
  const keep = new DecisionEditor(context(), newIds(), ports);
  keep.apply('rebase', [{ kind: 'context', context: { ...decisionModel.context } }]);
  await keep.refreshCurrent();
  assert.equal(keep.resolveCurrent(true), true);
  assert.equal(keep.snapshot().model.baseRevision, decisionModel.revision + 1);
  assert.ok(keep.snapshot().model.revision > decisionModel.revision + 1, 'a rebased draft is a new revision above the server');
  assert.equal(keep.allowed('save'), true);
  // A refresh that is not current (stale or unsupported catalogue) never offers either resolution.
  const blocked = new DecisionEditor(context(), newIds(), {
    current: async () => ({ ...advanced(), capability: { status: 'unavailable', allowed: actions, offlineEditing: false } }),
  });
  await blocked.refreshCurrent();
  assert.equal(blocked.resolveCurrent(true), false);
  assert.equal(blocked.resolveCurrent(false), false);
  const unsupported = new DecisionEditor(context(), newIds(), { current: async () => ({ ...advanced(), catalogue: { ...advanced().catalogue, status: 'stale' } }) });
  await unsupported.refreshCurrent();
  assert.equal(unsupported.resolveCurrent(false), false);
});
test('an import edit during recovery cannot replace an older configuration draft', async () => {
  const saved = storage();
  const first = new DecisionEditor(context(), newIds(), { storage: saved.port });
  first.raw('import', 'original');
  await tick();
  const resumed = new DecisionEditor({ ...context(), configurationRevision: 9 }, newIds(), { storage: saved.port });
  const read = resumed.recover();
  resumed.raw('import', 'x');
  await read;
  await tick();
  assert.equal(JSON.parse(saved.rows.get(context().namespace)).raw.import, 'original');
  assert.equal(resumed.restoreRecovery(), false);
  assert.equal(resumed.snapshot().raw.import, 'x');
});
test('a protected draft recovered under a newer server or configuration revision is a conflict that cannot be restored over it', async () => {
  for (const patch of [
    { configurationRevision: 9 },
    { serverRevision: decisionModel.revision + 1, model: { ...clone(decisionModel), revision: decisionModel.revision + 1, baseRevision: decisionModel.revision } },
  ]) {
    const saved = storage(),
      editor = new DecisionEditor(context(), newIds(), { storage: saved.port });
    editor.propose({ kind: 'table', tableId: decisionModel.decisions[0].id, value: { ...clone(decisionModel.decisions[0]), name: 'draft under older revision' } });
    await tick();
    const resumed = new DecisionEditor({ ...context(), ...patch }, newIds(), { storage: saved.port, current: async () => ({ ...context(), ...patch }) });
    await resumed.recover();
    assert.equal(resumed.snapshot().storage, 'conflict');
    assert.notEqual(resumed.snapshot().recovery, null, 'the older draft is retained for explicit handling');
    assert.equal(resumed.restoreRecovery(), false);
    assert.equal(resumed.snapshot().proposal, null, 'nothing is restored over the newer revision');
    const before = saved.rows.get(context().namespace);
    resumed.raw('import', 'x');
    await tick();
    assert.equal(resumed.restoreRecovery(), false);
    assert.equal(saved.rows.get(context().namespace), before);
    assert.equal(resumed.snapshot().storage, 'conflict');
    assert.equal(resumed.snapshot().raw.import, 'x');
    await resumed.refreshCurrent();
    assert.equal(resumed.resolveCurrent('configurationRevision' in patch), true);
    await tick();
    assert.equal(resumed.snapshot().recovery, null);
    assert.equal(resumed.snapshot().raw.import, 'x');
    assert.equal(JSON.parse(saved.rows.get(context().namespace)).raw.import, 'x');
  }
});
test('an evaluator hold is a recorded SIMULATED preview that never grants release or activation authority', async () => {
  const scenario = { id: 'scenario.synthetic', version: '1', sha256: 'a'.repeat(64) },
    facts = { risk: 'synthetic' },
    seen = [];
  const hold = (input) => ({
    binding: input.binding,
    scenario: input.scenario,
    factsHash: input.factsHash,
    reference: 'simulation.held',
    provenance: 'SIMULATED',
    status: 'held',
    trace: [],
  });
  const editor = new DecisionEditor(context(), newIds(), {
    simulate: async (input) => hold(input),
    commitGovernance: async () => {
      seen.push('commit');
    },
  });
  await editor.simulate(facts, scenario);
  const state = editor.snapshot();
  assert.equal(state.simulation.status, 'held');
  assert.equal(state.simulation.provenance, 'SIMULATED');
  assert.equal(state.error, null);
  assert.equal(state.operation, null, 'a preview creates no operation');
  assert.equal(state.preparation, null);
  assert.equal(state.validation, null);
  assert.equal(editor.allowed('activate'), false, 'no prepare port: the held preview cannot reach activation');
  assert.equal(editor.allowed('publish'), false);
  assert.deepEqual(seen, []);
  const forged = new DecisionEditor(context(), newIds(), { simulate: async (input) => ({ ...hold(input), provenance: 'LIVE' }) });
  await forged.simulate(facts, scenario);
  assert.equal(forged.snapshot().simulation, null);
  assert.equal(forged.snapshot().error, 'decision.simulation-unavailable');
});
test('every governance preparation that is not independent, current, frozen and bound is refused before it can be committed', async () => {
  const { MODEL_EVALUATORS } = await import('@moabualruz/rice-flow-model');
  const reviewRequest = (verdict) => ({ action: 'review', verdict, releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'Synthetic exact target' });
  const request = (action) =>
    action === 'review'
      ? reviewRequest('approve')
      : { action, verdict: null, releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'Synthetic exact target' };
  const outcome = async (action, mutate, ctx = context) => {
    let commits = 0;
    const editor = new DecisionEditor(ctx(), newIds(), {
      storage: storage().port,
      prepareGovernance: async (input) => mutate(prepared(input)),
      commitGovernance: async (input) => {
        commits++;
        return { status: 'unknown', operationId: input.operationId, binding: input.preparation.binding };
      },
    });
    await editor.prepareGovernance(request(action));
    const state = editor.snapshot();
    if (state.preparation) await editor.commitGovernance();
    return { error: state.error, prepared: state.preparation !== null, commits };
  };
  // Green controls: each action is admitted when every fact is current, independent and bound.
  for (const action of ['request-review', 'review', 'publish', 'activate', 'rollback'])
    assert.deepEqual(await outcome(action, (value) => value), { error: null, prepared: true, commits: 1 }, action + ' control');
  const refused = async (action, mutate, code, ctx) =>
    assert.deepEqual(await outcome(action, mutate, ctx), { error: code, prepared: false, commits: 0 }, action + ' ' + code + ' ' + mutate.toString().slice(0, 70));
  // Independence: the author cannot review, and a release step needs a current independent reviewer who is not the author.
  await refused('review', (value) => ({ ...value, actorPrincipalId: 'synthetic.reviewer', authorPrincipalId: 'synthetic.reviewer' }), 'decision.independent-review-required');
  for (const action of ['publish', 'activate', 'rollback']) {
    await refused(action, (value) => ({ ...value, independence: { ...value.independence, reviewerPrincipalId: value.authorPrincipalId } }), 'decision.independent-review-required');
    await refused(action, (value) => ({ ...value, independence: { ...value.independence, reviewerPrincipalId: null } }), 'decision.independent-review-required');
  }
  for (const action of ['request-review', 'review', 'publish', 'activate', 'rollback']) {
    await refused(action, (value) => ({ ...value, independence: { ...value.independence, status: 'stale' } }), 'decision.independent-review-required');
    await refused(action, (value) => ({ ...value, independence: { ...value.independence, reference: '' } }), 'decision.independent-review-required');
    await refused(action, (value) => ({ ...value, allowed: false }), 'decision.governance-held');
    await refused(action, (value) => ({ ...value, policyReference: '' }), 'decision.governance-held');
    await refused(action, (value) => ({ ...value, actorPrincipalId: 'synthetic.someone.else' }), 'decision.governance-held');
    await refused(action, (value) => ({ ...value, binding: { ...value.binding, semanticHash: 'c'.repeat(64) } }), 'decision.governance-held');
    await refused(action, (value) => ({ ...value, action: action === 'review' ? 'publish' : 'review' }), 'decision.governance-held');
  }
  // Evidence: anything but a rejection needs the validation and at least one simulation reference.
  for (const action of ['request-review', 'review', 'publish', 'activate', 'rollback']) {
    await refused(action, (value) => ({ ...value, validationReference: '' }), 'decision.governance-held');
    await refused(action, (value) => ({ ...value, simulationReferences: [] }), 'decision.governance-held');
  }
  assert.equal(
    (await outcome('review', (value) => ({ ...value, validationReference: '', simulationReferences: [] }))).error,
    'decision.governance-held',
    'an approval needs evidence',
  );
  {
    let commits = 0;
    const editor = new DecisionEditor(context(), newIds(), {
      prepareGovernance: async (input) => ({ ...prepared(input), validationReference: '', simulationReferences: [] }),
      commitGovernance: async () => {
        commits++;
      },
    });
    await editor.prepareGovernance(reviewRequest('reject'));
    assert.equal(editor.snapshot().error, null, 'a rejection needs no simulation');
    assert.notEqual(editor.snapshot().preparation, null);
    await editor.prepareGovernance({ ...reviewRequest(null) });
    assert.equal(editor.snapshot().error, 'decision.governance-held', 'a review without a verdict is held');
    assert.equal(commits, 0);
  }
  // Release: publish needs a frozen candidate of this exact hash and current impact; activate and rollback need an eligible release of this exact hash, current impact and a known active generation.
  await refused('publish', (value) => ({ ...value, candidate: null }), 'decision.release-held');
  await refused('publish', (value) => ({ ...value, candidate: { ...value.candidate, frozen: false } }), 'decision.release-held');
  await refused('publish', (value) => ({ ...value, candidate: { ...value.candidate, reference: '' } }), 'decision.release-held');
  await refused('publish', (value) => ({ ...value, candidate: { ...value.candidate, semanticHash: 'd'.repeat(64) } }), 'decision.release-held');
  for (const action of ['publish', 'activate', 'rollback']) {
    await refused(action, (value) => ({ ...value, impact: null }), 'decision.release-held');
    await refused(action, (value) => ({ ...value, impact: { ...value.impact, status: 'held' } }), 'decision.release-held');
  }
  for (const action of ['activate', 'rollback']) {
    await refused(action, (value) => ({ ...value, release: null }), 'decision.release-held');
    await refused(action, (value) => ({ ...value, release: { ...value.release, eligible: false } }), 'decision.release-held');
    await refused(action, (value) => ({ ...value, release: { ...value.release, reference: '' } }), 'decision.release-held');
    await refused(action, (value) => ({ ...value, release: { ...value.release, semanticHash: 'e'.repeat(64) } }), 'decision.release-held');
    await refused(action, (value) => ({ ...value, impact: { ...value.impact, reference: '' } }), 'decision.release-held');
    await refused(action, (value) => ({ ...value, expectedActiveGeneration: null }), 'decision.release-held');
    await refused(action, (value) => ({ ...value, expectedActiveGeneration: 1.5 }), 'decision.release-held');
  }
  // A differential-oracle evaluator validates evidence only: it can be reviewed but never published, activated or rolled back.
  const oracle = MODEL_EVALUATORS.find((entry) => entry.role !== 'activatable');
  if (oracle) {
    const pin = { id: oracle.id, kind: oracle.kind, version: oracle.version },
      oracleContext = () => {
        const base = context();
        return { ...base, model: { ...base.model, evaluator: pin }, catalogue: { ...base.catalogue, evaluator: pin } };
      };
    for (const action of ['publish', 'activate', 'rollback']) await refused(action, (value) => value, 'decision.release-held', oracleContext);
    assert.deepEqual(await outcome('review', (value) => value, oracleContext), { error: null, prepared: true, commits: 1 });
  }
});
test('the structural decision comparison itemizes every semantic part, including the recorded-time context', async () => {
  const { decisionDiff } = await import('../src/decision/validation.ts');
  const base = clone(decisionModel),
    edit = (patch) => ({ ...clone(base), ...patch, revision: base.revision + 1, baseRevision: base.revision });
  const none = decisionDiff(base, clone(base));
  assert.deepEqual(
    { ...none, beforeHash: 0, afterHash: 0 },
    {
      beforeHash: 0,
      afterHash: 0,
      added: [],
      removed: [],
      changed: [],
      semanticOrder: false,
      profileChanged: false,
      evaluatorChanged: false,
      inputsChanged: false,
      contextChanged: false,
    },
  );
  const zone = decisionDiff(base, edit({ context: { ...base.context, zone: 'Asia/Amman' } }));
  assert.equal(zone.contextChanged, true, 'a time-zone edit changes the hash and must also be named');
  assert.notEqual(zone.beforeHash, zone.afterHash);
  assert.deepEqual([zone.added, zone.removed, zone.changed], [[], [], []]);
  const clock = decisionDiff(base, edit({ context: { ...base.context, clock: 'recorded-decision-instant-x' } }));
  assert.equal(clock.contextChanged, true);
  const table = clone(base.decisions[0]),
    renamed = edit({ decisions: [{ ...table, name: table.name + ' changed' }, ...base.decisions.slice(1)] });
  assert.deepEqual(decisionDiff(base, renamed).changed, [table.id]);
  assert.equal(decisionDiff(base, renamed).contextChanged, false);
  const reordered = edit({ decisions: [...base.decisions].reverse() });
  if (base.decisions.length > 1) assert.equal(decisionDiff(base, reordered).semanticOrder, true);
  const dropped = edit({ decisions: base.decisions.slice(1) });
  assert.deepEqual(decisionDiff(base, dropped).removed, [table.id]);
  assert.deepEqual(decisionDiff(dropped, base).added, [table.id]);
  const rules = clone(table);
  rules.rules.reverse();
  assert.deepEqual(decisionDiff(base, edit({ decisions: [rules, ...base.decisions.slice(1)] })).changed, [table.id], 'explicit rule priority order is a semantic change');
  const lens = new DecisionEditor(context(), newIds());
  lens.apply('zone', [{ kind: 'context', context: { ...base.context, zone: 'Asia/Amman' } }]);
  assert.equal(lens.diff(base).contextChanged, true, 'the editor exposes the same comparison against the current draft');
});
test('import, presentation and owned-context bounds refuse oversize, unbound, mismatched and unknown-node documents', async () => {
  const { decisionImport, presentationValid, contextValid, emptyDecisionPresentation, validateDecisionAuthoring } = await import('../src/decision/validation.ts');
  const { MODEL_BOUNDS, canonicalJson } = await import('@moabualruz/rice-flow-model');
  const base = clone(decisionModel);
  // Import: complete supported canonical JSON only, within the registered payload bound.
  assert.equal(decisionImport(canonicalJson(base)).status, 'valid');
  assert.equal(decisionImport('x'.repeat(MODEL_BOUNDS['api.command.maxModelPayloadBytes'] + 1)).diagnostics[0].code, 'authoring.import-bound');
  assert.equal(decisionImport('{"decisions":').diagnostics[0].code, 'authoring.import-json');
  assert.equal(decisionImport('{}').status, 'invalid');
  assert.equal(
    validateDecisionAuthoring({ ...base, semanticHash: 'f'.repeat(64) }).diagnostics[0].code,
    'authoring.hash-mismatch',
    'a reported hash must equal the exact canonical document',
  );
  assert.equal(validateDecisionAuthoring({ ...base, semanticHash: decisionIdentity(base) }).status, 'valid');
  // Presentation is nonsemantic and bounded.
  assert.equal(presentationValid(emptyDecisionPresentation), true);
  for (const bad of [
    null,
    { ...emptyDecisionPresentation, revision: -1 },
    { ...emptyDecisionPresentation, revision: 1.5 },
    { ...emptyDecisionPresentation, labels: [] },
    { ...emptyDecisionPresentation, labels: { a: 'x'.repeat(201) } },
    { ...emptyDecisionPresentation, labels: { a: 1 } },
    { ...emptyDecisionPresentation, hiddenColumns: Array.from({ length: 257 }, (_, i) => String(i)) },
    { ...emptyDecisionPresentation, hiddenColumns: ['x'.repeat(257)] },
    { ...emptyDecisionPresentation, displaySort: 'random' },
    { ...emptyDecisionPresentation, labels: Object.fromEntries(Array.from({ length: 400 }, (_, i) => ['k' + i, 'x'.repeat(200)])) },
  ])
    assert.equal(!!presentationValid(bad), false, JSON.stringify(bad)?.slice(0, 60));
  assert.equal(presentationValid({ revision: 3, labels: { [base.decisions[0].id]: 'قاعدة' }, hiddenColumns: [], displaySort: 'name' }), true);
  // Owned context: the server revision is the model revision, every source node is a decision of the model, and the catalogue is exactly the model pin.
  assert.equal(contextValid(context()), true);
  for (const patch of [
    { serverRevision: base.revision + 1 },
    { configurationRevision: -1 },
    { configurationRevision: 1.5 },
    { configurationId: '' },
    { scopeKey: '' },
    { namespace: '' },
    { actorPrincipalId: '' },
    { sources: [{ resource: 'r', revision: '1', sha256: 'a'.repeat(64), nodeIds: ['not-a-table'] }] },
    { sources: [{ resource: 'r', revision: '1', sha256: 'short', nodeIds: [] }] },
    { catalogue: { ...context().catalogue, profile: { ...context().catalogue.profile, id: 'other' } } },
    { catalogue: { ...context().catalogue, evaluator: { ...context().catalogue.evaluator, version: '9.9.9' } } },
  ])
    assert.equal(!!contextValid({ ...context(), ...patch }), false, Object.keys(patch)[0]);
  assert.equal(contextValid({ ...context(), sources: [{ resource: 'r', revision: '1', sha256: 'a'.repeat(64), nodeIds: [base.decisions[0].id] }] }), true);
  assert.throws(() => new DecisionEditor({ ...context(), serverRevision: base.revision + 1 }, newIds()), /decision\.invalid-owned-context/);
});
test('decision save deadline restarts at dispatch: slow protected preparation cannot expire an answered save', async () => {
  const budget = 1000,
    wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let posts = 0;
  const editor = new DecisionEditor(context(), newIds(), {
    storage: storage().port,
    requestTimeoutMs: budget,
    save: async (input) => {
      await wait(budget * 0.6);
      input.onDispatch();
      posts++;
      await wait(budget * 0.6);
      return {
        status: 'completed',
        operationId: input.operationId,
        binding: input.binding,
        outcome: 'saved',
        reference: 'synthetic.save-readback',
        readback: 'confirmed',
        current: context(),
      };
    },
  });
  await editor.save();
  assert.equal(posts, 1);
  assert.equal(editor.snapshot().operation.status, 'completed');
  assert.equal(editor.snapshot().error, null);
});
test('a decision save confirmed by lookup clears the stale operation-unknown error', async () => {
  let original;
  const editor = new DecisionEditor(context(), newIds(), {
    storage: storage().port,
    requestTimeoutMs: 10,
    save: async (input) => {
      original = input;
      input.onDispatch();
      return new Promise(() => {});
    },
    lookup: async (_scope, id) => ({
      status: 'completed',
      operationId: id,
      binding: original.binding,
      outcome: 'saved',
      reference: 'synthetic.lookup-readback',
      readback: 'confirmed',
      current: context(),
    }),
  });
  await editor.save();
  await tick();
  assert.equal(editor.snapshot().operation.status, 'unknown');
  assert.equal(editor.snapshot().error, 'decision.operation-unknown');
  await editor.lookup();
  assert.equal(editor.snapshot().operation.status, 'completed');
  assert.equal(editor.snapshot().error, null);
});

test('restoring a compatible draft keeps newer input alongside untouched fields', async () => {
  const saved = storage();
  const first = new DecisionEditor(context(), newIds(), { storage: saved.port });
  first.raw('import', 'old');
  first.raw('facts', 'retained');
  await tick();
  const resumed = new DecisionEditor(context(), newIds(), { storage: saved.port });
  await resumed.recover();
  resumed.raw('import', 'x');
  assert.equal(resumed.restoreRecovery(), true);
  await tick();
  assert.equal(resumed.snapshot().raw.import, 'x');
  assert.equal(JSON.parse(saved.rows.get(context().namespace)).raw.facts, 'retained');
});
