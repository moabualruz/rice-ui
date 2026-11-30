import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { FieldError as AriaFieldError, Label as AriaLabel, Text, type ValidationResult } from 'react-aria-components';

import { f } from './styles';

// The shared parts of a field: the label (with the required marker), the description and the error. They sit inside
// a React Aria field, which supplies the ids that tie the description and the error to the control through
// aria-describedby and aria-errormessage, so a screen reader reads them when the control takes focus.

export type ErrorMessage = string | ((validation: ValidationResult) => string | string[] | null | undefined);

export function Label({ children, required, requiredLabel }: { children: ReactNode; required?: boolean; requiredLabel: string }) {
  return (
    <AriaLabel {...stylex.props(f.label)}>
      {children}
      {required && <span {...stylex.props(f.required)}> ({requiredLabel})</span>}
    </AriaLabel>
  );
}

export function Description({ children }: { children?: ReactNode }) {
  return children ? (
    <Text slot="description" {...stylex.props(f.description)}>
      {children}
    </Text>
  ) : null;
}

/** FieldError renders the message of an invalid field with a glyph, so the error is not a color alone. It is empty while the field is valid. */
export function FieldError({ children }: { children?: ErrorMessage }) {
  return (
    <AriaFieldError className={stylex.props(f.error).className ?? ''}>
      {(validation) => {
        const message = typeof children === 'function' ? children(validation) : (children ?? validation.validationErrors);
        return (
          <>
            <span aria-hidden="true" {...stylex.props(f.errorGlyph)}>
              !
            </span>
            <span>{Array.isArray(message) ? message.join(' ') : message}</span>
          </>
        );
      }}
    </AriaFieldError>
  );
}

/**
 * Words is the description of a field with the reason a read-only field cannot change, as one description. With an `id`
 * it is a plain element the field names in its own aria-describedby: React Aria's TextField ties a description slot to the
 * input only when the slot is there at mount, so words that appear later (a read-only reason, a preview) would be silent.
 */
export function Words({ id, description, reason }: { id?: string; description?: ReactNode; reason?: string }) {
  if (!description && !reason) return null;
  const words = (
    <>
      {description}
      {reason ? <span {...stylex.props(f.reason)}>{reason}</span> : null}
    </>
  );
  if (id)
    return (
      <div id={id} {...stylex.props(f.description)}>
        {words}
      </div>
    );
  return <Description>{words}</Description>;
}
