import { describe, expect, test } from 'vitest';
import { defaultAttributionLabels, defaultEvidenceLabels, defaultIntegrationLabels, unreadReliance } from './index.js';

describe('unreadReliance', () => {
  const read = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ];
  test.each([
    ['everything relied on was read', [read[0]], []],
    ['nothing relied on', [], []],
    ['a relied-on item that was never read', [{ id: 'z', label: 'Z' }, read[1]], ['z']],
    ['nothing was read, so everything relied on is unread', [read[0]], ['a']],
  ])('%s', (name, reliedOn, want) => {
    const readList = name.startsWith('nothing was read') ? [] : read;
    expect([...unreadReliance(readList, reliedOn)]).toEqual(want);
  });
});

test('the default words are English strings a product replaces', () => {
  for (const labels of [defaultAttributionLabels, defaultEvidenceLabels, defaultIntegrationLabels]) for (const word of Object.values(labels)) expect(word).toMatch(/\S/);
});
