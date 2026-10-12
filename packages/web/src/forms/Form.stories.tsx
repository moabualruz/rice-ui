import type { Meta, StoryObj } from '@storybook/react-vite';

import { Checkbox } from './Checkbox';
import { Form } from './Form';
import { Select } from './Select';
import { Switch } from './Switch';
import { TextField } from './TextField';

const meta = { title: 'Forms/Form', component: Form, parameters: { layout: 'padded' } } satisfies Meta<typeof Form>;
export default meta;
type Story = StoryObj<typeof meta>;

const fields = (
  <>
    <TextField name="listen" label="Listen address" defaultValue="127.0.0.1:7450" isRequired />
    <Select
      name="format"
      label="Report format"
      defaultSelectedKey="json"
      items={[
        { id: 'json', label: 'JSON' },
        { id: 'html', label: 'HTML' },
      ]}
    />
    <Switch name="tls">Require TLS</Switch>
    <Checkbox name="summary">Send me a summary</Checkbox>
  </>
);

export const Default: Story = { render: () => <Form>{fields}</Form> };
export const Disabled: Story = {
  render: () => (
    <Form>
      <TextField name="listen" label="Listen address" defaultValue="127.0.0.1:7450" isDisabled />
      <Switch name="tls" isDisabled>
        Require TLS
      </Switch>
    </Form>
  ),
};
export const ServerErrors: Story = {
  render: () => (
    <Form validationErrors={{ listen: 'The address is already in use by another process.' }}>
      <TextField name="listen" label="Listen address" defaultValue="127.0.0.1:7450" />
    </Form>
  ),
};
export const LongText: Story = {
  render: () => (
    <Form validationErrors={{ listen: 'The address is already in use by another process on this machine, and the process that holds it belongs to a different user. '.repeat(2) }}>
      <TextField name="listen" label="The address and port on which the server accepts connections from every client of the workspace" defaultValue="127.0.0.1:7450" />
    </Form>
  ),
};
export const Dense: Story = {
  render: () => (
    <Form>
      {Array.from({ length: 14 }, (_, i) => `f${i}`).map((id, i) => (
        <TextField key={id} name={id} label={`Setting ${i + 1}`} />
      ))}
    </Form>
  ),
};
