import { type DeviceFeedbackProps, defaultDeviceFeedbackLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { deviceTone, isDeviceFailure } from '@moabualruz/rice-ui-core/status';

import { ActionButton } from '../aria/ActionButton';
import { Notice } from '../overlays/Notice';

// DeviceFeedback says why a device capability did not deliver, through Notice (danger is an alert, the rest a polite
// status), and offers the ways on that the product passes: try again, open the settings, enter the details by hand.
// Only failure states render.

export type { DeviceFeedbackLabels, DeviceFeedbackProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultDeviceFeedbackLabels };

export function DeviceFeedback({ status, detail, busy = false, onRetry, onSettings, onManual, labels }: DeviceFeedbackProps) {
  const l = useLabels('deviceFeedback', labels);
  if (!isDeviceFailure(status)) return null;
  const message = detail ?? formatMessage(l[status], { capability: l.capability });
  const actions =
    onRetry || onSettings || onManual ? (
      <>
        {onRetry ? (
          <ActionButton small variant="primary" isDisabled={busy} onPress={onRetry}>
            {l.retry}
          </ActionButton>
        ) : null}
        {onSettings ? (
          <ActionButton small isDisabled={busy} onPress={onSettings}>
            {l.settings}
          </ActionButton>
        ) : null}
        {onManual ? (
          <ActionButton small variant="ghost" isDisabled={busy} onPress={onManual}>
            {l.manual}
          </ActionButton>
        ) : null}
      </>
    ) : undefined;
  return <Notice tone={deviceTone(status)} title={message} actions={actions} />;
}
