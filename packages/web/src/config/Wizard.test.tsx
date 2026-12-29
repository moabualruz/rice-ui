import { ajvValidator } from '@moabualruz/rice-ui-core/ajv';
import { createDraftStore, type DraftStorage } from '@moabualruz/rice-ui-core/config';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { accessibleText } from '../test/text';
import { answers, effective, expected, invalid, schema, steps, values } from './fixtures';
import { Wizard, type WizardProps } from './Wizard';

const validator = ajvValidator(values);
const base: WizardProps = { 'aria-label': 'Setup', schema, valuesSchema: values, effective, steps, validator };
const wizard = (props: Partial<WizardProps> = {}) => render(<Wizard {...base} {...props} />);
const memory = (): DraftStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const stepButton = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}`) });
const next = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));

afterEach(() => vi.restoreAllMocks());

async function fillStep(user: ReturnType<typeof userEvent.setup>, id: string) {
  if (id === 'server') {
    const listen = screen.getByRole('textbox', { name: 'Listen address' });
    await user.clear(listen);
    await user.type(listen, answers['server.listen'] as string);
  } else if (id === 'retention') {
    const days = screen.getByRole('textbox', { name: 'Report retention (days)' });
    await user.clear(days);
    await user.type(days, answers['retention.reportsDays'] as string);
  } else if (id === 'reports') {
    await user.click(screen.getByRole('button', { name: /^(?!Explain).*Report format/ }));
    await user.click(await screen.findByRole('option', { name: /html/ }));
  } else if (id === 'forge') {
    await user.type(screen.getByRole('textbox', { name: /Forge API token reference/ }), answers['forge.apiToken'] as string);
  } else if (id === 'search') {
    const timeout = screen.getByRole('textbox', { name: 'Search timeout' });
    await user.clear(timeout);
    await user.type(timeout, answers['search.timeout'] as string);
  }
}

test('the five step golden fixture: each step is filled, Next advances, the review lists the expected plan and onFinish gets the typed document', async () => {
  const user = userEvent.setup();
  const finish = vi.fn();
  wizard({ onFinish: finish });
  expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  for (const step of steps) {
    expect(screen.getByRole('heading', { name: step.title })).toBeInTheDocument();
    expect(stepButton(step.title)).toHaveAttribute('aria-current', 'step');
    await fillStep(user, step.id);
    await next(user);
  }
  const review = await screen.findByRole('region', { name: 'Review' });
  const list = within(review).getByRole('list', { name: '5 pending changes' });
  expect(within(list).getAllByRole('listitem')).toHaveLength(expected.changes.length);
  expect(accessibleText(list)).toContain('Changed retention.reportsDays 90 120');
  expect(accessibleText(list)).toContain('Added forge.apiToken openbao://kv/example/forge#token (secret reference)');
  await waitFor(() => expect(finish).toHaveBeenCalledTimes(1));
  expect(finish.mock.calls[0]?.[0]).toEqual(expected.typed);
  expect(finish.mock.calls[0]?.[1]).toEqual(expected.changes);
  // Back from the review returns to the last step.
  await user.click(within(review).getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('heading', { name: 'Search' })).toBeInTheDocument();
});

test('the step list names each status in words and marks the current step', async () => {
  const user = userEvent.setup();
  wizard();
  expect(within(stepButton('Server')).getByText('Current')).toBeInTheDocument();
  expect(within(stepButton('Retention')).getByText('Upcoming')).toBeInTheDocument();
  expect(stepButton('Retention')).toBeDisabled();
  await next(user);
  expect(within(stepButton('Server')).getByText('Done')).toBeInTheDocument();
  expect(within(stepButton('Retention')).getByText('Current')).toBeInTheDocument();
  await user.click(stepButton('Server'));
  expect(screen.getByRole('heading', { name: 'Server' })).toBeInTheDocument();
});

test('Next is disabled while the step has an error and the step shows as needing attention after leaving it', async () => {
  const user = userEvent.setup();
  wizard();
  await next(user);
  const days = screen.getByRole('textbox', { name: 'Report retention (days)' });
  await user.clear(days);
  await user.type(days, '0');
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await user.click(stepButton('Server'));
  expect(within(stepButton('Retention')).getByText('Needs attention')).toBeInTheDocument();
  await user.click(stepButton('Retention'));
  await user.clear(screen.getByRole('textbox', { name: 'Report retention (days)' }));
  await user.type(screen.getByRole('textbox', { name: 'Report retention (days)' }), '30');
  expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
});

test('a draft is saved as the person goes and resumes at the step with the values; Start over clears it', async () => {
  const user = userEvent.setup();
  const storage = memory();
  const first = wizard({ draft: createDraftStore('d', storage) });
  await screen.findByRole('button', { name: /^(Next|Finish)$/ });
  await next(user);
  const days = screen.getByRole('textbox', { name: 'Report retention (days)' });
  await user.clear(days);
  await user.type(days, '120');
  await waitFor(() => expect(JSON.parse(storage.data.get('d') ?? '{}')).toMatchObject({ index: 1, values: { 'retention.reportsDays': '120' } }));
  first.unmount();

  wizard({ draft: createDraftStore('d', storage) });
  expect(await screen.findByText('Your draft was restored.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Retention' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Report retention (days)' })).toHaveValue('120');
  await user.click(screen.getByRole('button', { name: 'Start over' }));
  expect(screen.getByRole('heading', { name: 'Server' })).toBeInTheDocument();
});

test('a storage that always fails leaves a working wizard and tells the person drafts are not saved', async () => {
  const user = userEvent.setup();
  const broken: DraftStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('full');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  wizard({ draft: createDraftStore('d', broken) });
  const listen = await screen.findByRole('textbox', { name: 'Listen address' });
  await user.type(listen, '0');
  expect(await screen.findByText('Drafts cannot be saved here; they last until you leave this page.')).toBeInTheDocument();
  await next(user);
  expect(screen.getByRole('heading', { name: 'Retention' })).toBeInTheDocument();
});

test('a raw credential typed into the secret field never reaches the draft', async () => {
  const canary = invalid['forge.apiToken'] as string;
  const user = userEvent.setup();
  const storage = memory();
  wizard({ draft: createDraftStore('d', storage) });
  await screen.findByRole('button', { name: /^(Next|Finish)$/ });
  await user.click(stepButton('Server'));
  for (let i = 0; i < 3; i++) await next(user);
  await user.type(screen.getByRole('textbox', { name: /Forge API token reference/ }), canary);
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await waitFor(() => expect(storage.data.get('d')).toBeDefined());
  expect([...storage.data.values()].join('')).not.toContain(canary);
  expect(document.body.textContent).not.toContain(canary);
});

test('the unsaved-changes guard: beforeunload is registered only while edits are unsaved', async () => {
  const user = userEvent.setup();
  const add = vi.spyOn(window, 'addEventListener');
  const remove = vi.spyOn(window, 'removeEventListener');
  wizard();
  expect(add.mock.calls.filter(([type]) => type === 'beforeunload')).toHaveLength(0);
  const listen = screen.getByRole('textbox', { name: 'Listen address' });
  await user.type(listen, '0');
  const guards = add.mock.calls.filter(([type]) => type === 'beforeunload');
  expect(guards).toHaveLength(1);
  const event = new Event('beforeunload', { cancelable: true });
  const guard = guards[0]?.[1] as EventListener;
  act(() => {
    guard(event);
  });
  expect(event.defaultPrevented).toBe(true);
  await user.clear(listen);
  await user.type(listen, '127.0.0.1:8080');
  await waitFor(() => expect(remove.mock.calls.some(([type]) => type === 'beforeunload')).toBe(true));
});

test('Cancel with unsaved edits asks first: Keep editing stays, Leave calls onCancel; with no edits it leaves at once', async () => {
  const user = userEvent.setup();
  const cancel = vi.fn();
  const { unmount } = wizard({ onCancel: cancel });
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(cancel).toHaveBeenCalledTimes(1);
  unmount();
  cancel.mockClear();
  wizard({ onCancel: cancel });
  await user.type(screen.getByRole('textbox', { name: 'Listen address' }), '0');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  const dialog = await screen.findByRole('alertdialog', { name: 'Leave without finishing?' });
  await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
  expect(cancel).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Leave' }));
  expect(cancel).toHaveBeenCalledTimes(1);
});

test('a single step wizard finishes at once and the review slot is the product content', async () => {
  const user = userEvent.setup();
  wizard({ steps: [{ id: 'all', title: 'Everything', keys: schema.keys.map((k) => k.key) }], renderReview: ({ changes }) => <p>{`apply ${changes.length}`}</p> });
  expect(screen.getByRole('button', { name: 'Finish' })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Finish' }));
  expect(await screen.findByText('apply 0')).toBeInTheDocument();
});

test('axe finds no violations on a step, on the review and with the leave dialog open', async () => {
  const user = userEvent.setup();
  wizard({ onCancel: () => undefined, steps: [{ id: 'all', title: 'Everything', keys: ['retention.reportsDays'] }] });
  expect(await a11yViolations()).toEqual([]);
  await user.type(screen.getByRole('textbox', { name: 'Report retention (days)' }), '1');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await screen.findByRole('alertdialog');
  expect(await a11yViolations()).toEqual([]);
  await user.click(screen.getByRole('button', { name: 'Keep editing' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  await user.click(screen.getByRole('button', { name: 'Finish' }));
  await screen.findByRole('region', { name: 'Review' });
  expect(await a11yViolations()).toEqual([]);
});

test('while the saved draft loads the wizard shows no fields or Next/Finish, so an edit cannot race the restore', async () => {
  let release: (value: string | null) => void = () => {};
  const slow: DraftStorage = {
    getItem: () => new Promise<string | null>((resolve) => (release = resolve)),
    setItem: () => {},
    removeItem: () => {},
  };
  wizard({ draft: createDraftStore('d', slow) });
  expect(screen.getByRole('group', { name: 'Setup' })).toHaveAttribute('aria-busy', 'true');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^(Next|Finish)$/ })).not.toBeInTheDocument();
  await act(async () => release(null));
  expect(await screen.findByRole('textbox', { name: 'Listen address' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^(Next|Finish)$/ })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Setup' })).not.toHaveAttribute('aria-busy');
});

test('step changes focus the heading on Next, review and Back only after navigation', async () => {
  const user = userEvent.setup();
  wizard({ steps: steps.slice(0, 2) });
  expect(screen.getByRole('heading', { name: 'Server' })).not.toHaveFocus();
  screen.getByRole('button', { name: 'Next' }).focus();
  await user.keyboard('{Enter}');
  const heading = screen.getByRole('heading', { name: 'Retention' });
  expect(heading).toHaveFocus();
  expect(heading).toHaveAccessibleDescription('Step 2 of 2');
  await next(user);
  expect(await screen.findByRole('heading', { name: 'Review' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('heading', { name: 'Retention' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('heading', { name: 'Server' })).toHaveFocus();
});
