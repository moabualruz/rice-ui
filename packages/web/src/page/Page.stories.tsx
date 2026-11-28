import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { PageHeading, PageSection, PageStatus, PageText } from './Page';

// The page layout roles together: they are composed, so one set of stories covers the four components.
const meta = { title: 'Page/PageSection', component: PageSection, args: { label: 'Recent runs', children: null } } satisfies Meta<typeof PageSection>;
export default meta;
type Story = StoryObj<typeof meta>;

const body = (
  <>
    <PageHeading level={2}>Recent runs</PageHeading>
    <PageText>Forty runs finished in the last hour; three failed and are waiting for a retry.</PageText>
    <PageText variant="support">Updated every minute.</PageText>
    <PageStatus>Last refreshed 12:04</PageStatus>
  </>
);

export const Default: Story = { args: { children: body } };
export const Readable: Story = { args: { readable: true, children: body } };
export const Headings: Story = {
  args: {
    children: (
      <>
        <PageHeading>Runs</PageHeading>
        <PageHeading level={2}>Failing</PageHeading>
        <PageHeading level={3}>Today</PageHeading>
      </>
    ),
  },
};
export const LongText: Story = {
  args: {
    children: (
      <>
        <PageHeading level={2}>A section heading long enough to wrap onto a second line at the narrowest supported width</PageHeading>
        <PageText>Supercalifragilisticexpialidocious-identifiers-without-spaces-wrap-anywhere-instead-of-scrolling-sideways-at-three-hundred-twenty-pixels.</PageText>
      </>
    ),
  },
};
export const ArabicRtl: Story = {
  args: {
    label: 'التشغيلات الأخيرة',
    children: (
      <>
        <PageHeading level={2}>التشغيلات الأخيرة</PageHeading>
        <PageText>انتهى أربعون تشغيلا في الساعة الأخيرة.</PageText>
        <PageStatus>آخر تحديث ١٢:٠٤</PageStatus>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'pageStatus.name': 'الحالة' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
