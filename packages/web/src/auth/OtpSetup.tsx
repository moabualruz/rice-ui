import { defaultOtpSetupLabels, type OtpSetupProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { Checkbox } from '../forms/Checkbox';
import { TextField } from '../forms/TextField';
import { AuthActionView, AuthForm } from './shared';

// OtpSetup is Keycloak login-config-totp (web only; a native app redirects with kc_action=CONFIGURE_TOTP): the steps to
// install an authenticator application, scan the QR code (an image of the base64 PNG Keycloak hands the page, named by
// labels.qrAlt) or type the key with its details, then confirm with a code. Posted names: `totp`, `userLabel` and
// `logout-sessions` (`on`); `totpSecret` and `mode` travel as hidden fields.

const s = stylex.create({
  steps: { display: 'grid', gap: t.sp5, margin: 0, paddingInlineStart: t.sp7, overflowWrap: 'anywhere' },
  step: { display: 'grid', gap: t.sp3, justifyItems: 'start' },
  apps: { margin: 0, paddingInlineStart: t.sp6, display: 'grid', gap: t.sp1 },
  qr: { inlineSize: '12rem', blockSize: '12rem', maxInlineSize: '100%', objectFit: 'contain', backgroundColor: t.surface, borderRadius: t.rMd },
  key: { display: 'grid', gap: t.sp2, minWidth: 0, margin: 0 },
  keyLabel: { fontSize: t.fs1, fontWeight: t.fwEmph, color: t.fg2 },
  keyValue: { margin: 0, fontFamily: t.fontMono, fontSize: t.fs2, letterSpacing: '0.08em', overflowWrap: 'anywhere', direction: 'ltr', unicodeBidi: 'isolate' },
  details: { margin: 0, fontSize: t.fs1, color: t.fg2 },
});

export type { OtpSetupLabels, OtpSetupProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultOtpSetupLabels };

export function OtpSetup({
  mode,
  qrCode,
  secret,
  switchMode,
  supportedApps,
  details,
  deviceNameRequired,
  errors,
  logoutOtherSessions,
  actions,
  isPending,
  onSubmit,
  formAction,
  hiddenFields,
  labels,
  testID,
}: OtpSetupProps) {
  const l = useLabels('otpSetup', labels);
  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [logout, setLogout] = useState(logoutOtherSessions === 'checked');
  return (
    <AuthForm
      formAction={formAction}
      hiddenFields={hiddenFields}
      isPending={isPending}
      submit={{ label: l.submit, pending: l.submitting }}
      actions={actions}
      onSubmit={() => onSubmit?.({ code, deviceName, logoutOtherSessions: logout })}
      testID={testID}
    >
      <ol {...stylex.props(s.steps)}>
        <li {...stylex.props(s.step)}>
          <span>{l.stepInstall}</span>
          {supportedApps.length ? (
            <ul {...stylex.props(s.apps)}>
              {supportedApps.map((app) => (
                <li key={app}>{app}</li>
              ))}
            </ul>
          ) : null}
        </li>
        {mode === 'scan' ? (
          <li {...stylex.props(s.step)}>
            <span>{l.stepScan}</span>
            {qrCode ? <img src={`data:image/png;base64,${qrCode}`} alt={l.qrAlt} {...stylex.props(s.qr)} /> : null}
            {switchMode ? <AuthActionView action={{ variant: 'link', ...switchMode }} /> : null}
          </li>
        ) : (
          <li {...stylex.props(s.step)}>
            <span>{l.stepManual}</span>
            <dl {...stylex.props(s.key)}>
              <dt {...stylex.props(s.keyLabel)}>{l.key}</dt>
              <dd {...stylex.props(s.keyValue)} data-testid={testID ? `${testID}-key` : undefined}>
                {secret}
              </dd>
            </dl>
            {details ? <p {...stylex.props(s.details)}>{formatMessage(l.details, details)}</p> : null}
            {switchMode ? <AuthActionView action={{ variant: 'link', ...switchMode }} /> : null}
          </li>
        )}
        <li {...stylex.props(s.step)}>
          <span>{l.stepCode}</span>
        </li>
      </ol>
      <TextField
        label={l.code}
        name="totp"
        value={code}
        onChange={setCode}
        error={errors?.code}
        isRequired
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect={false}
        testID={testID ? `${testID}-code` : undefined}
      />
      <TextField
        label={l.deviceName}
        name="userLabel"
        value={deviceName}
        onChange={setDeviceName}
        error={errors?.deviceName}
        isRequired={deviceNameRequired}
        autoComplete="off"
        testID={testID ? `${testID}-device` : undefined}
      />
      {logoutOtherSessions ? (
        <Checkbox name="logout-sessions" value="on" isSelected={logout} onChange={setLogout}>
          {l.logoutOtherSessions}
        </Checkbox>
      ) : null}
    </AuthForm>
  );
}
