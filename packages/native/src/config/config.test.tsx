import { ajvValidator } from '@moabualruz/rice-ui-core/ajv';
import { type ConfigSchemaResult, createDraftStore, type DraftStorage, type EffectiveEntry, type JsonSchemaNode, type WizardStep } from '@moabualruz/rice-ui-core/config';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, BackHandler } from 'react-native';
import valuesSchema from '../../../core/test/fixtures/config/values.schema.json';
import five from '../../../core/test/fixtures/config/wizard-five-step.json';
import { ConfigForm, type ConfigFormProps } from './ConfigForm';
import { SecretField } from './SecretField';
import { Wizard, type WizardProps } from './Wizard';

const schema = five.schema as unknown as ConfigSchemaResult;
const effective = five.effective as unknown as EffectiveEntry[];
const steps = five.steps as WizardStep[];
const values = valuesSchema as unknown as JsonSchemaNode;
const answers = five.answers as Record<string, string>;
const canary = five.invalid['forge.apiToken'];
const validator = ajvValidator(values);

const layers = [
  {
    key: 'server.listen',
    precedence: ['built-in-defaults', 'environment'] as never,
    candidates: [
      { layer: 'built-in-defaults' as const, value: '127.0.0.1:7450' },
      { layer: 'environment' as const, value: '127.0.0.1:8080' },
    ],
    winner: { layer: 'environment' as const, value: '127.0.0.1:8080' },
  },
];
const formProps: ConfigFormProps = { accessibilityLabel: 'Review configuration', schema, valuesSchema: values, effective, layers, validator };

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

const field = (key: string) => within(screen.getByTestId(`field-${key}`));

