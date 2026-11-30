import type { AuthAction, AuthFormTarget, AuthTone, PasswordPolicyLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { createContext, type FormEvent, type ReactNode, useContext, useEffect, useState } from 'react';
import { TextField as AriaTextField, Input } from 'react-aria-components';

import { Description, FieldError, Label } from '../forms/Chrome';
import { Form } from '../forms/Form';
import { f } from '../forms/styles';
import { Button, buttonStyle } from '../ui/Button';

// The internal parts the authentication components share (docs/auth.md). AuthForm is the one submission model: with a
// `formAction` it is a real HTML form (method post, the hidden fields, named submit buttons) that the browser posts to
// Keycloak; without one it prevents the post and calls back. After a native post the submit buttons turn busy and a
// second submit is refused, but nothing is disabled: the browser builds the posted entries after the submit handlers
// run, and a disabled field or submitter would be left out. The primary submit is the first submit button in DOM order,
// so Enter in a field never posts a secondary action such as `cancel-aia`.

const s = stylex.create({
  actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4 },
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minBlockSize: t.targetMin,
    color: t.accentText,
    textDecorationLine: 'underline',
    textUnderlineOffset: '2px',
    fontWeight: t.fwEmph,
    overflowWrap: 'anywhere',
    borderRadius: t.rSm,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  anchorButton: { textDecorationLine: 'none', outlineStyle: { default: 'none', ':focus-visible': 'solid' }, outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
  policy: { display: 'grid', gap: t.sp2, margin: 0, fontSize: t.fs1, color: t.fg2 },
  policyHeading: { margin: 0, fontWeight: t.fwEmph },
  policyList: { display: 'grid', gap: t.sp1, margin: 0, paddingInlineStart: 0, listStyleType: 'none' },
  policyItem: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: t.sp3, overflowWrap: 'anywhere' },
  policyGlyph: { inlineSize: '1em', textAlign: 'center', flexShrink: 0 },
  met: { color: t.success, fontWeight: t.fwEmph },
  unmet: { color: t.fg3 },
});

/** The browser navigation the components call for a locale or provider link; a test replaces `assign`. */
export const navigation = {
  assign(url: string) {
    window.location.assign(url);
  },
};

type FormState = { native: boolean; busy: boolean };
const AuthFormContext = createContext<FormState>({ native: false, busy: false });

/** useAuthForm tells a part inside AuthForm whether the form posts natively and whether it is busy. */
export function useAuthForm(): FormState {
  return useContext(AuthFormContext);
}

/** toneOf maps an authentication tone to the kit tone (Notice, toneGlyph). */
export function toneOf(tone: AuthTone): 'success' | 'info' | 'warn' | 'danger' {
  return tone === 'warning' ? 'warn' : tone === 'error' ? 'danger' : tone;
}

const variantOf = (action: AuthAction) => (action.variant === 'primary' ? 'primary' : action.variant === 'link' ? 'ghost' : 'default');

/**
 * AuthActionView renders one AuthAction: inside a posting form a `name` makes it a submit button with that name and
 * value; an `href` is a link (a link look by default, a button look for a primary or secondary variant); otherwise it
 * is a button that runs `onPress`.
 */
export function AuthActionView({ action }: { action: AuthAction }) {
  const form = useContext(AuthFormContext);
  if (action.name && form.native)
    return (
      <button
        type="submit"
        name={action.name}
        value={action.value ?? ''}
        aria-disabled={form.busy || undefined}
        data-testid={action.testID}
        {...buttonStyle(variantOf(action), false, form.busy)}
      >
        {action.label}
      </button>
    );
  if (action.href) {
    const look = action.variant === 'primary' || action.variant === 'secondary' ? [buttonStyle(variantOf(action)), stylex.props(s.anchorButton)] : [stylex.props(s.link)];
    const className = look.map((style) => style.className ?? '').join(' ');
    return (
      <a href={action.href} data-testid={action.testID} className={className}>
        {action.label}
      </a>
    );
  }
  return (
    <Button variant={variantOf(action)} onPress={action.onPress} testID={action.testID}>
      {action.label}
    </Button>
  );
}

export function AuthActions({ actions }: { actions?: AuthAction[] }) {
  if (!actions?.length) return null;
  return (
    <div {...stylex.props(s.actions)}>
      {actions.map((action) => (
        <AuthActionView key={`${action.label}-${action.name ?? action.href ?? ''}`} action={action} />
      ))}
    </div>
  );
}

export type AuthFormProps = AuthFormTarget & {
  /** The primary submit's words; null for a form whose only submits are named actions. */
  submit: { label: string; pending: string; isDisabled?: boolean } | null;
  actions?: AuthAction[];
  isPending?: boolean;
  /** Client checks before the primary submit; false stops the submit. Named secondary actions skip them. */
  check?: () => boolean;
  /** The app path: called when there is no formAction and the primary submit passed its checks. */
  onSubmit?: () => void;
  /** The app path for a named action submitted without a formAction never happens: such an action renders as a button. */
  children: ReactNode;
  testID?: string;
  id?: string;
  'aria-label'?: string;
};

