import type { PageDiagnosticsProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { PageText } from './Page';

// PageDiagnostics is a named section for fixture or debug controls under a page: a top rule, its label as support text,
// and the compact density for everything inside it (data-density re-scopes the control size tokens), whatever the page
// density is. The native renderer (packages/native/src/page/PageDiagnostics.tsx) takes the same props.

// PageDiagnostics takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { PageDiagnosticsProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: t.sp3,
    minWidth: 0,
    paddingBlock: t.sp5,
    borderBlockStartWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockStartColor: t.border,
  },
});

export function PageDiagnostics({ label, children, testID }: PageDiagnosticsProps) {
  return (
    <section aria-label={label} data-density="compact" data-testid={testID} {...stylex.props(s.section)}>
      <PageText variant="support">{label}</PageText>
      {children}
    </section>
  );
}
