import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Form as AriaForm, type FormProps as AriaFormProps } from 'react-aria-components';

// Form is the React Aria form: it connects server-side and submit-time validation errors (validationErrors by field
// name) to the fields inside it, focuses the first invalid field on a failed submit, and lays its fields out in a column.
const s = stylex.create({ form: { display: 'grid', gap: t.sp6, minWidth: 0 } });

export type FormProps = Omit<AriaFormProps, 'className' | 'style'>;

export function Form({ validationBehavior = 'aria', ...rest }: FormProps) {
  return <AriaForm {...rest} validationBehavior={validationBehavior} className={stylex.props(s.form).className ?? ''} />;
}
