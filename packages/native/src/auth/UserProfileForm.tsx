import { type AuthFieldProblem, type AuthProfileField, passwordPolicyChecks, profileSections, profileValues, validateProfileField } from '@moabualruz/rice-ui-core/auth/profile';
import { defaultUserProfileFormLabels, type TextAutoComplete, type TextInputMode, type UserProfileFormLabels, type UserProfileFormProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Checkbox, CheckboxGroup } from '../forms/Checkbox.tsx';
import { DateField } from '../forms/DateField.tsx';
import { Radio, RadioGroup } from '../forms/RadioGroup.tsx';
import { Select } from '../forms/Select.tsx';
import { TextField } from '../forms/TextField.tsx';
import { useTheme } from '../theme.tsx';
import { AuthActionRow, useChoiceLabels } from './actions.tsx';

// UserProfileForm is the native renderer of the shared UserProfileForm contract (docs/auth.md): the Keycloak declarative
// user profile as kit controls, for the in-app profile screen. Groups become sections with a header and description;
// each input kind maps to a kit control (multi-line text, keyboard hints for email, tel, url and number, DateField, the
// Select sheet, CheckboxGroup, RadioGroup; hidden fields are not drawn but keep their values). A multivalued text field
// has add and remove buttons. A field is checked with core `validateProfileField` on blur (on change for a choice), and
// a server error for the field wins. The optional password and confirmation show the realm's policy as words with a met
// or not met state. Submit checks every field and calls `onSubmit` with `{ attributes, password }`. Native never posts to
// Keycloak: `formAction` and `hiddenFields` are accepted and ignored.

export type { UserProfileFormLabels, UserProfileFormProps, UserProfileFormValues } from '@moabualruz/rice-ui-core/contracts';
export { defaultUserProfileFormLabels };

type Values = Record<string, string[]>;

