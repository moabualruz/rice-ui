import { describe, expect, test } from 'vitest';

import { defaultPaginationLabels } from './contractsEntry.js';

describe('component contracts', () => {
  test('Pagination carries its English copy defaults', () => {
    expect(defaultPaginationLabels).toEqual({ name: 'Pagination', previous: 'Previous page', next: 'Next page' });
  });
});
