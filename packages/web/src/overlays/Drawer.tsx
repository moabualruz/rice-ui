import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Dialog as AriaDialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components';

import { ActionButton } from '../aria/ActionButton';
import { pressableTrigger } from '../aria/TriggerButton';
import { IconGlyph } from '../ui/Icon';
import { useScrollFocus } from './useScrollFocus';

// Drawer is a detail panel that slides in from the inline-start or inline-end edge (so it mirrors in right-to-left
// locales). It is a Modal: focus is trapped while it is open, the content behind it is hidden from assistive
// technology, Escape and an outside press close it and the focus returns to the trigger. A product that keeps the
// page usable beside the detail uses its own layout, not a Drawer.

const enter = stylex.keyframes({ from: { opacity: 0, marginInlineStart: '28px' }, to: { opacity: 1, marginInlineStart: '0px' } });
const enterStart = stylex.keyframes({ from: { opacity: 0, marginInlineEnd: '28px' }, to: { opacity: 1, marginInlineEnd: '0px' } });

const s = stylex.create({
  overlay: { position: 'fixed', inset: 0, zIndex: 50, display: 'flex', overflow: 'hidden', backgroundColor: t.scrim },
  end: { justifyContent: 'flex-end' },
  start: { justifyContent: 'flex-start' },
  modal: {
    width: 'min(440px, 100%)',
    height: '100%',
    boxSizing: 'border-box',
    overflow: 'hidden',
    backgroundColor: t.surface,
    color: t.fg,
    boxShadow: `${t.shadow3}, inset 0 0 0 1px ${t.borderStrong}`,
    animationDuration: t.durDrawer,
    animationTimingFunction: t.easeOut,
  },
  modalEnd: { animationName: enter },
  modalStart: { animationName: enterStart },
  dialog: { outlineStyle: 'none', padding: t.sp8, display: 'flex', flexDirection: 'column', gap: t.sp6, height: '100%', boxSizing: 'border-box' },
  head: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: t.sp4,
    paddingBlockEnd: t.sp4,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
  },
  title: { margin: 0, fontFamily: t.fontDisplay, fontSize: t.fs4, lineHeight: t.lhTight, fontWeight: t.fwAnnounce, overflowWrap: 'anywhere' },
  body: { flex: 1, overflow: 'auto', color: t.fg2, lineHeight: t.lhBody, minHeight: 0 },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: t.sp4,
    paddingBlockStart: t.sp4,
    borderBlockStartWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockStartColor: t.border,
  },
});

export type DrawerProps = {
  /** The element that opens the drawer; a kit Button (rendered as a React Aria trigger), a host element or a React Aria pressable. Omit it for a drawer opened only through isOpen. */
  trigger?: ReactNode;
  title: string;
  children: ReactNode;
  /** Renders the footer actions; call close() to dismiss. */
  footer?: (close: () => void) => ReactNode;
  side?: 'start' | 'end';
  /** The name of the close button; English by default. */
  closeLabel?: string;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
};

// The body scrolls between the fixed head and footer; while it overflows it joins the tab order (axe
// scrollable-region-focusable), as the Popover panel does.
function DrawerBody({ children }: { children: ReactNode }) {
  const scroll = useScrollFocus<HTMLDivElement>();
  return (
    <div {...scroll} {...stylex.props(s.body)}>
      {children}
    </div>
  );
}

export function Drawer({ trigger, title, children, footer, side = 'end', closeLabel = 'Close', isOpen, defaultOpen, onOpenChange }: DrawerProps) {
  const overlay = (
    <ModalOverlay
      isOpen={trigger === undefined ? isOpen : undefined}
      onOpenChange={trigger === undefined ? onOpenChange : undefined}
      isDismissable
      className={stylex.props(s.overlay, side === 'end' ? s.end : s.start).className ?? ''}
    >
      <Modal className={stylex.props(s.modal, side === 'end' ? s.modalEnd : s.modalStart).className ?? ''}>
        <AriaDialog className={stylex.props(s.dialog).className ?? ''}>
          {({ close }) => (
            <>
              <div {...stylex.props(s.head)}>
                <Heading slot="title" className={stylex.props(s.title).className ?? ''}>
                  {title}
                </Heading>
                <ActionButton variant="ghost" small onPress={close}>
                  <IconGlyph name="i-x" size={14} />
                  {closeLabel}
                </ActionButton>
              </div>
              <DrawerBody>{children}</DrawerBody>
              {footer ? <div {...stylex.props(s.footer)}>{footer(close)}</div> : null}
            </>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
  if (trigger === undefined) return overlay;
  return (
    <DialogTrigger isOpen={isOpen} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      {pressableTrigger(trigger)}
      {overlay}
    </DialogTrigger>
  );
}
