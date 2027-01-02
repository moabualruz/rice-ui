import { type KeyboardHintProps, keyboardHintView } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { Kbd, x } from './kit';

// KeyboardHint takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { KeyboardEvidence, KeyboardHintProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  root: { position: 'relative', display: 'inline-flex', maxWidth: '100%' },
  caps: { display: 'inline-flex', flexWrap: 'wrap', gap: t.sp1 },
});

// KeyboardHint shows the keys of an action beside it. The caps are drawn for the eye only and the spoken text is the one
// thing assistive technology reads. A key combination keeps its left to right order in a right to left page.
export function KeyboardHint(props: KeyboardHintProps) {
  const hint = keyboardHintView(props);
  if (!hint) return null;
  const { testID = 'keyboard-hint' } = props;
  const [first, second] = hint.caps;
  return (
    <span data-testid={testID} {...stylex.props(s.root)}>
      <span aria-hidden="true" dir="ltr" data-testid={`${testID}-caps`} {...stylex.props(s.caps)}>
        <Kbd>{first}</Kbd>
        {second && <Kbd>{second}</Kbd>}
      </span>
      <span {...stylex.props(x.sr)}>{hint.spoken}</span>
    </span>
  );
}
