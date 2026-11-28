import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import type { DeviceFeedbackProps } from '..';
import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { DeviceFeedback } from './DeviceFeedback';

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof DeviceFeedback>>().toEqualTypeOf<DeviceFeedbackProps>();
});

test('a denied capability is an alert with the ways on that the product offers', async () => {
  const onRetry = vi.fn();
  const onSettings = vi.fn();
  const onManual = vi.fn();
  const { container } = render(<DeviceFeedback status="denied" onRetry={onRetry} onSettings={onSettings} onManual={onManual} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Access to the camera was denied.');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await userEvent.click(screen.getByRole('button', { name: 'Open settings' }));
  await userEvent.click(screen.getByRole('button', { name: 'Enter details manually' }));
  expect([onRetry, onSettings, onManual].every((fn) => fn.mock.calls.length === 1)).toBe(true);
  expect(await a11yViolations(container)).toEqual([]);
});

test('other failures are a polite status, actions wait while busy, and non failures render nothing', () => {
  const { rerender, container } = render(<DeviceFeedback status="unavailable" busy onRetry={() => {}} labels={{ capability: 'microphone' }} />);
  expect(screen.getByRole('status')).toHaveTextContent('The microphone is not available.');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeDisabled();
  rerender(<DeviceFeedback status="offline" detail="Saved on this phone." />);
  expect(screen.getByRole('status')).toHaveTextContent('Saved on this phone.');
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<DeviceFeedback status="ready" />);
  expect(container).toBeEmptyDOMElement();
});

test('inside an Arabic provider the message comes from the catalog and is right to left', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'deviceFeedback.capability': 'الكاميرا', 'deviceFeedback.error': 'تعذّر تشغيل {capability}.', 'deviceFeedback.retry': 'إعادة المحاولة' }}>
      <DeviceFeedback status="error" onRetry={() => {}} />
    </I18nProvider>,
  );
  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('تعذّر تشغيل الكاميرا.');
  expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeInTheDocument();
  expect(alert.closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
