import type { ConfigSchemaResult, EffectiveEntry, WizardStep } from '@moabualruz/rice-ui-core/config';
import type { ConfigFormProps, FederationPanelProps, WizardProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import five from '../../../core/test/fixtures/config/wizard-five-step.json';
import type { FederationPanel } from '../FederationPanel.tsx';
import { ConfigForm } from './ConfigForm.tsx';
import { Wizard } from './Wizard.tsx';

// Compile-time: the native configuration views and the federation panel take exactly their shared contract props
// (docs/STANDARD.md); tsc fails on drift.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [
  Equal<ComponentProps<typeof ConfigForm>, ConfigFormProps>,
  Equal<ComponentProps<typeof Wizard>, WizardProps>,
  Equal<ComponentProps<typeof FederationPanel>, FederationPanelProps>,
] = [true, true, true];

const schema = five.schema as unknown as ConfigSchemaResult;
const effective = five.effective as unknown as EffectiveEntry[];
const steps = five.steps as WizardStep[];

test('the configuration views and the federation panel take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});

test('ConfigForm and Wizard take their name in the web spelling too', async () => {
  const { unmount } = await render(<ConfigForm aria-label="Review configuration" schema={schema} effective={effective} />);
  expect(screen.getByLabelText('Review configuration')).toBeOnTheScreen();
  unmount();
  await render(<Wizard aria-label="Setup" schema={schema} effective={effective} steps={steps} />);
  expect(screen.getByLabelText('Setup')).toBeOnTheScreen();
});
