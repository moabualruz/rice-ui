import { type AuthFieldProblem, type AuthProfileField, passwordPolicyChecks, profileSections, profileValues, validateProfileField } from '@moabualruz/rice-ui-core/auth';
import { defaultUserProfileFormLabels, type UserProfileFormLabels, type UserProfileFormProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useId, useRef, useState } from 'react';

import { Checkbox, CheckboxGroup } from '../forms/Checkbox';
import { PasswordField } from '../forms/PasswordField';
import { Radio, RadioGroup } from '../forms/RadioGroup';
import { Select } from '../forms/Select';
import { f } from '../forms/styles';
import { TextArea } from '../forms/TextField';
import { Button } from '../ui/Button';
import { v } from '../viewers/parts';
import { AuthForm, AuthInput, PolicyHints } from './shared';

// UserProfileForm is the Keycloak declarative user profile as a form (docs/auth.md): registration, update profile,
// identity provider review and the in-app profile screen. Fields come from core `normalizeUserProfile`; consecutive
// fields of one group become a fieldset with the group header and description (`profileSections`). Each field is checked
// with core `validateProfileField` when it is left (a choice when it changes) and again on the primary submit; a server
// error for the field wins over the local one. Posted names are the attribute names, one input per value for a
// multivalued attribute, plus `password` and `password-confirm`. Hidden attributes post as hidden inputs.

