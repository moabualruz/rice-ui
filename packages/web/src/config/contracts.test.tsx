import type { ConfigFormProps, FederationPanelProps, WizardProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test } from 'vitest';

import type { FederationPanel } from '../FederationPanel';
import { ConfigForm } from './ConfigForm';
import { effective, schema } from './fixtures';
import type { Wizard } from './Wizard';

// The web configuration views and the federation panel take exactly their shared contract props (docs/STANDARD.md).
test('the configuration views and the federation panel take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof ConfigForm>>().toEqualTypeOf<ConfigFormProps>();
  expectTypeOf<ComponentProps<typeof Wizard>>().toEqualTypeOf<WizardProps>();
  expectTypeOf<ComponentProps<typeof FederationPanel>>().toEqualTypeOf<FederationPanelProps>();
});

test('ConfigForm takes its name in the native spelling too', () => {
  render(<ConfigForm accessibilityLabel="Review configuration" schema={schema} effective={effective} />);
  expect(screen.getByRole('form', { name: 'Review configuration' })).toBeInTheDocument();
});
