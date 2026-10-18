import { runInNewContext } from 'node:vm';
import { describe, expect, test } from 'vitest';
import { flattenValues, nestValues } from './config.js';

const isolate = (body: string): unknown => runInNewContext(`const nestValues = ${nestValues.toString()}; ${body}`);

const isolatedNest = (flat: Record<string, unknown>): Record<string, unknown> =>
  isolate(`nestValues(JSON.parse(${JSON.stringify(JSON.stringify(flat))}))`) as Record<string, unknown>;

describe('config prototype-safe nesting', () => {
  test('does not traverse or mutate Object.prototype', () => {
    expect(
      isolate(`
        const nested = nestValues(JSON.parse('{"__proto__.riceReviewCanary":true}'));
        ({
          unrelatedObjectCanary: ({}).riceReviewCanary === true,
          prototypeHasCanary: Object.hasOwn(Object.prototype, 'riceReviewCanary'),
          ownsProto: Object.hasOwn(nested, '__proto__'),
          ownsCanary: Object.hasOwn(nested.__proto__, 'riceReviewCanary'),
          value: nested.__proto__.riceReviewCanary,
          rootPrototypeNull: Object.getPrototypeOf(nested) === null,
          branchPrototypeNull: Object.getPrototypeOf(nested.__proto__) === null,
        });
      `),
    ).toEqual({
      unrelatedObjectCanary: false,
      prototypeHasCanary: false,
      ownsProto: true,
      ownsCanary: true,
      value: true,
      rootPrototypeNull: true,
      branchPrototypeNull: true,
    });
  });

  test('keeps inherited names as ordinary own branches', () => {
    expect(
      isolate(`
        const nested = nestValues({
          'constructor.prototype.value': 'constructor field',
          'toString.value': 'string field',
          'hasOwnProperty.value': 'own field',
        });
        ({
          values: [nested.constructor.prototype.value, nested.toString.value, nested.hasOwnProperty.value],
          ownBranches: ['constructor', 'toString', 'hasOwnProperty'].every((key) => Object.hasOwn(nested, key)),
          nullBranches: ['constructor', 'toString', 'hasOwnProperty'].every((key) => Object.getPrototypeOf(nested[key]) === null),
          objectPrototypeUnchanged: !Object.hasOwn(Object.prototype, 'value'),
          constructorPrototypeNull: Object.getPrototypeOf(nested.constructor.prototype) === null,
        });
      `),
    ).toEqual({
      values: ['constructor field', 'string field', 'own field'],
      ownBranches: true,
      nullBranches: true,
      objectPrototypeUnchanged: true,
      constructorPrototypeNull: true,
    });
  });

  test('defines terminal __proto__ keys as enumerable own data without changing prototypes', () => {
    expect(
      isolate(`
        const nested = nestValues(JSON.parse('{"__proto__":{"root":true},"service.__proto__":{"leaf":true}}'));
        const rootKey = Object.getOwnPropertyDescriptor(nested, '__proto__');
        const leafKey = Object.getOwnPropertyDescriptor(nested.service, '__proto__');
        ({
          rootPrototypeNull: Object.getPrototypeOf(nested) === null,
          branchPrototypeNull: Object.getPrototypeOf(nested.service) === null,
          root: rootKey?.value.root,
          leaf: leafKey?.value.leaf,
          rootFlags: [rootKey?.enumerable, rootKey?.writable, rootKey?.configurable],
          leafFlags: [leafKey?.enumerable, leafKey?.writable, leafKey?.configurable],
          json: JSON.stringify(nested),
        });
      `),
    ).toEqual({
      rootPrototypeNull: true,
      branchPrototypeNull: true,
      root: true,
      leaf: true,
      rootFlags: [true, true, true],
      leafFlags: [true, true, true],
      json: '{"__proto__":{"root":true},"service":{"__proto__":{"leaf":true}}}',
    });
  });

  test('traverses only own keys on supplied object values and never invokes their inherited setter', () => {
    expect(
      isolate(`
        const branch = {};
        const inherited = Object.getPrototypeOf(branch);
        const nested = nestValues({ branch, 'branch.__proto__.riceReviewCanary': true });
        ({
          sameBranch: nested.branch === branch,
          prototypeUnchanged: Object.getPrototypeOf(branch) === inherited,
          ownsProto: Object.hasOwn(branch, '__proto__'),
          nullOwnBranch: Object.getPrototypeOf(branch.__proto__) === null,
          value: branch.__proto__.riceReviewCanary,
          unrelatedObjectCanary: ({}).riceReviewCanary === true,
        });
      `),
    ).toEqual({
      sameBranch: true,
      prototypeUnchanged: true,
      ownsProto: true,
      nullOwnBranch: true,
      value: true,
      unrelatedObjectCanary: false,
    });
  });

  test('round-trips legitimate own names, including a terminal __proto__ leaf', () => {
    const flat: Record<string, unknown> = JSON.parse('{"__proto__":"own value","constructor.prototype.enabled":true,"service.toString":"own text","service.hasOwnProperty":false}');
    const nested = isolatedNest(flat);
    const restored = flattenValues(nested);
    expect(restored).toEqual(flat);
    expect(Object.hasOwn(restored, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(restored)).toBeNull();
    expect(flattenValues(isolatedNest(restored))).toEqual(flat);
  });

  test('preserves ordinary nesting, shared branches, arrays, nulls, secret leaves and undefined omission', () => {
    const flat = {
      'server.listen': 'a:1',
      'server.tls.required': true,
      verbose: false,
      'forge.apiToken': 'env:X',
      'files.pw': { ref: 'file:a', permissionCheck: true },
      'files.paths': ['one', 'two'],
      optional: null,
      omitted: undefined,
    };
    const nested = nestValues(flat);
    expect(nested).toEqual({
      server: { listen: 'a:1', tls: { required: true } },
      verbose: false,
      forge: { apiToken: 'env:X' },
      files: { pw: { ref: 'file:a', permissionCheck: true }, paths: ['one', 'two'] },
      optional: null,
    });
    const { omitted: _, ...defined } = flat;
    expect(flattenValues(nested)).toEqual(defined);
    expect(flattenValues(nestValues(defined))).toEqual(defined);
  });
});
