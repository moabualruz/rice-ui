import { createDraftStore, type DraftStorage, type WizardDraft, type WizardStep } from '@moabualruz/rice-ui-core/config';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Wizard, type WizardProps } from './Wizard';

jest.mock('../theme.tsx', () => ({ useTheme: () => ({}) }));
jest.mock('../Button.tsx', () => {
  const { Pressable, Text } = require('react-native');
  return {
    Button: ({ children, ...props }: { children: React.ReactNode }) => (
      <Pressable role="button" {...props}>
        <Text>{children}</Text>
      </Pressable>
    ),
  };
});
jest.mock('../Dialog.tsx', () => ({ Dialog: () => null }));
jest.mock('../status/Badge.tsx', () => {
  const { Text } = require('react-native');
  return { Badge: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text> };
});
jest.mock('./ChangeList.tsx', () => ({ ChangeList: () => null }));
jest.mock('./ConfigFields.tsx', () => {
  const { TextInput } = require('react-native');
  return {
    ConfigFields: ({ api }: { api: { values: Record<string, unknown>; set(key: string, value: unknown): void } }) => (
      <TextInput accessibilityLabel="Name" value={api.values.name as string} onChangeText={(value: string) => api.set('name', value)} />
    ),
  };
});

const first: WizardStep = { id: 'name', title: 'Name step', keys: ['name'] };
const props: WizardProps = {
  accessibilityLabel: 'Setup',
  schema: { product: 'restore-test', configSchemaVersion: '1', keys: [{ key: 'name', type: 'string', secret: false, default: 'initial' }] },
  effective: [],
  steps: [first],
};

function heldLoad() {
  let resolve!: (value: string | null) => void;
  const promise = new Promise<string | null>((yes) => {
    resolve = yes;
  });
  const data = new Map<string, string>();
  const storage: DraftStorage = {
    getItem: () => promise,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
  return { resolve, store: createDraftStore('restore', storage) };
}

const saved: WizardDraft = { version: 1, index: 0, reached: 0, values: { name: 'restored' } };

const restoreScenarios: [action: 'Finish' | 'Next', steps: WizardStep[]][] = [
  ['Finish', [first]],
  ['Next', [first, { id: 'review', title: 'Review step', keys: [] }]],
];

describe('Wizard initial draft restoration', () => {
  test.each(restoreScenarios)('does not expose editing or %s until the initial load settles', async (action, steps) => {
    const load = heldLoad();
    const finish = jest.fn();
    await render(<Wizard {...props} steps={steps} draft={load.store} onFinish={finish} />);
    const prematureInput = screen.queryByLabelText('Name');
    if (prematureInput) await fireEvent.changeText(prematureInput, 'premature edit');
    const prematureAction = screen.queryByRole('button', { name: action });
    if (prematureAction) await fireEvent.press(prematureAction);
    expect(finish).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Name')).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId('wizard-loading')).toBeTruthy();

    await act(async () => load.resolve(JSON.stringify(saved)));
    expect(screen.getByLabelText('Name').props.value).toBe('restored');
    expect(screen.queryByTestId('wizard-loading')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'edited after restore');
    expect(screen.getByLabelText('Name').props.value).toBe('edited after restore');
    await fireEvent.press(screen.getByRole('button', { name: action }));
    if (action === 'Next') await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(finish).toHaveBeenCalledTimes(1);
    expect(finish.mock.calls[0]?.[0]).toEqual({ name: 'edited after restore' });
    expect(screen.getByTestId('wizard-review')).toBeTruthy();
  });

  test('an empty restored draft releases the editing and finish fence', async () => {
    const load = heldLoad();
    const finish = jest.fn();
    await render(<Wizard {...props} draft={load.store} onFinish={finish} />);
    expect(screen.queryByLabelText('Name')).toBeNull();
    await act(async () => load.resolve(null));
    expect(screen.getByLabelText('Name').props.value).toBe('initial');
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(finish).toHaveBeenCalledTimes(1);
  });

  test('without a draft, the wizard is editable immediately', async () => {
    const finish = jest.fn();
    await render(<Wizard {...props} onFinish={finish} />);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'no draft');
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(finish.mock.calls[0]?.[0]).toEqual({ name: 'no draft' });
  });
});
