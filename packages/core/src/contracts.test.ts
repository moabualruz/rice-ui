import { describe, expect, test } from 'vitest';

import { defaultDataTableLabels, defaultPaginationLabels } from './contractsEntry.js';
import { defaultMessages } from './i18n.js';

describe('component contracts', () => {
  test('Pagination carries its English copy defaults', () => {
    expect(defaultPaginationLabels).toEqual({ name: 'Pagination', previous: 'Previous page', next: 'Next page' });
  });

  test('every DataTable word has a dataTable message key with the contract default', () => {
    for (const [field, text] of Object.entries(defaultDataTableLabels)) {
      expect(defaultMessages[`dataTable.${field}` as keyof typeof defaultMessages]).toBe(text);
    }
    expect(Object.keys(defaultMessages).filter((key) => key.startsWith('dataTable.'))).toHaveLength(Object.keys(defaultDataTableLabels).length);
  });
});