const s = stylex.create({
  fieldset: { display: 'grid', gap: t.sp6, minWidth: 0, margin: 0, padding: 0, borderWidth: 0 },
  legend: { padding: 0, marginBlockEnd: t.sp4, fontSize: t.fs2, fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  groupDescription: { margin: 0, color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
  values: { display: 'grid', gap: t.sp3, minWidth: 0, margin: 0, padding: 0, borderWidth: 0 },
  valueLegend: { padding: 0, marginBlockEnd: t.sp2, fontSize: t.fs1, fontWeight: t.fwEmph, color: t.fg2, overflowWrap: 'anywhere' },
  valueRow: { display: 'flex', alignItems: 'flex-start', gap: t.sp3, minWidth: 0 },
  valueInput: { flex: 1, minWidth: 0 },
});

export type { UserProfileFormLabels, UserProfileFormProps, UserProfileFormValues } from '@moabualruz/rice-ui-core/contracts';
export { defaultUserProfileFormLabels };

const TEMPLATE: Record<AuthFieldProblem['code'], keyof UserProfileFormLabels> = {
  required: 'required',
  'length-min': 'lengthMin',
  'length-max': 'lengthMax',
  pattern: 'pattern',
  email: 'email',
  uri: 'uri',
  integer: 'integer',
  number: 'number',
  'number-min': 'numberMin',
  'number-max': 'numberMax',
  option: 'option',
  'values-min': 'valuesMin',
  'values-max': 'valuesMax',
};

/** problemText turns a validator problem into the field's message through the labels' templates. */
export function problemText(problem: AuthFieldProblem, label: string, labels: UserProfileFormLabels): string {
  if (problem.code === 'pattern' && problem.message) return problem.message;
  const values: Record<string, string | number> = { label };
  if ('min' in problem) values.min = problem.min;
  if ('max' in problem) values.max = problem.max;
  return formatMessage(labels[TEMPLATE[problem.code]], values);
}

const INPUT_MODE = { email: 'email', tel: 'tel', url: 'url', number: 'decimal' } as const;
const CHOICES = new Set(['select', 'multiselect', 'radio', 'checkbox']);

export function UserProfileForm({
  fields,
  values: controlled,
  onChange,
  errors,
  password,
  identity,
  actions,
  isPending,
  onSubmit,
  formAction,
  hiddenFields,
  labels,
  testID,
}: UserProfileFormProps) {
  const l = useLabels('userProfileForm', labels);
  const field = useLabels('field');
  const formId = useId();
  const hintsId = useId();
  const [own, setOwn] = useState(() => profileValues(fields));
  const values = controlled ?? own;
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [secret, setSecret] = useState('');
  const [confirm, setConfirm] = useState('');
  const [failed, setFailed] = useState<string[]>([]);
  const removed = useRef<{ name: string; index: number } | null>(null);

  // The invalid marker can belong to a group or select wrapper. Focus its control in form order.
  useEffect(() => {
    if (!failed.length) return;
    // convention-ok: selectors for the editable controls
    const selector = '[data-invalid] :is(input:not([type="hidden"]), textarea, button[aria-haspopup="listbox"]):enabled';
    document.getElementById(formId)?.querySelector<HTMLElement>(selector)?.focus();
  }, [failed, formId]);

  useEffect(() => {
    if (!removed.current) return;
    const { name, index } = removed.current;
    removed.current = null;
    const group = document.getElementById(`${formId}-values-${name}`);
    const position = Math.min(index, (values[name]?.length ?? 0) - 1);
    (group?.querySelectorAll('input')[position] ?? group?.querySelector('button'))?.focus();
  }, [formId, values]);

  const valuesOf = (item: AuthProfileField) => (Object.hasOwn(values, item.name) ? values[item.name] : item.values);
  const check = (item: AuthProfileField, next: string[]) => {
    const problem = validateProfileField(item, next);
    setProblems((current) => {
      const { [item.name]: _, ...rest } = current;
      return problem ? { ...rest, [item.name]: problemText(problem, item.label, l) } : rest;
    });
  };
  const change = (item: AuthProfileField, next: string[]) => {
    if (failed.length) setFailed([]);
    const all = { ...values, [item.name]: next };
    if (!controlled) setOwn(all);
    onChange?.(all);
    if (CHOICES.has(item.input) || (Object.hasOwn(problems, item.name) && problems[item.name])) check(item, next);
  };
  const errorOf = (name: string) => (errors && Object.hasOwn(errors, name) ? errors[name] : undefined) ?? (Object.hasOwn(problems, name) ? problems[name] : undefined);

  const mismatch = password?.confirm && confirm !== '' && confirm !== secret;
  const passwordError = errors?.password ?? problems.password;
  const confirmError = errors?.['password-confirm'] ?? problems['password-confirm'];

  const checkAll = () => {
    const found: Record<string, string> = Object.create(null);
    for (const item of fields) {
      if (item.input === 'hidden') continue;
      const problem = validateProfileField(item, valuesOf(item));
      if (problem) found[item.name] = problemText(problem, item.label, l);
    }
    if (password && secret === '') found.password = formatMessage(l.required, { label: l.password });
    if (password?.confirm && confirm !== secret) found['password-confirm'] = l.passwordMismatch;
    setProblems(found);
    const messages = Object.keys(found).map((name) => (errors && Object.hasOwn(errors, name) ? errors[name] : found[name]));
    setFailed(messages);
    return messages.length === 0;
  };

  const renderField = (item: AuthProfileField) => {
    const current = valuesOf(item);
    const error = errorOf(item.name);
    const description = [item.helperBefore, item.helperAfter].filter(Boolean).join(' ') || undefined;
    const common = { isRequired: item.required, isReadOnly: item.readOnly };
    const options = item.options.map((option) => ({ id: option.value, label: option.label }));
    switch (item.input) {
      case 'textarea':
        return (
          <TextArea
            key={item.name}
            label={item.label}
            name={item.name}
            value={current[0] ?? ''}
            onChange={(value) => change(item, [value])}
            onFocusChange={(focused) => (focused ? undefined : check(item, valuesOf(item)))}
            error={error}
            description={description}
            placeholder={item.placeholder}
            {...common}
          />
        );
      case 'select':
        return (
          <div key={item.name}>
            <Select
              label={item.label}
              name={item.name}
              items={options}
              value={current[0] || null}
              onChange={(key) => change(item, key === null ? [] : [String(key)])}
              placeholder={item.placeholder ?? l.choose}
              isRequired={item.required}
              isDisabled={item.readOnly}
              isInvalid={error ? true : undefined}
              errorMessage={error}
              description={description}
              labels={{ required: field.required }}
            />
            {item.readOnly ? <ReadOnlyValues name={item.name} values={current} /> : null}
          </div>
        );
      case 'multiselect':
        return (
          <div key={item.name}>
            <Select<'multiple'>
              label={item.label}
              name={item.name}
              selectionMode="multiple"
              items={options}
              value={current.filter(Boolean)}
              onChange={(keys) => change(item, keys.map(String))}
              placeholder={item.placeholder ?? l.choose}
              isRequired={item.required}
              isDisabled={item.readOnly}
              isInvalid={error ? true : undefined}
              errorMessage={error}
              description={description}
              labels={{ required: field.required }}
            />
            {item.readOnly ? <ReadOnlyValues name={item.name} values={current} /> : null}
          </div>
        );
      case 'radio':
        return (
          <RadioGroup
            key={item.name}
            label={item.label}
            name={item.name}
            value={current[0] || null}
            onChange={(value) => change(item, [value])}
            isInvalid={error ? true : undefined}
            errorMessage={error}
            description={description}
            labels={{ required: field.required }}
            {...common}
          >
            {item.options.map((option) => (
              <Radio key={option.value} value={option.value}>
                {option.label}
              </Radio>
            ))}
          </RadioGroup>
        );
      case 'checkbox':
        return (
          <CheckboxGroup
            key={item.name}
            label={item.label}
            name={item.name}
            value={current.filter(Boolean)}
            onChange={(next) => change(item, next)}
            isInvalid={error ? true : undefined}
            errorMessage={error}
            description={description}
            labels={{ required: field.required }}
            {...common}
          >
            {item.options.map((option) => (
              <Checkbox key={option.value} value={option.value}>
                {option.label}
              </Checkbox>
            ))}
          </CheckboxGroup>
        );
      default: {
        const type = item.input === 'text' ? 'text' : item.input;
        const inputMode = INPUT_MODE[item.input as keyof typeof INPUT_MODE];
        if (!item.multivalued)
          return (
            <AuthInput
              key={item.name}
              label={item.label}
              name={item.name}
              type={type}
              value={current[0] ?? ''}
              onChange={(value) => change(item, [value])}
              onBlur={() => check(item, valuesOf(item))}
              error={error}
              description={description}
              autoComplete={item.autoComplete}
              placeholder={item.placeholder}
              inputMode={inputMode}
              requiredLabel={field.required}
              {...common}
            />
          );
        const groupId = `${formId}-values-${item.name}`;
        const errorId = `${formId}-${item.name}-error`;
        return (
          <fieldset key={item.name} id={groupId} aria-describedby={error ? errorId : undefined} {...stylex.props(s.values)}>
            <legend {...stylex.props(s.valueLegend)}>
              {item.label}
              {item.required ? <span {...stylex.props(f.required)}>{` (${field.required})`}</span> : null}
            </legend>
            {description ? <p {...stylex.props(f.description)}>{description}</p> : null}
            {current.map((value, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the values of one attribute are positional; the index is their identity
              <div key={index} {...stylex.props(s.valueRow)}>
                <div {...stylex.props(s.valueInput)}>
                  <AuthInput
                    hideLabel
                    label={`${item.label} ${index + 1}`}
                    name={item.name}
                    type={type}
                    value={value}
                    onChange={(next) =>
                      change(
                        item,
                        current.map((old, i) => (i === index ? next : old)),
                      )
                    }
                    onBlur={() => check(item, valuesOf(item))}
                    isInvalid={error ? true : undefined}
                    describedBy={error ? errorId : undefined}
                    autoComplete={item.autoComplete}
                    placeholder={item.placeholder}
                    inputMode={inputMode}
                    requiredLabel={field.required}
                    isReadOnly={item.readOnly}
                  />
                </div>
                {current.length > 1 && !item.readOnly ? (
                  <Button
                    variant="ghost"
                    onPress={() => {
                      removed.current = { name: item.name, index };
                      change(
                        item,
                        current.filter((_, i) => i !== index),
                      );
                    }}
                  >
                    {formatMessage(l.removeValue, { label: item.label, index: index + 1 })}
                  </Button>
                ) : null}
              </div>
            ))}
            {item.readOnly || (item.constraints.maxValues !== undefined && current.length >= item.constraints.maxValues) ? null : (
              <div>
                <Button small onPress={() => change(item, [...current, ''])}>
                  {formatMessage(l.addValue, { label: item.label })}
                </Button>
              </div>
            )}
            {error ? (
              <p id={errorId} {...stylex.props(f.error)}>
                <span aria-hidden="true" {...stylex.props(f.errorGlyph)}>
                  !
                </span>
                <span>{error}</span>
              </p>
            ) : null}
          </fieldset>
        );
      }
    }
  };

  const checks = password ? passwordPolicyChecks(password.policy, secret, identity) : [];
  return (
    <AuthForm
      id={formId}
      formAction={formAction}
      hiddenFields={hiddenFields}
      isPending={isPending}
      submit={{ label: l.submit, pending: l.submitting }}
      actions={actions}
      check={checkAll}
      onSubmit={() => onSubmit?.({ attributes: values, ...(password ? { password: secret } : {}) })}
      testID={testID}
    >
      <span role="alert" {...stylex.props(v.srOnly)}>
        {failed.map((message, index) => `${index + 1}. ${message}`).join(' ')}
      </span>
      {fields
        .filter((item) => item.input === 'hidden')
        .flatMap((item) =>
          valuesOf(item).map((value, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the values of one attribute are positional; the index is their identity
            <input key={`${item.name}-${index}`} type="hidden" name={item.name} value={value} />
          )),
        )}
      {profileSections(fields).map((section, index) =>
        section.group ? (
          <fieldset key={section.group.name} {...stylex.props(s.fieldset)}>
            <legend {...stylex.props(s.legend)}>{section.group.header ?? section.group.name}</legend>
            {section.group.description ? <p {...stylex.props(s.groupDescription)}>{section.group.description}</p> : null}
            {section.fields.map(renderField)}
          </fieldset>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: ungrouped sections have no name; their position is their identity
          <div key={`section-${index}`} {...stylex.props(s.fieldset)}>
            {section.fields.map(renderField)}
          </div>
        ),
      )}
      {password ? (
        <>
          <PasswordField
            label={l.password}
            name="password"
            purpose="new-password"
            value={secret}
            onChange={(value) => {
              setSecret(value);
              if (failed.length) setFailed([]);
              if (problems.password) setProblems(({ password: _, ...rest }) => rest);
            }}
            isRequired
            labels={{ required: field.required }}
            aria-describedby={checks.length ? hintsId : undefined}
            isInvalid={passwordError ? true : undefined}
            errorMessage={passwordError}
          />
          <PolicyHints id={hintsId} checks={checks} labels={l} />
          {password.confirm ? (
            <PasswordField
              label={l.passwordConfirm}
              name="password-confirm"
              purpose="new-password"
              value={confirm}
              onChange={(value) => {
                setConfirm(value);
                if (failed.length) setFailed([]);
                if (value === secret) setProblems(({ 'password-confirm': _, ...rest }) => rest);
              }}
              onBlur={() => (mismatch ? setProblems((current) => ({ ...current, 'password-confirm': l.passwordMismatch })) : undefined)}
              isRequired
              labels={{ required: field.required }}
              isInvalid={confirmError ? true : undefined}
              errorMessage={confirmError}
            />
          ) : null}
        </>
      ) : null}
    </AuthForm>
  );
}

/** ReadOnlyValues posts the values of a read-only choice, whose disabled control the browser would leave out. */
function ReadOnlyValues({ name, values }: { name: string; values: string[] }) {
  return (
    <>
      {values.filter(Boolean).map((value) => (
        <input key={value} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}
