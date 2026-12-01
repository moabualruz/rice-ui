import { type AuthenticatorListProps, defaultAuthenticatorListLabels } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useId, useState } from 'react';

import { AuthForm, useAuthForm } from './shared';

// AuthenticatorList is Keycloak select-authenticator, "try another way" (web only; a native app never sees this step):
// one button per authentication method with its title and help text. With a formAction each button is a submit named
// `authenticationExecution` with the method's id; without one it calls onSelect. After a post the buttons turn busy and
// a second choice is refused.

const s = stylex.create({
  section: { display: 'grid', gap: t.sp4, minWidth: 0 },
  heading: { margin: 0, fontSize: t.fs2, fontWeight: t.fwEmph },
  list: { display: 'grid', gap: t.sp3, margin: 0, padding: 0, listStyleType: 'none' },
  option: {
    display: 'grid',
    gap: t.sp1,
    inlineSize: '100%',
    minBlockSize: t.targetMin,
    paddingBlock: t.sp4,
    paddingInline: t.sp5,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: { default: t.surface2, ':hover': t.border },
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    textAlign: 'start',
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  busy: { cursor: 'progress', opacity: 0.8 },
  title: { fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  description: { fontSize: t.fs1, color: t.fg2, overflowWrap: 'anywhere' },
});

export type { AuthenticatorListLabels, AuthenticatorListProps, AuthenticatorOption } from '@moabualruz/rice-ui-core/contracts';
export { defaultAuthenticatorListLabels };

type OptionsProps = Pick<AuthenticatorListProps, 'options' | 'onSelect'> & { heading: string };

function Options({ options, onSelect, heading }: OptionsProps) {
  const { native, busy } = useAuthForm();
  const headingId = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <section aria-labelledby={headingId} {...stylex.props(s.section)}>
      <h2 id={headingId} {...stylex.props(s.heading)}>
        {heading}
      </h2>
      <ul {...stylex.props(s.list)}>
        {options.map((option) => (
          <li key={option.id}>
            <button
              type={native ? 'submit' : 'button'}
              name={native ? 'authenticationExecution' : undefined}
              value={native ? option.id : undefined}
              aria-disabled={busy || undefined}
              aria-busy={busy && chosen === option.id ? true : undefined}
              onClick={() => {
                if (busy) return;
                setChosen(option.id);
                if (!native) onSelect?.(option.id);
              }}
              {...stylex.props(s.option, busy && s.busy)}
            >
              <span {...stylex.props(s.title)}>{option.title}</span>
              {option.description ? <span {...stylex.props(s.description)}>{option.description}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AuthenticatorList({ options, onSelect, formAction, hiddenFields, labels, testID }: AuthenticatorListProps) {
  const l = useLabels('authenticatorList', labels);
  if (options.length === 0) return null;
  if (formAction === undefined)
    return (
      <div data-testid={testID}>
        <Options options={options} onSelect={onSelect} heading={l.heading} />
      </div>
    );
  return (
    <AuthForm formAction={formAction} hiddenFields={hiddenFields} submit={null} testID={testID}>
      <Options options={options} heading={l.heading} />
    </AuthForm>
  );
}
