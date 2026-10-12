import { ajvValidator } from '@moabualruz/rice-ui-core/ajv';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { accessibleText } from '../test/text';
import { ConfigForm, type ConfigFormProps } from './ConfigForm';
import { effective, invalid, layers, schema, values } from './fixtures';

const validator = ajvValidator(values);
const base: ConfigFormProps = { 'aria-label': 'Review configuration', schema, valuesSchema: values, effective, layers, validator };
const form = (props: Partial<ConfigFormProps> = {}) => render(<ConfigForm {...base} {...props} />);
const field = (key: string) => document.querySelector<HTMLElement>(`[data-field="${key}"]`) as HTMLElement;

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

test('every key is a control chosen by its type, named by the values schema title and grouped by its first segment', () => {
  form();
  expect(screen.getByRole('form', { name: 'Review configuration' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Listen address' })).toHaveValue('127.0.0.1:8080');
  expect(screen.getByRole('switch', { name: 'Require TLS' })).toBeChecked();
  expect(screen.getByRole('textbox', { name: 'Report retention (days)' })).toHaveValue('90');
  expect(screen.getByRole('button', { name: /^(?!Explain).*Report format/ })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /Forge API token reference/ })).toHaveValue('');
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(expect.arrayContaining(['server', 'retention', 'report', 'forge', 'search']));
});

test('each field shows the layer its value comes from; a locked key is read only with the lock named; an overridden edit is flagged', () => {
  form();
  expect(within(field('server.listen')).getByText('Source: Environment')).toBeInTheDocument();
  expect(within(field('server.listen')).getByText(/Overridden by Environment/)).toBeInTheDocument();
  expect(within(field('server.tls.required')).getByText('Locked by the System or server file')).toBeInTheDocument();
  expect(within(field('server.tls.required')).getByRole('switch')).toBeDisabled();
  expect(within(field('retention.reportsDays')).getByText('Source: Built-in default')).toBeInTheDocument();
  expect(within(field('retention.reportsDays')).queryByText(/Overridden/)).toBeNull();
});

test('validation: the schema message is the field error, aria-invalid is set and it clears when the value is fixed; the plan follows', async () => {
  const user = userEvent.setup();
  form();
  const days = screen.getByRole('textbox', { name: 'Report retention (days)' });
  await user.clear(days);
  await user.type(days, '0');
  expect(days).toHaveAttribute('aria-invalid', 'true');
  expect(days).toHaveAccessibleDescription(/Must be at least 1\./);
  expect(screen.getByText('1 problem to fix')).toBeInTheDocument();
  await user.clear(days);
  await user.type(days, '120');
  expect(days).not.toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('1 pending change')).toBeInTheDocument();
  const change = screen.getByRole('list', { name: '1 pending change' });
  expect(accessibleText(change)).toMatch(/Changed retention\.reportsDays 90 120/);
});

test('a type problem is reported without the input being echoed', async () => {
  const user = userEvent.setup();
  form();
  const days = screen.getByRole('textbox', { name: 'Report retention (days)' });
  await user.clear(days);
  await user.type(days, 'CANARY-not-a-number');
  expect(days).toHaveAccessibleDescription('Enter a number.');
  expect(document.body.textContent).not.toContain('CANARY');
});

test('the explain panel is read only and lists the winning layer, the default and every layer that sets the key', async () => {
  const user = userEvent.setup();
  form();
  const explain = within(field('server.listen')).getByRole('button', { name: /Explain/ });
  expect(explain).toHaveAttribute('aria-expanded', 'false');
  await user.click(explain);
  expect(explain).toHaveAttribute('aria-expanded', 'true');
  const panel = field('server.listen');
  expect(within(panel).getByText('The value comes from: Environment')).toBeInTheDocument();
  const items = within(within(panel).getByRole('list')).getAllByRole('listitem');
  expect(items.map((i) => i.textContent)).toEqual(['Built-in default: 127.0.0.1:7450', 'Environment: 127.0.0.1:8080']);
  expect(within(panel).getAllByRole('textbox')).toHaveLength(1);
});

test('a key without an effective entry or a layer resolution has no explain panel; one without a resolution says no layer sets it', async () => {
  const user = userEvent.setup();
  form({ effective: effective.filter((e) => e.key !== 'search.timeout'), layers: [] });
  expect(within(field('search.timeout')).queryByRole('button', { name: /Explain/ })).toBeNull();
  const explain = within(field('retention.reportsDays')).getByRole('button', { name: /Explain/ });
  await user.click(explain);
  expect(within(field('retention.reportsDays')).getByText('No layer sets this key; the built-in default applies.')).toBeInTheDocument();
});