export function AuthForm({ formAction, hiddenFields, submit, actions, isPending, check, onSubmit, children, testID, id, 'aria-label': ariaLabel }: AuthFormProps) {
  const [posted, setPosted] = useState(false);
  const busy = Boolean(isPending) || posted;
  const native = formAction !== undefined;
  // A page restored from the back-forward cache keeps its state; the post it made is over, so the form is usable again.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setPosted(false);
    };
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);
  const handle = (event: FormEvent<HTMLFormElement>) => {
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const secondary = submitter?.hasAttribute('name') ?? false;
    if (busy) {
      event.preventDefault();
      return;
    }
    if (!secondary && check && !check()) {
      event.preventDefault();
      return;
    }
    if (native) {
      setPosted(true);
      return;
    }
    event.preventDefault();
    if (!secondary) onSubmit?.();
  };
  return (
    <Form id={id} aria-label={ariaLabel} data-testid={testID} {...(native ? { method: 'post', action: formAction } : {})} onSubmit={handle}>
      <AuthFormContext.Provider value={{ native, busy }}>
        {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {children}
        {submit || actions?.length ? (
          <div {...stylex.props(s.actions)}>
            {submit ? (
              <button
                type="submit"
                disabled={submit.isDisabled}
                aria-disabled={busy || undefined}
                aria-busy={busy || undefined}
                data-auth-primary=""
                {...buttonStyle('primary', false, busy)}
              >
                {busy ? submit.pending : submit.label}
              </button>
            ) : null}
            {actions?.map((action) => (
              <AuthActionView key={`${action.label}-${action.name ?? action.href ?? ''}`} action={action} />
            ))}
          </div>
        ) : null}
      </AuthFormContext.Provider>
    </Form>
  );
}

const RULE_LABEL = {
  length: 'policyLength',
  maxLength: 'policyMaxLength',
  digits: 'policyDigits',
  lowerCase: 'policyLowerCase',
  upperCase: 'policyUpperCase',
  specialChars: 'policySpecialChars',
  notUsername: 'policyNotUsername',
  notEmail: 'policyNotEmail',
} as const satisfies Record<string, keyof PasswordPolicyLabels>;

export type PolicyCheck = { id: keyof typeof RULE_LABEL; count?: number; met: boolean };

/** PolicyHints lists the password rules with Met or Not met in words and a glyph, so the state is never a color alone. */
export function PolicyHints({ id, checks, labels }: { id: string; checks: PolicyCheck[]; labels: PasswordPolicyLabels }) {
  if (checks.length === 0) return null;
  return (
    <div id={id} {...stylex.props(s.policy)}>
      <p {...stylex.props(s.policyHeading)}>{labels.policyHeading}</p>
      <ul {...stylex.props(s.policyList)}>
        {checks.map((check) => (
          <li key={check.id} data-met={check.met} {...stylex.props(s.policyItem)}>
            <span aria-hidden="true" {...stylex.props(s.policyGlyph, check.met ? s.met : s.unmet)}>
              {check.met ? '✓' : '○'}
            </span>
            <span>{formatMessage(labels[RULE_LABEL[check.id]], check.count === undefined ? {} : { count: check.count })}</span>
            <span {...stylex.props(check.met ? s.met : s.unmet)}>{check.met ? labels.policyMet : labels.policyUnmet}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type AuthInputProps = {
  label: string;
  /** Names the input without a visible label (one value of a multivalued attribute under its group legend). */
  hideLabel?: boolean;
  name: string;
  type: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  /** Marks the input invalid when the message is shown elsewhere (under a multivalued group). */
  isInvalid?: boolean;
  /** The id of a message outside the field that describes it. */
  describedBy?: string;
  description?: string;
  isRequired?: boolean;
  isReadOnly?: boolean;
  autoComplete?: string;
  placeholder?: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'email' | 'tel' | 'url';
  requiredLabel: string;
  testID?: string;
};

/**
 * AuthInput is a React Aria text field with a real input `type` (email, tel, url, number, date, datetime-local) and any
 * autocomplete token, which the user profile needs and the kit TextField does not offer. Same chrome as the kit fields.
 */
export function AuthInput(props: AuthInputProps) {
  return (
    <AriaTextField
      name={props.name}
      type={props.type}
      value={props.value}
      onChange={props.onChange}
      onBlur={props.onBlur}
      isRequired={props.isRequired}
      isReadOnly={props.isReadOnly}
      isInvalid={props.error || props.isInvalid ? true : undefined}
      aria-describedby={props.describedBy}
      validationBehavior="aria"
      autoComplete={props.autoComplete}
      inputMode={props.inputMode}
      aria-label={props.hideLabel ? props.label : undefined}
      className={stylex.props(f.field).className ?? ''}
    >
      {props.hideLabel ? null : (
        <Label required={props.isRequired} requiredLabel={props.requiredLabel}>
          {props.label}
        </Label>
      )}
      <Input
        placeholder={props.placeholder}
        data-testid={props.testID}
        className={({ isFocusVisible, isInvalid }) => stylex.props(f.input, isFocusVisible && f.focused, isInvalid && f.invalid, props.isReadOnly && f.readOnly).className ?? ''}
      />
      <Description>{props.description}</Description>
      <FieldError>{props.error}</FieldError>
    </AriaTextField>
  );
}
