import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Dialog as AriaDialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components';

import { ActionButton } from './ActionButton';
import { pressableTrigger } from './TriggerButton';

// Dialog is the accessible modal: React Aria Components supplies role="dialog" (or alertdialog), the
// accessible name from the Heading, a focus trap, Escape and outside-press dismissal, scroll lock, and
// focus return to the trigger. StyleX supplies the look.

const s = stylex.create({
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 50,
    display: 'grid',
    placeItems: 'center',
    padding: t.sp6,
    backgroundColor: t.scrim,
  },
  modal: {
    width: 'min(480px, 100%)',
    maxHeight: '100%',
    overflow: 'auto',
    borderRadius: t.rLg,
    backgroundColor: t.surface,
    color: t.fg,
    boxShadow: `${t.shadow3}, inset 0 0 0 1px ${t.borderStrong}`,
  },
  dialog: { outlineStyle: 'none', padding: t.sp8, display: 'flex', flexDirection: 'column', gap: t.sp6 },
  title: { margin: 0, fontFamily: t.fontDisplay, fontSize: t.fs4, lineHeight: t.lhTight, fontWeight: t.fwAnnounce, overflowWrap: 'anywhere' },
  body: { color: t.fg2, lineHeight: t.lhBody },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: t.sp4,
    paddingBlockStart: t.sp5,
    borderBlockStartWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockStartColor: t.border,
  },
});

export type DialogProps = {
  /** The element that opens the dialog; a kit Button (rendered as a React Aria trigger), a host element or a React Aria pressable. Omit it for a dialog opened only through isOpen. */
  trigger?: ReactNode;
  title: string;
  children: ReactNode;
  /** Renders the action buttons; call close() to dismiss. Defaults to a single Close button; when it renders nothing, there is no action row. */
  actions?: (close: () => void) => ReactNode;
  /** alertdialog for a destructive or blocking confirmation; dialog otherwise. */
  role?: 'dialog' | 'alertdialog';
  closeLabel?: string;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
};

export function Dialog({ trigger, title, children, actions, role = 'dialog', closeLabel = 'Close', isOpen, defaultOpen, onOpenChange }: DialogProps) {
  const overlay = (
    <ModalOverlay
      isOpen={trigger === undefined ? isOpen : undefined}
      onOpenChange={trigger === undefined ? onOpenChange : undefined}
      isDismissable={role === 'dialog'}
      className={stylex.props(s.overlay).className ?? ''}
    >
      <Modal className={stylex.props(s.modal).className ?? ''}>
        <AriaDialog role={role} className={stylex.props(s.dialog).className ?? ''}>
          {({ close }) => {
            const row = actions ? (
              actions(close)
            ) : (
              <ActionButton variant="primary" onPress={close}>
                {closeLabel}
              </ActionButton>
            );
            return (
              <>
                <Heading slot="title" className={stylex.props(s.title).className ?? ''}>
                  {title}
                </Heading>
                <div {...stylex.props(s.body)}>{children}</div>
                {row !== null && row !== undefined && row !== false && <div {...stylex.props(s.actions)}>{row}</div>}
              </>
            );
          }}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
  // Without a trigger the dialog is controlled by isOpen alone; a DialogTrigger needs a pressable child.
  if (trigger === undefined) return overlay;
  return (
    <DialogTrigger isOpen={isOpen} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      {pressableTrigger(trigger)}
      {overlay}
    </DialogTrigger>
  );
}
