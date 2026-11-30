import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { Dialog } from '../aria/Dialog';
import { TextField } from '../forms/TextField';
import { useScrollFocus } from './useScrollFocus';

// ConfirmDialog is the confirmation of an action that changes or removes something: an alertdialog (so it is not
// dismissed by an outside press) with the question, a preview slot for the impact, and two actions. Cancel takes the
// initial focus, so Enter never confirms by accident. A destructive confirm is drawn in the danger color and, with
// confirmText, stays disabled until the person types that exact text. The wording is the product's; the labels
// default to English.

export type ConfirmLabels = {
  confirm: string;
  cancel: string;
  /** The label of the field that asks for the confirm text. */
  typeToConfirm: (text: string) => string;
  /** The name of the impact preview region. */
  impact: string;
};

export const defaultConfirmLabels: ConfirmLabels = {
  confirm: 'Confirm',
  cancel: 'Cancel',
  typeToConfirm: (text) => `Type ${text} to confirm`,
  impact: 'Impact',
};

const s = stylex.create({
  preview: {
    padding: t.sp4,
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    maxHeight: '14rem',
    overflow: 'auto',
    color: t.fg,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '-2px',
    outlineColor: t.focus,
  },
  stack: { display: 'grid', gap: t.sp5 },
});

export type ConfirmDialogProps = {
  /** The element that opens the dialog; a kit Button (rendered as a React Aria trigger), a host element or a React Aria pressable. Omit it for a dialog opened only through isOpen. */
  trigger?: ReactNode;
  title: string;
  /** The question and the consequence, in the product's words. */
  children: ReactNode;
  /** The impact of the action (what is removed, how many items); a region of its own, scrolled when long. */
  preview?: ReactNode;
  destructive?: boolean;
  /** When set, confirming needs this exact text typed in. */
  confirmText?: string;
  /** Called when the person confirms; the dialog closes afterwards. */
  onConfirm: () => void;
  /** Runs when the person cancels. */
  onCancel?: () => void;
  labels?: Partial<ConfirmLabels>;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
};

function Preview({ label, children }: { label: string; children: ReactNode }) {
  const scroll = useScrollFocus<HTMLElement>();
  return (
    <section aria-label={label} {...scroll} {...stylex.props(s.preview)}>
      {children}
    </section>
  );
}

export function ConfirmDialog({ preview, destructive, confirmText, onConfirm, onCancel, onOpenChange, labels, children, ...rest }: ConfirmDialogProps) {
  const l = { ...defaultConfirmLabels, ...labels };
  const [typed, setTyped] = useState('');
  const blocked = confirmText !== undefined && typed !== confirmText;
  return (
    <Dialog
      {...rest}
      onOpenChange={(open) => {
        setTyped('');
        onOpenChange?.(open);
      }}
      role="alertdialog"
      actions={(close) => (
        <>
          <ActionButton
            autoFocus
            onPress={() => {
              onCancel?.();
              close();
            }}
          >
            {l.cancel}
          </ActionButton>
          <ActionButton
            variant={destructive ? 'danger' : 'primary'}
            isDisabled={blocked}
            onPress={() => {
              onConfirm();
              setTyped('');
              close();
            }}
          >
            {l.confirm}
          </ActionButton>
        </>
      )}
    >
      <div {...stylex.props(s.stack)}>
        <div>{children}</div>
        {preview ? <Preview label={l.impact}>{preview}</Preview> : null}
        {confirmText !== undefined ? <TextField label={l.typeToConfirm(confirmText)} value={typed} onChange={setTyped} autoComplete="off" /> : null}
      </div>
    </Dialog>
  );
}
