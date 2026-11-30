import { describe, expect, test } from 'vitest';

import {
  BANNER_ERROR_LIMIT,
  bannerTone,
  checkProgress,
  defaultBannerLabels,
  defaultDataTableLabels,
  defaultDeviceFeedbackLabels,
  defaultEditHistoryControlsLabels,
  defaultPaginationLabels,
  defaultTaskCardLabels,
  ProgressIndicatorError,
  progressIndicatorSizes,
} from './contractsEntry.js';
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

describe('status and feedback contracts', () => {
  test('ProgressIndicator rejects an empty name and an invented fraction', () => {
    expect(() => checkProgress({ label: 'Uploading', value: 0.5 })).not.toThrow();
    expect(() => checkProgress({ label: 'Uploading' })).not.toThrow();
    expect(() => checkProgress({ label: ' ' })).toThrow(ProgressIndicatorError);
    for (const value of [-0.1, 1.2, Number.NaN]) expect(() => checkProgress({ label: 'x', value })).toThrow(/fraction/);
    expect(progressIndicatorSizes).toEqual({ sm: 20, md: 32, lg: 64 });
  });

  test('a banner takes the tone of its kind unless the caller overrides it', () => {
    expect([bannerTone({ kind: 'errors' }), bannerTone({ kind: 'conflict' }), bannerTone({ kind: 'recovery' }), bannerTone({ kind: 'recovery', tone: 'warn' })]).toEqual([
      'danger',
      'warn',
      'info',
      'warn',
    ]);
    expect(BANNER_ERROR_LIMIT).toBe(10);
  });

  test('every English default is a non-empty string', () => {
    for (const labels of [defaultBannerLabels, defaultTaskCardLabels, defaultEditHistoryControlsLabels, defaultDeviceFeedbackLabels])
      for (const text of Object.values(labels)) expect(text.trim()).not.toBe('');
  });
});
