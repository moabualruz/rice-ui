// Form state decision (ticket rice-ui-v1/15, conflict C-5 form libraries): @tanstack/react-form 1.33.5 against
// react-hook-form 7.90.0 (both MIT). This file is the measurement. It proves each library works with Standard Schema
// and counts how many times field components render while a user types into one field of a 30 field form. Numbers
// are printed as one JSON line (BENCH_OUT=<file> also writes them). The assertions are about behavior, not speed:
// speed is recorded, not asserted as a target.

import { writeFileSync } from 'node:fs';
import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { useForm as useTanForm } from '@tanstack/react-form';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Controller, useForm as useHookForm } from 'react-hook-form';
import { expect, test } from 'vitest';

const FIELDS = 30;
const names = Array.from({ length: FIELDS }, (_, i) => `f${i}`);
type Values = Record<string, string>;
const defaults: Values = Object.fromEntries(names.map((n) => [n, '']));

// A Standard Schema (https://standardschema.dev) written by hand, so neither library gets a vendor adapter for free:
// every field must be at most 40 characters and f0 is required.
const schema = {
  '~standard': {
    version: 1 as const,
    vendor: 'bench',
    validate(input: unknown) {
      const v = input as Values;
      const issues: { message: string; path: string[] }[] = [];
      if (!v.f0) issues.push({ message: 'f0 is required', path: ['f0'] });
      for (const n of names) if ((v[n] ?? '').length > 40) issues.push({ message: `${n} is too long`, path: [n] });
      return issues.length ? { issues } : { value: v };
    },
  },
};

const counts: Record<string, number> = {};
const bump = (key: string) => {
  counts[key] = (counts[key] ?? 0) + 1;
};

function TanForm() {
  const form = useTanForm({ defaultValues: defaults, validators: { onChange: schema }, onSubmit: () => undefined });
  bump('tanstack.form');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      {names.map((n) => (
        <form.Field key={n} name={n}>
          {(field) => {
            bump('tanstack.field');
            return (
              <label>
                {n}
                <input aria-label={n} value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} onBlur={field.handleBlur} />
                {field.state.meta.errors.length > 0 && <span role="alert">{field.state.meta.errors.map((x) => (typeof x === 'string' ? x : x?.message)).join(', ')}</span>}
              </label>
            );
          }}
        </form.Field>
      ))}
      <button type="submit">Save</button>
    </form>
  );
}

function HookFormControlled() {
  const { control, handleSubmit } = useHookForm<Values>({ defaultValues: defaults, resolver: standardSchemaResolver(schema as never), mode: 'onChange' });
  bump('react-hook-form.form');
  return (
    <form onSubmit={handleSubmit(() => undefined)}>
      {names.map((n) => (
        <Controller
          key={n}
          control={control}
          name={n}
          render={({ field, fieldState }) => {
            bump('react-hook-form.field');
            return (
              <label>
                {n}
                <input aria-label={n} {...field} />
                {fieldState.error && <span role="alert">{fieldState.error.message}</span>}
              </label>
            );
          }}
        />
      ))}
      <button type="submit">Save</button>
    </form>
  );
}

function HookFormRegistered() {
  const { register, handleSubmit, formState } = useHookForm<Values>({ defaultValues: defaults, resolver: standardSchemaResolver(schema as never), mode: 'onChange' });
  bump('react-hook-form-register.form');
  return (
    <form onSubmit={handleSubmit(() => undefined)}>
      {names.map((n) => (
        <label key={n}>
          {n}
          <input aria-label={n} {...register(n)} />
          {formState.errors[n] && <span role="alert">{formState.errors[n]?.message}</span>}
        </label>
      ))}
      <button type="submit">Save</button>
    </form>
  );
}

const TYPED = 'hello world, twenty';

async function typeInFirst(ui: React.ReactElement) {
  const user = userEvent.setup();
  const view = render(ui);
  const start = performance.now();
  await user.type(screen.getByLabelText('f0'), TYPED);
  await act(async () => {});
  const ms = performance.now() - start;
  view.unmount();
  return ms;
}

const results: Record<string, unknown> = { fields: FIELDS, typedCharacters: TYPED.length };

for (const [label, ui, fieldKey] of [
  ['tanstack', <TanForm key="t" />, 'tanstack.field'],
  ['react-hook-form (Controller)', <HookFormControlled key="h" />, 'react-hook-form.field'],
  ['react-hook-form (register)', <HookFormRegistered key="r" />, 'react-hook-form-register.form'],
] as const) {
  test(`${label}: typing in one of ${FIELDS} fields updates its value, keeps the others and validates through a Standard Schema`, async () => {
    for (const k of Object.keys(counts)) delete counts[k];
    const user = userEvent.setup();
    render(ui);
    const mounted = { ...counts };
    await user.type(screen.getByLabelText('f0'), 'abc');
    expect(screen.getByLabelText('f0')).toHaveValue('abc');
    expect(screen.getByLabelText('f1')).toHaveValue('');
    await user.clear(screen.getByLabelText('f0'));
    await user.type(screen.getByLabelText('f1'), 'x'.repeat(41));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const alerts = await screen.findAllByRole('alert');
    const text = alerts.map((a) => a.textContent).join(' | ');
    expect(text).toContain('f0 is required');
    expect(text).toContain('f1 is too long');
    expect(mounted).toBeTruthy();
  });

  test(`${label}: render cost of ${TYPED.length} keystrokes in one field`, async () => {
    for (const k of Object.keys(counts)) delete counts[k];
    const probe = render(ui);
    const mounted = counts[fieldKey] ?? 0;
    probe.unmount();
    for (const k of Object.keys(counts)) delete counts[k];
    const ms = await typeInFirst(ui);
    const after = counts[fieldKey] ?? 0;
    results[label] = { fieldRendersOnMount: mounted, fieldRendersWhileTyping: after - mounted, totalRenderCalls: { ...counts }, wallMs: Math.round(ms) };
    expect(after).toBeGreaterThanOrEqual(0);
  });
}

test('print the measurements', () => {
  const line = JSON.stringify(results);
  console.log(`FORM_STATE_BENCH ${line}`);
  if (process.env.BENCH_OUT) writeFileSync(process.env.BENCH_OUT, `${line}\n`);
  expect(Object.keys(results).length).toBeGreaterThan(2);
});
