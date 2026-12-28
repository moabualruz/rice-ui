import { defaultRecoveryCodesLabels, type RecoveryCodesProps } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { DownloadAction } from '../data/states';
import { Checkbox } from '../forms/Checkbox';
import { CopyButton } from '../ui/CopyButton';
import { AuthForm } from './shared';

// RecoveryCodes is Keycloak login-recovery-authn-code-config (web only; a native app redirects with
// kc_action=CONFIGURE_RECOVERY_AUTHN_CODES): the generated codes as a numbered list, copy and download (a plain text
// file, one code per line), and a confirmation that they are saved, which enables the primary submit. Named actions
// (Cancel) are not gated. Posted names: `logout-sessions` (`on`); `generatedRecoveryAuthnCodes`, `generatedAt` and
// `userLabel` travel as hidden fields.

const s = stylex.create({
  intro: { margin: 0, overflowWrap: 'anywhere' },
  codes: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))',
    gap: t.sp3,
    margin: 0,
    paddingBlock: t.sp5,
    // Room for a number of two digits, its dot and the space after it ("10. ").
    paddingInlineStart: `calc(4ch + ${t.sp4})`,
    paddingInlineEnd: t.sp5,
    borderRadius: t.rMd,
    backgroundColor: t.surface,
    fontFamily: t.fontMono,
    fontVariantNumeric: 'tabular-nums',
    // On the list and not on each code: the numbers stand in the start padding, so both have to agree on the side.
    direction: 'ltr',
  },
  code: { overflowWrap: 'anywhere', unicodeBidi: 'isolate' },
  tools: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4 },
});

export type { RecoveryCodesLabels, RecoveryCodesProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultRecoveryCodesLabels };

export function RecoveryCodes({
  codes,
  fileName = 'recovery-codes.txt',
  logoutOtherSessions,
  actions,
  isPending,
  onSubmit,
  formAction,
  hiddenFields,
  labels,
  testID,
}: RecoveryCodesProps) {
  const l = useLabels('recoveryCodes', labels);
  const [saved, setSaved] = useState(false);
  const [logout, setLogout] = useState(logoutOtherSessions === 'checked');
  const text = codes.join('\n');
  return (
    <AuthForm
      formAction={formAction}
      hiddenFields={hiddenFields}
      isPending={isPending}
      submit={{ label: l.submit, pending: l.submitting, isDisabled: !saved }}
      actions={actions}
      check={() => saved}
      onSubmit={() => onSubmit?.({ logoutOtherSessions: logout })}
      testID={testID}
    >
      <p {...stylex.props(s.intro)}>{l.intro}</p>
      <ol aria-label={l.list} {...stylex.props(s.codes)}>
        {codes.map((code) => (
          <li key={code} {...stylex.props(s.code)}>
            {code}
          </li>
        ))}
      </ol>
      <div {...stylex.props(s.tools)}>
        <CopyButton value={text} label={l.copy} labels={{ copy: l.copy, copied: l.copied }}>
          {l.copy}
        </CopyButton>
        <DownloadAction href={`data:text/plain;charset=utf-8,${encodeURIComponent(`${text}\n`)}`} filename={fileName}>
          {l.download}
        </DownloadAction>
      </div>
      <Checkbox isSelected={saved} onChange={setSaved}>
        {l.confirm}
      </Checkbox>
      {logoutOtherSessions ? (
        <Checkbox name="logout-sessions" value="on" isSelected={logout} onChange={setLogout}>
          {l.logoutOtherSessions}
        </Checkbox>
      ) : null}
    </AuthForm>
  );
}
