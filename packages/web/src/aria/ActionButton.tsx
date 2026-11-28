import type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';

import { Button } from '../ui/Button';

// ActionButton was the React Aria button; it folded into the one Button (docs/STANDARD.md). The alias stays for the
// products that import it and goes in the next major version. Props are the shared ButtonProps (onPress, isDisabled,
// isPending, small, variant), which ActionButton callers already used.

/** @deprecated Use Button: ActionButton is the same component. */
export const ActionButton = Button;
/** @deprecated Use ButtonProps. */
export type ActionButtonProps = ButtonProps<HTMLButtonElement>;
