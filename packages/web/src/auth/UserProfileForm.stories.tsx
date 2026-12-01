import { type KeycloakProfileAttribute, normalizeUserProfile } from '@moabualruz/rice-ui-core/auth';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { UserProfileForm } from './UserProfileForm';

const basic: KeycloakProfileAttribute[] = [
  { name: 'username', displayName: 'Username', required: true, validators: { length: { min: 3, max: 255 } }, autocomplete: 'username' },
  { name: 'email', displayName: 'Email', required: true, validators: { email: {} }, autocomplete: 'email' },
  { name: 'firstName', displayName: 'First name', required: true, autocomplete: 'given-name' },
  { name: 'lastName', displayName: 'Last name', required: true, autocomplete: 'family-name' },
];

const grouped: KeycloakProfileAttribute[] = [
  ...basic,
  {
    name: 'phone',
    displayName: 'Phone',
    annotations: { inputType: 'html5-tel' },
    group: { name: 'contact', displayHeader: 'Contact details', displayDescription: 'How we can reach you.' },
  },
  { name: 'website', displayName: 'Website', annotations: { inputType: 'html5-url' }, validators: { uri: {} }, group: 'contact' },
];

const every: KeycloakProfileAttribute[] = [
  { name: 'tenant', value: 't1', annotations: { inputType: 'hidden' } },
  { name: 'bio', displayName: 'About you', annotations: { inputType: 'textarea', inputHelperTextAfter: 'Shown on your public profile.' } },
  { name: 'email', displayName: 'Email', validators: { email: {} } },
  { name: 'phone', displayName: 'Phone', annotations: { inputType: 'html5-tel' } },
  { name: 'website', displayName: 'Website', annotations: { inputType: 'html5-url' } },
  { name: 'age', displayName: 'Age', annotations: { inputType: 'html5-number' }, validators: { integer: { min: 18 } } },
  { name: 'birthday', displayName: 'Birthday', annotations: { inputType: 'html5-date' } },
  { name: 'meeting', displayName: 'Preferred meeting time', annotations: { inputType: 'html5-datetime-local' } },
  {
    name: 'country',
    displayName: 'Country',
    validators: { options: { options: ['de', 'fr', 'jo'] } },
    annotations: { inputOptionLabels: { de: 'Germany', fr: 'France', jo: 'Jordan' } },
  },
  { name: 'languages', displayName: 'Languages', multivalued: true, validators: { options: { options: ['en', 'de', 'ar'] } } },
  { name: 'plan', displayName: 'Plan', validators: { options: { options: ['free', 'team'] } }, annotations: { inputType: 'select-radiobuttons' } },
  { name: 'topics', displayName: 'Newsletter topics', validators: { options: { options: ['news', 'releases'] } }, annotations: { inputType: 'multiselect-checkboxes' } },
  { name: 'aliases', displayName: 'Aliases', multivalued: true, values: ['ada', 'countess'] },
];

const meta = {
  title: 'Auth/UserProfileForm',
  component: UserProfileForm,
  args: { fields: normalizeUserProfile(basic), onSubmit: () => {} },
} satisfies Meta<typeof UserProfileForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Registration: Story = {
  args: {
    fields: normalizeUserProfile(basic),
    password: { confirm: true, policy: { length: 12, digits: 1, notUsername: true } },
    formAction: '#login-actions/registration',
    actions: [{ label: 'Back to sign in', href: '#login' }],
    onSubmit: undefined,
  },
};
export const Groups: Story = { args: { fields: normalizeUserProfile(grouped) } };
export const ReadOnly: Story = {
  args: {
    fields: normalizeUserProfile(basic.map((attribute) => ({ ...attribute, readOnly: attribute.name === 'username' || attribute.name === 'email', value: attribute.name }))),
  },
};
export const Pending: Story = { args: { isPending: true } };
export const Empty: Story = { args: { fields: [] } };
export const ServerErrors: Story = { args: { errors: { username: 'Username already exists.', email: 'Email already exists.' } } };
export const LongText: Story = {
  args: {
    fields: normalizeUserProfile([
      {
        name: 'organization',
        displayName: 'The full legal name of the organization you work for, as registered with the authorities',
        required: true,
        annotations: { inputHelperTextBefore: 'Use the name printed on your contract; abbreviations are not accepted by the registration office.' },
      },
    ]),
    errors: { organization: 'The organization name could not be verified against the registry; check the spelling and try again later.' },
  },
};
export const AllInputs: Story = { args: { fields: normalizeUserProfile(every) } };
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: {
    fields: normalizeUserProfile([
      { name: 'firstName', displayName: 'الاسم الأول', required: true },
      { name: 'lastName', displayName: 'اسم العائلة', required: true },
    ]),
  },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'userProfileForm.submit': 'حفظ', 'userProfileForm.required': '{label} مطلوب.', 'field.required': 'مطلوب' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
