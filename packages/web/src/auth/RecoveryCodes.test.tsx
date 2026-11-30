import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { RecoveryCodes } from './RecoveryCodes';

const record = capturePosts();
const codes = ['AAAA-1111', 'BBBB-2222', 'CCCC-3333'];

test('numbered codes, a text download, and a confirmation that gates the primary submit but not Cancel', async () => {
  const user = userEvent.setup();
  render(
    <RecoveryCodes
      codes={codes}
      fileName="rice-codes.txt"
      logoutOtherSessions
      formAction="/required-action"
      hiddenFields={{ generatedRecoveryAuthnCodes: codes.join(','), generatedAt: '1', userLabel: '' }}
      actions={[{ label: 'Cancel', name: 'cancel-aia', value: 'true' }]}
    />,
  );
  const list = screen.getByRole('list', { name: 'Recovery codes' });
  expect(list.tagName).toBe('OL');
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(codes);
  const download = screen.getByRole('link', { name: 'Download codes' });
  expect(download).toHaveAttribute('download', 'rice-codes.txt');
  expect(decodeURIComponent(download.getAttribute('href') ?? '')).toBe('data:text/plain;charset=utf-8,AAAA-1111\nBBBB-2222\nCCCC-3333\n');
  const submit = screen.getByRole('button', { name: 'Continue' });
  expect(submit).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(record.posts[0]?.submitter).toEqual({ name: 'cancel-aia', value: 'true' });
  expect(await a11yViolations()).toEqual([]);
});

test('once confirmed it posts logout-sessions and the hidden fields', async () => {
  const user = userEvent.setup();
  render(<RecoveryCodes codes={codes} logoutOtherSessions="checked" formAction="/required-action" hiddenFields={{ generatedAt: '1' }} />);
  await user.click(screen.getByRole('checkbox', { name: 'I have saved these codes' }));
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  const [post] = record.posts;
  expect(entries(post, 'logout-sessions')).toEqual(['on']);
  expect(entries(post, 'generatedAt')).toEqual(['1']);
  expect(entries(post, 'kcRecoveryCodesConfirmationCheck')).toEqual([]);
});

test('copy writes the codes to the clipboard; onSubmit runs only after the confirmation', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const onSubmit = vi.fn();
  render(<RecoveryCodes codes={codes} onSubmit={onSubmit} />);
  await user.click(screen.getByRole('button', { name: 'Copy codes' }));
  expect(writeText).toHaveBeenCalledWith('AAAA-1111\nBBBB-2222\nCCCC-3333');
  await user.click(screen.getByRole('checkbox', { name: 'I have saved these codes' }));
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(onSubmit).toHaveBeenCalledWith({ logoutOtherSessions: false });
  expect(screen.queryByRole('checkbox', { name: 'Sign out from other devices' })).toBeNull();
});

test('the gate also refuses an implicit submit while unconfirmed', () => {
  const onSubmit = vi.fn();
  render(<RecoveryCodes codes={codes} onSubmit={onSubmit} />);
  document.querySelector('form')?.requestSubmit();
  expect(onSubmit).not.toHaveBeenCalled();
});

test('the words come from the Arabic catalog, labels win, and the page mirrors', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'recoveryCodes.list': 'رموز الاسترداد', 'recoveryCodes.confirm': 'لقد حفظتها' }}>
      <RecoveryCodes codes={codes} labels={{ submit: 'متابعة' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('list', { name: 'رموز الاسترداد' })).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'لقد حفظتها' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'متابعة' }).closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