describe('ConfigForm', () => {
  test('every key is a control chosen by its type, named by the values schema title', async () => {
    await render(<ConfigForm {...formProps} />);
    expect(screen.getByLabelText('Listen address')).toHaveDisplayValue('127.0.0.1:8080');
    expect(screen.getByRole('switch', { name: 'Require TLS' })).toBeChecked();
    expect(screen.getByLabelText('Report retention (days)')).toHaveDisplayValue('90');
    expect(screen.getByRole('button', { name: /^(?!Explain).*Report format/ })).toBeOnTheScreen();
    expect(screen.getByLabelText('Forge API token reference')).toBeOnTheScreen();
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(expect.arrayContaining(['server', 'retention', 'report', 'forge', 'search']));
  });

  test('each field shows its layer; a lock is named and disables the control; an overridden edit is flagged', async () => {
    await render(<ConfigForm {...formProps} />);
    expect(field('server.listen').getByText('Source: Environment')).toBeOnTheScreen();
    expect(field('server.listen').getByLabelText(/Overridden by Environment/)).toBeOnTheScreen();
    expect(field('server.tls.required').getByLabelText('Locked by the System or server file')).toBeOnTheScreen();
    expect(field('server.tls.required').getByRole('switch')).toBeDisabled();
    expect(field('retention.reportsDays').queryByLabelText(/Overridden/)).toBeNull();
  });

  test('the schema message is the field error and it clears when fixed; the plan follows', async () => {
    await render(<ConfigForm {...formProps} />);
    const days = screen.getByLabelText('Report retention (days)');
    await fireEvent.changeText(days, '0');
    expect(field('retention.reportsDays').getByText('Must be at least 1.')).toBeOnTheScreen();
    expect(screen.getByText('1 problem to fix')).toBeOnTheScreen();
    await fireEvent.changeText(days, '120');
    expect(field('retention.reportsDays').queryByText('Must be at least 1.')).toBeNull();
    expect(screen.getByLabelText('Changed retention.reportsDays 90 120')).toBeOnTheScreen();
    expect(screen.getByLabelText('1 pending change')).toBeOnTheScreen();
  });

  test('a type problem is reported without echoing the input', async () => {
    await render(<ConfigForm {...formProps} />);
    await fireEvent.changeText(screen.getByLabelText('Report retention (days)'), 'CANARY-not-a-number');
    expect(field('retention.reportsDays').getByText('Enter a number.')).toBeOnTheScreen();
    expect(screen.queryByText(/CANARY/)).toBeNull();
  });

  test('the explain panel is read only and lists the winning layer and every layer that sets the key', async () => {
    await render(<ConfigForm {...formProps} />);
    const toggle = screen.getByTestId('explain-server.listen');
    expect(toggle).toBeCollapsed();
    await fireEvent.press(toggle);
    expect(screen.getByTestId('explain-server.listen')).toBeExpanded();
    const panel = within(screen.getByTestId('explain-panel-server.listen'));
    expect(panel.getByText('The value comes from: Environment')).toBeOnTheScreen();
    expect(panel.getByText('Built-in default: 127.0.0.1:7450')).toBeOnTheScreen();
    expect(panel.getByText('Environment: 127.0.0.1:8080')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('explain-retention.reportsDays'));
    expect(within(screen.getByTestId('explain-panel-retention.reportsDays')).getByText('No layer sets this key; the built-in default applies.')).toBeOnTheScreen();
  });

  test('a raw credential in a secret field is refused: masked, a message, never echoed, in no callback, log or announcement', async () => {
    const changes = jest.fn();
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
    await render(<ConfigForm {...formProps} onChange={changes} />);
    const token = screen.getByLabelText('Forge API token reference');
    await fireEvent.changeText(token, canary);
    expect(screen.getByLabelText('Forge API token reference').props.secureTextEntry).toBe(true);
    expect(field('forge.apiToken').getByText(/never the secret itself\./)).toBeOnTheScreen();
    const rendered = JSON.stringify(screen.toJSON(), (key, v) => (key === 'value' || key === 'defaultValue' ? undefined : v));
    expect(rendered).not.toContain(canary);
    expect(JSON.stringify(changes.mock.calls)).not.toContain(canary);
    for (const spy of logs) expect(JSON.stringify(spy.mock.calls)).not.toContain(canary);
    expect(JSON.stringify((AccessibilityInfo.announceForAccessibility as jest.Mock).mock.calls)).not.toContain(canary);
  });

  test('a valid reference is shown, normalized in the plan and redacted', async () => {
    const changes = jest.fn();
    await render(<ConfigForm {...formProps} onChange={changes} />);
    await fireEvent.changeText(screen.getByLabelText('Forge API token reference'), 'bao://kv/example/forge#token');
    expect(screen.getByLabelText('Forge API token reference').props.secureTextEntry).toBe(false);
    expect(screen.getByLabelText('Added forge.apiToken openbao://kv/example/forge#token (secret reference)')).toBeOnTheScreen();
    await waitFor(() =>
      expect(changes).toHaveBeenLastCalledWith(
        expect.objectContaining({ dirty: true, hasErrors: false, typed: expect.objectContaining({ 'forge.apiToken': 'openbao://kv/example/forge#token' }) }),
      ),
    );
  });

  test('the dry-run and apply-plan slots are product render props: absent without them, disabled with errors, shown on request', async () => {
    const { unmount } = await render(<ConfigForm {...formProps} />);
    expect(screen.queryByRole('button', { name: 'Preview changes' })).toBeNull();
    await unmount();
    await render(<ConfigForm {...formProps} renderDryRun={() => <></>} renderApplyPlan={() => <></>} />);
    expect(screen.getByRole('button', { name: 'Review the apply plan' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Report retention (days)'), '120');
    await fireEvent.press(screen.getByRole('button', { name: 'Preview changes' }));
    expect(screen.getByTestId('dry-run-panel')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Review the apply plan' }));
    expect(screen.getByTestId('apply-plan-panel')).toBeOnTheScreen();
    expect(screen.queryByTestId('dry-run-panel')).toBeNull();
  });

  test('a product replaces the words; server problems show on their field', async () => {
    await render(
      <ConfigForm
        {...formProps}
        labels={{ source: (l) => `Origine : ${l}`, layers: { environment: 'Variable' } as never }}
        serverProblems={[{ code: 'bad', key: 'server.listen', message: 'Bad address.', severity: 'error' }]}
      />,
    );
    expect(field('server.listen').getByText('Origine : Variable')).toBeOnTheScreen();
    expect(field('server.listen').getByText('Bad address.')).toBeOnTheScreen();
  });

  test('an enum key is a select sheet and an array key is a multi-line field', async () => {
    await render(
      <ConfigForm
        accessibilityLabel="x"
        schema={{
          ...schema,
          keys: [
            { key: 'report.format', type: 'string', secret: false },
            { key: 'x.list', type: 'array', secret: false },
          ],
        }}
        valuesSchema={values}
        effective={[]}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: /^(?!Explain).*Report format/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'html' }));
    expect(screen.getByRole('button', { name: /Report format, html/ })).toBeOnTheScreen();
    expect(screen.getByLabelText('x.list').props.multiline).toBe(true);
  });
});

describe('SecretField', () => {
  test('empty and a valid reference are shown, anything else is masked', async () => {
    const { rerender } = await render(<SecretField label="Token" value="" onChangeText={() => undefined} />);
    expect(screen.getByLabelText('Token').props.secureTextEntry).toBe(false);
    await rerender(<SecretField label="Token" value="hunter2" onChangeText={() => undefined} />);
    expect(screen.getByLabelText('Token').props.secureTextEntry).toBe(true);
    expect(screen.getByLabelText('Token').props.autoCorrect).toBe(false);
    await rerender(<SecretField label="Token" value="env:RICE_TOKEN" onChangeText={() => undefined} />);
    expect(screen.getByLabelText('Token').props.secureTextEntry).toBe(false);
  });
});

const memory = (): DraftStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const wizardProps: WizardProps = { accessibilityLabel: 'Setup', schema, valuesSchema: values, effective, steps, validator };
const stepButton = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title},`) });
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

async function fillStep(id: string) {
  if (id === 'server') await fireEvent.changeText(screen.getByLabelText('Listen address'), answers['server.listen'] as string);
  if (id === 'retention') await fireEvent.changeText(screen.getByLabelText('Report retention (days)'), answers['retention.reportsDays'] as string);
  if (id === 'reports') {
    await fireEvent.press(screen.getByRole('button', { name: /^(?!Explain).*Report format/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'html' }));
  }
  if (id === 'forge') await fireEvent.changeText(screen.getByLabelText('Forge API token reference'), answers['forge.apiToken'] as string);
  if (id === 'search') await fireEvent.changeText(screen.getByLabelText('Search timeout'), answers['search.timeout'] as string);
}

describe('Wizard', () => {
  test('the five step golden fixture: filled steps advance, the review lists the expected plan and onFinish gets the typed document', async () => {
    jest.useFakeTimers();
    const finish = jest.fn();
    await render(<Wizard {...wizardProps} onFinish={finish} />);
    expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    for (const step of steps) {
      expect(screen.getByRole('header', { name: step.title })).toBeOnTheScreen();
      expect(stepButton(step.title)).toBeSelected();
      await fillStep(step.id);
      await press(/^(Next|Finish)$/);
    }
    const review = within(screen.getByTestId('wizard-review'));
    expect(review.getByLabelText('5 pending changes')).toBeOnTheScreen();
    expect(review.getByLabelText('Changed retention.reportsDays 90 120')).toBeOnTheScreen();
    expect(review.getByLabelText('Added forge.apiToken openbao://kv/example/forge#token (secret reference)')).toBeOnTheScreen();
    await waitFor(() => expect(finish).toHaveBeenCalledTimes(1));
    expect(finish.mock.calls[0]?.[0]).toEqual(five.expected.typed);
    expect(finish.mock.calls[0]?.[1]).toEqual(five.expected.changes);
    await fireEvent.press(within(screen.getByTestId('wizard-review')).getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('header', { name: 'Search' })).toBeOnTheScreen();
    jest.useRealTimers();
  });

  test('the step list names each status in words; Next is disabled while the step has an error', async () => {
    await render(<Wizard {...wizardProps} />);
    expect(stepButton('Server')).toBeOnTheScreen();
    expect(screen.getByLabelText('Server, Current')).toBeOnTheScreen();
    expect(screen.getByLabelText('Retention, Upcoming')).toBeDisabled();
    await press('Next');
    expect(screen.getByLabelText('Server, Done')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Report retention (days)'), '0');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('Server, Done'));
    expect(screen.getByLabelText('Retention, Needs attention')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Retention, Needs attention'));
    await fireEvent.changeText(screen.getByLabelText('Report retention (days)'), '30');
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  test('a draft is saved as the person goes and resumes at the step with the values; Start over clears it', async () => {
    const storage = memory();
    const first = await render(<Wizard {...wizardProps} draft={createDraftStore('d', storage)} />);
    await press('Next');
    await fireEvent.changeText(screen.getByLabelText('Report retention (days)'), '120');
    await waitFor(() => expect(JSON.parse(storage.data.get('d') ?? '{}')).toMatchObject({ index: 1, values: { 'retention.reportsDays': '120' } }));
    await first.unmount();
    await render(<Wizard {...wizardProps} draft={createDraftStore('d', storage)} />);
    expect(await screen.findByText('Your draft was restored.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Report retention (days)')).toHaveDisplayValue('120');
    await press('Start over');
    expect(screen.getByRole('header', { name: 'Server' })).toBeOnTheScreen();
  });

  test('a storage that always fails leaves a working wizard and says drafts are not saved', async () => {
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
    await render(<Wizard {...wizardProps} draft={createDraftStore('d', broken)} />);
    await waitFor(() => expect(screen.getByLabelText('Listen address')).toBeOnTheScreen());
    await fireEvent.changeText(screen.getByLabelText('Listen address'), '0.0.0.0:1');
    expect(await screen.findByTestId('draft-degraded')).toBeOnTheScreen();
    await press('Next');
    expect(screen.getByRole('header', { name: 'Retention' })).toBeOnTheScreen();
  });

  test('a raw credential in the secret field never reaches the draft', async () => {
    const storage = memory();
    await render(<Wizard {...wizardProps} draft={createDraftStore('d', storage)} />);
    await fireEvent.press(stepButton('Server'));
    for (let i = 0; i < 3; i++) await press('Next');
    await fireEvent.changeText(screen.getByLabelText('Forge API token reference'), canary);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await waitFor(() => expect(storage.data.get('d')).toBeDefined());
    expect([...storage.data.values()].join('')).not.toContain(canary);
  });

  test('the unsaved-changes guard: Android Back asks while edits are unsaved, Keep editing stays and Leave calls onCancel', async () => {
    let hardwareBack: (() => boolean | null | undefined) | undefined;
    const add = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      hardwareBack = handler as () => boolean | null | undefined;
      return { remove: jest.fn() };
    });
    const cancel = jest.fn();
    const dirty = jest.fn();
    await render(<Wizard {...wizardProps} onCancel={cancel} onDirtyChange={dirty} />);
    expect(add).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Listen address'), '0.0.0.0:1');
    expect(add).toHaveBeenCalled();
    expect(dirty).toHaveBeenLastCalledWith(true);
    await act(async () => {
      expect(hardwareBack?.()).toBe(true);
    });
    expect(screen.getByText('Leave without finishing?')).toBeOnTheScreen();
    await press('Keep editing');
    expect(cancel).not.toHaveBeenCalled();
    await press('Cancel');
    await press('Leave');
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test('Cancel with no edits leaves at once; a single step wizard finishes and shows the product review slot', async () => {
    const cancel = jest.fn();
    const { unmount } = await render(<Wizard {...wizardProps} onCancel={cancel} />);
    await press('Cancel');
    expect(cancel).toHaveBeenCalledTimes(1);
    await unmount();
    await render(<Wizard {...wizardProps} steps={[{ id: 'all', title: 'Everything', keys: schema.keys.map((k) => k.key) }]} renderReview={() => <></>} />);
    await press('Finish');
    expect(screen.getByTestId('wizard-review')).toBeOnTheScreen();
  });
});