const PROBLEM: Record<AuthFieldProblem['code'], keyof UserProfileFormLabels> = {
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

const POLICY = {
  length: 'policyLength',
  maxLength: 'policyMaxLength',
  digits: 'policyDigits',
  lowerCase: 'policyLowerCase',
  upperCase: 'policyUpperCase',
  specialChars: 'policySpecialChars',
  notUsername: 'policyNotUsername',
  notEmail: 'policyNotEmail',
} as const;

const INPUT_MODE: Partial<Record<AuthProfileField['input'], TextInputMode>> = { email: 'email', tel: 'tel', url: 'url', number: 'decimal' };
const AUTOCOMPLETE = new Set<string>(['off', 'name', 'email', 'username', 'tel', 'street-address', 'postal-code', 'one-time-code']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** problemText turns a validator problem into the userProfileForm template, filled with the field label and the bound. */
export function problemText(l: UserProfileFormLabels, field: AuthProfileField, problem: AuthFieldProblem): string {
  if (problem.code === 'pattern' && problem.message) return problem.message;
  const bound: Record<string, number> = 'min' in problem ? { min: problem.min } : 'max' in problem ? { max: problem.max } : {};
  return formatMessage(l[PROBLEM[problem.code]], { label: field.label, ...bound });
}

function passwordProblems(l: UserProfileFormLabels, password: string, confirm: string, withConfirm: boolean): { password?: string; confirm?: string } {
  return {
    ...(password === '' ? { password: formatMessage(l.required, { label: l.password }) } : {}),
    ...(withConfirm && confirm !== password ? { confirm: l.passwordMismatch } : {}),
  };
}

export function UserProfileForm(props: UserProfileFormProps) {
  const t = useTheme();
  const l = useLabels('userProfileForm', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const choice = useChoiceLabels();
  const [inner, setInner] = useState<Values>(() => profileValues(props.fields));
  const values = props.values ?? inner;
  const latest = useRef(values);
  latest.current = values;
  const [problems, setProblems] = useState<Record<string, string | undefined>>({});
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const policy = props.password?.policy;
  const withConfirm = !!props.password?.confirm;

  const valuesOf = (field: AuthProfileField, from: Values = latest.current) => (Object.hasOwn(from, field.name) ? from[field.name] : field.values);
  const check = (field: AuthProfileField, from?: Values) => {
    const problem = validateProfileField(field, valuesOf(field, from));
    setProblems((p) => ({ ...p, [field.name]: problem ? problemText(l, field, problem) : undefined }));
  };
  const update = (field: AuthProfileField, next: string[], validate = false) => {
    const all = { ...latest.current, [field.name]: next };
    latest.current = all;
    if (!props.values) setInner(all);
    props.onChange?.(all);
    if (validate) check(field, all);
  };
  const errorOf = (name: string) =>
    (props.errors && Object.hasOwn(props.errors, name) ? props.errors[name] : undefined) ?? (Object.hasOwn(problems, name) ? problems[name] : undefined);

  const submit = () => {
    if (props.isPending) return;
    const found: Record<string, string | undefined> = Object.create(null);
    for (const field of props.fields) {
      if (field.input === 'hidden') continue;
      const problem = validateProfileField(field, valuesOf(field));
      if (problem) found[field.name] = problemText(l, field, problem);
    }
    if (props.password) {
      const pw = passwordProblems(l, password, confirm, withConfirm);
      if (pw.password) found.password = pw.password;
      if (pw.confirm) found['password-confirm'] = pw.confirm;
    }
    setProblems(found);
    if (Object.values(found).some(Boolean)) return;
    props.onSubmit?.({ attributes: { ...latest.current, ...Object.fromEntries(props.fields.map((f) => [f.name, valuesOf(f)])) }, ...(props.password ? { password } : {}) });
  };

  const renderField = (field: AuthProfileField) => {
    const current = valuesOf(field);
    const error = errorOf(field.name);
    const description = [field.helperBefore, field.helperAfter].filter(Boolean).join(' ') || undefined;
    const testID = `profile-${field.name}`;
    const options = field.options.map((o) => ({ id: o.value, label: o.label }));
    switch (field.input) {
      case 'select':
        return (
          <Select
            key={field.name}
            label={field.label}
            items={options}
            selectedKey={current[0] || null}
            onSelectionChange={(key) => update(field, [key], true)}
            description={description}
            error={error}
            isRequired={field.required}
            isDisabled={field.readOnly}
            labels={choice}
            placeholder={l.choose}
          />
        );
      case 'multiselect':
      case 'checkbox':
        return (
          <CheckboxGroup
            key={field.name}
            label={field.label}
            value={current.filter((v) => v !== '')}
            onChange={(next) => update(field, next, true)}
            description={description}
            error={error}
            isRequired={field.required}
            isDisabled={field.readOnly}
            labels={choice}
          >
            {field.options.map((o) => (
              <Checkbox key={o.value} label={o.label} value={o.value} />
            ))}
          </CheckboxGroup>
        );
      case 'radio':
        return (
          <RadioGroup
            key={field.name}
            label={field.label}
            value={current[0] || undefined}
            onValueChange={(next) => update(field, [next], true)}
            description={description}
            error={error}
            isRequired={field.required}
            isDisabled={field.readOnly}
            labels={choice}
          >
            {field.options.map((o) => (
              <Radio key={o.value} label={o.label} value={o.value} />
            ))}
          </RadioGroup>
        );
      case 'date':
        return (
          <DateField
            key={field.name}
            label={field.label}
            value={ISO_DATE.test(current[0] ?? '') ? (current[0] as string) : ''}
            onChange={(next) => update(field, [next], true)}
            description={description}
            error={error}
            isRequired={field.required}
            isReadOnly={field.readOnly}
            testID={testID}
          />
        );
      default:
        return renderText(field, current, error, description, testID);
    }
  };

  const renderText = (field: AuthProfileField, current: string[], error: string | undefined, description: string | undefined, testID: string) => {
    const common = {
      inputMode: INPUT_MODE[field.input],
      multiline: field.input === 'textarea',
      placeholder: field.placeholder,
      autoComplete: field.autoComplete && AUTOCOMPLETE.has(field.autoComplete) ? (field.autoComplete as TextAutoComplete) : undefined,
      isRequired: field.required,
      isReadOnly: field.readOnly,
      onFocusChange: (focused: boolean) => {
        if (!focused) check(field);
      },
    };
    if (!field.multivalued) {
      return (
        <TextField
          key={field.name}
          {...common}
          label={field.label}
          value={current[0] ?? ''}
          onChange={(text) => update(field, [text])}
          description={description}
          error={error}
          testID={testID}
        />
      );
    }
    const rows = current.length ? current : [''];
    return (
      <View key={field.name} style={{ gap: t.sp3 }} testID={`${testID}-values`}>
        {rows.map((value, index) => (
          // The values have no identity of their own; the position is the key.
          // biome-ignore lint/suspicious/noArrayIndexKey: a value list edited in place
          <View key={index} style={{ gap: t.sp2 }}>
            <TextField
              {...common}
              label={field.label}
              value={value}
              onChange={(text) =>
                update(
                  field,
                  rows.map((v, i) => (i === index ? text : v)),
                )
              }
              description={index === 0 ? description : undefined}
              error={index === 0 ? error : undefined}
              testID={`${testID}-${index}`}
            />
            {rows.length > 1 && !field.readOnly ? (
              <View style={{ alignItems: 'flex-start' }}>
                <Button
                  small
                  variant="ghost"
                  onPress={() =>
                    update(
                      field,
                      rows.filter((_, i) => i !== index),
                      true,
                    )
                  }
                  accessibilityLabel={formatMessage(l.removeValue, { label: field.label, index: index + 1 })}
                  testID={`${testID}-remove-${index}`}
                >
                  {formatMessage(l.removeValue, { label: field.label, index: index + 1 })}
                </Button>
              </View>
            ) : null}
          </View>
        ))}
        {field.readOnly ? null : (
          <View style={{ alignItems: 'flex-start' }}>
            <Button small onPress={() => update(field, [...rows, ''])} testID={`${testID}-add`}>
              {formatMessage(l.addValue, { label: field.label })}
            </Button>
          </View>
        )}
      </View>
    );
  };

  const checks = props.password ? passwordPolicyChecks(policy, password, props.identity) : [];
  const pwShown = props.password ? passwordProblems(l, password, confirm, withConfirm) : {};
  return (
    <View testID={props.testID ?? 'user-profile-form'} style={{ direction, gap: t.sp6 }}>
      {profileSections(props.fields).map((section, index) => (
        <View
          key={section.group?.name ?? `section-${index}`}
          role={section.group ? 'group' : undefined}
          accessibilityLabel={section.group ? (section.group.header ?? section.group.name) : undefined}
          style={{ gap: t.sp5 }}
          testID={section.group ? `profile-group-${section.group.name}` : undefined}
        >
          {section.group ? (
            <View style={{ gap: t.sp2 }}>
              <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs3, fontWeight: '700' }}>
                {section.group.header ?? section.group.name}
              </Text>
              {section.group.description ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{section.group.description}</Text> : null}
            </View>
          ) : null}
          {section.fields.map(renderField)}
        </View>
      ))}
      {props.password ? (
        <View style={{ gap: t.sp5 }}>
          <TextField
            label={l.password}
            value={password}
            onChange={setPassword}
            onFocusChange={(focused) => {
              if (!focused) setProblems((p) => ({ ...p, password: pwShown.password ? formatMessage(l.required, { label: l.password }) : undefined }));
            }}
            error={errorOf('password')}
            isRequired
            isMasked
            autoCapitalize="none"
            autoCorrect={false}
            testID="profile-password"
          />
          {checks.length ? (
            <View testID="profile-password-policy" style={{ gap: t.sp2 }}>
              <Text accessibilityRole="header" style={{ color: t.fg2, fontSize: t.fs1, fontWeight: '600' }}>
                {l.policyHeading}
              </Text>
              {checks.map((c) => {
                const rule = formatMessage(l[POLICY[c.id]], c.count === undefined ? {} : { count: c.count });
                const state = c.met ? l.policyMet : l.policyUnmet;
                return (
                  <View key={c.id} accessible accessibilityLabel={`${rule}, ${state}`} style={{ flexDirection: 'row', gap: t.sp3 }} testID={`policy-${c.id}`}>
                    <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: c.met ? t.success : t.fg3, fontSize: t.fs1, fontWeight: '700' }}>
                      {c.met ? '✓' : '○'}
                    </Text>
                    <Text style={{ color: t.fg2, fontSize: t.fs1, flexShrink: 1 }}>{`${rule} (${state})`}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          {withConfirm ? (
            <TextField
              label={l.passwordConfirm}
              value={confirm}
              onChange={setConfirm}
              onFocusChange={(focused) => {
                if (!focused) setProblems((p) => ({ ...p, 'password-confirm': pwShown.confirm ? l.passwordMismatch : undefined }));
              }}
              error={errorOf('password-confirm')}
              isRequired
              isMasked
              autoCapitalize="none"
              autoCorrect={false}
              testID="profile-password-confirm"
            />
          ) : null}
        </View>
      ) : null}
      <Button variant="primary" isPending={props.isPending} onPress={submit} testID="profile-submit">
        {props.isPending ? l.submitting : l.submit}
      </Button>
      <AuthActionRow actions={props.actions} isDisabled={props.isPending} testID="profile-actions" />
    </View>
  );
}