test('a secret field refuses a raw credential: masked, a message, never echoed, never in the callback, a log or a store', async () => {
  const canary = invalid['forge.apiToken'];
  const user = userEvent.setup();
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
  const changes = vi.fn();
  form({ onChange: changes });
  const token = screen.getByRole('textbox', { name: /Forge API token reference/ });
  expect(token).toHaveAttribute('autocomplete', 'off');
  await user.type(token, canary);
  expect(token).toHaveAttribute('type', 'password');
  expect(token).toHaveAttribute('aria-invalid', 'true');
  expect(token).toHaveAccessibleDescription(/never the secret itself\./);
  // Nothing outside the masked input itself carries the value.
  expect(document.body.textContent).not.toContain(canary);
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (el === token) continue;
    for (const attr of Array.from(el.attributes)) expect(attr.value, `${el.tagName} ${attr.name}`).not.toContain(canary);
  }
  expect(JSON.stringify(changes.mock.calls)).not.toContain(canary);
  for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(canary);
  expect(JSON.stringify({ ...localStorage })).not.toContain(canary);
  expect(JSON.stringify({ ...sessionStorage })).not.toContain(canary);
  await waitFor(() => expect(changes).toHaveBeenCalled());
});

test('a valid reference is shown, normalized in the plan and redacted', async () => {
  const user = userEvent.setup();
  const changes = vi.fn();
  form({ onChange: changes });
  const token = screen.getByRole('textbox', { name: /Forge API token reference/ });
  await user.type(token, 'bao://kv/example/forge#token');
  expect(token).toHaveAttribute('type', 'text');
  expect(token).not.toHaveAttribute('aria-invalid', 'true');
  const list = screen.getByRole('list', { name: '1 pending change' });
  expect(accessibleText(list)).toMatch(/Added forge\.apiToken openbao:\/\/kv\/example\/forge#token \(secret reference\)/);
  await waitFor(() =>
    expect(changes).toHaveBeenLastCalledWith(
      expect.objectContaining({ dirty: true, hasErrors: false, typed: expect.objectContaining({ 'forge.apiToken': 'openbao://kv/example/forge#token' }) }),
    ),
  );
});

test('server problems show on their field and clear when it commits', async () => {
  const user = userEvent.setup();
  form({ serverProblems: [{ code: 'bad-address', key: 'server.listen', message: 'The listen address is not host:port.', severity: 'error' }] });
  const listen = screen.getByRole('textbox', { name: 'Listen address' });
  expect(listen).toHaveAccessibleDescription(/The listen address is not host:port\./);
  await user.type(listen, '9');
  await user.tab();
  expect(listen).not.toHaveAccessibleDescription(/not host:port/);
});

test('the dry-run and apply-plan slots are product render props: absent without them, disabled while there are errors, shown on request', async () => {
  const user = userEvent.setup();
  const { unmount } = form();
  expect(screen.queryByRole('button', { name: 'Preview changes' })).toBeNull();
  unmount();
  form({
    renderDryRun: ({ changes }) => <p>{`dry ${changes.length}`}</p>,
    renderApplyPlan: ({ changes, typed }) => <p>{`plan ${changes.length} ${String(typed['retention.reportsDays'])}`}</p>,
  });
  const preview = screen.getByRole('button', { name: 'Preview changes' });
  const apply = screen.getByRole('button', { name: 'Review the apply plan' });
  expect(preview).toBeEnabled();
  expect(apply).toBeDisabled();
  const days = screen.getByRole('textbox', { name: 'Report retention (days)' });
  await user.clear(days);
  await user.type(days, '0');
  expect(preview).toBeDisabled();
  await user.clear(days);
  await user.type(days, '120');
  await user.click(preview);
  expect(screen.getByText('dry 1')).toBeInTheDocument();
  await user.click(apply);
  expect(screen.getByText('plan 1 120')).toBeInTheDocument();
  expect(screen.queryByText('dry 1')).toBeNull();
  await user.click(apply);
  expect(screen.queryByText('plan 1 120')).toBeNull();
});

test('a product replaces the words', () => {
  form({ labels: { layers: { environment: 'Variable' } as never, source: (l) => `Origine : ${l}`, noChanges: 'Aucun changement' } });
  expect(within(field('server.listen')).getByText('Origine : Variable')).toBeInTheDocument();
  expect(screen.getByText('Aucun changement')).toBeInTheDocument();
});

test('a schema with no keys renders an empty form with no changes', () => {
  form({ schema: { ...schema, keys: [] }, effective: [] });
  expect(screen.getByText('No changes')).toBeInTheDocument();
});

test('axe finds no violations, collapsed and with the explain panel open', async () => {
  const user = userEvent.setup();
  form({ renderDryRun: () => <p>x</p> });
  expect(await a11yViolations()).toEqual([]);
  await user.click(within(field('server.listen')).getByRole('button', { name: /Explain/ }));
  expect(await a11yViolations()).toEqual([]);
});
