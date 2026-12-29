import {
  autoDismisses,
  TOAST_DEFAULT_LIMIT,
  TOAST_DEFAULT_TIMEOUT,
  TOAST_MIN_TIMEOUT,
  type ToastContent,
  type ToastOptions,
  type ToastTone,
  toastTimeout,
} from '@moabualruz/rice-ui-core/toast';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import * as stylex from '@stylexjs/stylex';
import { useContext, useLayoutEffect } from 'react';
import {
  UNSTABLE_Toast as AriaToast,
  UNSTABLE_ToastContent as AriaToastContent,
  UNSTABLE_ToastList as AriaToastList,
  UNSTABLE_ToastQueue as AriaToastQueue,
  UNSTABLE_ToastRegion as AriaToastRegion,
  Button,
  type QueuedToast,
  Text,
  UNSTABLE_ToastStateContext as ToastStateContext,
} from 'react-aria-components';

import { ActionButton } from '../aria/ActionButton';
import { IconGlyph } from '../ui/Icon';
import { useScrollFocus } from './useScrollFocus';

// The single module that touches React Aria Components' toast exports. They carry the UNSTABLE_ prefix in 1.23.0, so
// a rename or a changed signature in a later release lands here and nowhere else: the rest of rice-ui and the
// products use createToastQueue and ToastRegion. toast.contract.test.tsx pins the RAC version and the exports this
// file needs. If React Aria drops them, the recorded fallback is sonner 2.0.8 (MIT) behind these same two names.
//
// Rules this module adds on top of React Aria (OQ-5):
// - Politeness follows the tone. A danger toast is an assertive alert; every other tone is a polite status.
// - A danger toast, and any toast with an action, never dismisses itself; the person closes it. Other toasts close
//   after `timeout` (6000 ms by default, never below 5000 ms) and the timer pauses on pointer hover and on focus.
// - At most `limit` toasts show at once; the rest wait in the queue.
// - Entrance motion follows the --dur-base token, which is 0 under prefers-reduced-motion.

export type { ToastContent, ToastOptions, ToastTone };
export { autoDismisses, TOAST_DEFAULT_LIMIT, TOAST_DEFAULT_TIMEOUT, TOAST_MIN_TIMEOUT };

export type ToastQueue = {
  /** Shows a toast and returns its key. */
  show(content: ToastContent, options?: ToastOptions): string;
  close(key: string): void;
  /** The number of toasts waiting or showing. */
  readonly size: number;
};

const wrapped = new WeakMap<ToastQueue, AriaToastQueue<ToastContent>>();

export function createToastQueue({ limit = TOAST_DEFAULT_LIMIT }: { limit?: number } = {}): ToastQueue {
  const queue = new AriaToastQueue<ToastContent>({ maxVisibleToasts: Math.max(1, limit) });
  const open = new Set<string>();
  const api: ToastQueue = {
    show(content, options = {}) {
      const timeout = toastTimeout(content, options.timeout);
      const key: string = queue.add(content, {
        timeout,
        onClose: () => {
          open.delete(key);
          options.onClose?.();
        },
      });
      open.add(key);
      return key;
    },
    close: (key) => queue.close(key),
    get size() {
      return open.size;
    },
  };
  wrapped.set(api, queue);
  return api;
}

export type ToastLabels = {
  /** The name of the notifications landmark. */
  region: string;
  /** The name of the button that closes one toast. */
  close: string;
};
export const defaultToastLabels: ToastLabels = { region: 'Notifications', close: 'Dismiss' };

const slide = stylex.keyframes({ from: { opacity: 0, marginBlockStart: '12px' }, to: { opacity: 1, marginBlockStart: '0px' } });

const s = stylex.create({
  region: {
    position: 'fixed',
    insetBlockEnd: t.sp6,
    insetInlineEnd: t.sp6,
    zIndex: 60,
    maxWidth: 'calc(100% - 2 * var(--sp-6))',
    outlineStyle: 'none',
  },
  regionFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
  list: {
    maxHeight: 'calc(100dvh - 2 * var(--sp-6))',
    overflowY: 'auto',
    overscrollBehaviorY: 'contain',
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'grid',
    gap: t.sp4,
    justifyItems: 'end',
  },
  toast: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: t.sp5,
    boxSizing: 'border-box',
    width: 'min(380px, 100%)',
    padding: t.sp5,
    borderRadius: t.rMd,
    backgroundColor: t.surface,
    color: t.fg,
    boxShadow: `${t.shadow3}, inset 0 0 0 1px ${t.borderStrong}`,
    borderInlineStartWidth: '4px',
    borderInlineStartStyle: 'solid',
    animationName: slide,
    animationDuration: t.durBase,
    animationTimingFunction: t.easeOut,
    outlineStyle: 'none',
  },
  toastFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-3px', outlineColor: t.focus },
  info: { borderInlineStartColor: t.info },
  success: { borderInlineStartColor: t.success },
  warn: { borderInlineStartColor: t.warn },
  danger: { borderInlineStartColor: t.danger },
  glyph: { flexShrink: 0, lineHeight: t.lhSnug },
  glyphInfo: { color: t.info },
  glyphSuccess: { color: t.success },
  glyphWarn: { color: t.warn },
  glyphDanger: { color: t.danger },
  content: { flex: 1, minWidth: 0, display: 'grid', gap: t.sp2 },
  title: { fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  description: { color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: t.sp3, marginBlockStart: t.sp2 },
  close: {
    flexShrink: 0,
    display: 'inline-grid',
    placeItems: 'center',
    minWidth: '28px',
    minHeight: '28px',
    padding: 0,
    borderWidth: 0,
    borderRadius: t.rSm,
    backgroundColor: 'transparent',
    color: t.fg2,
    cursor: 'pointer',
    outlineStyle: 'none',
    transitionProperty: 'background-color, color, box-shadow',
    transitionDuration: t.durFast,
  },
  closeHovered: { backgroundColor: t.surface2, color: t.fg, boxShadow: `inset 0 0 0 1px ${t.borderStrong}` },
  closeFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '1px', outlineColor: t.focus },
});

const toneGlyphStyle = {
  info: s.glyphInfo,
  success: s.glyphSuccess,
  warn: s.glyphWarn,
  danger: s.glyphDanger,
} as const;

function ToastView({ toast, labels }: { toast: QueuedToast<ToastContent>; labels: ToastLabels }) {
  const { title, description, tone = 'info', action } = toast.content;
  const alert = tone === 'danger';
  return (
    <AriaToast toast={toast} className={({ isFocusVisible }) => stylex.props(s.toast, s[tone], isFocusVisible && s.toastFocus).className ?? ''}>
      <span aria-hidden="true" data-glyph={toneGlyph[tone].shape} {...stylex.props(s.glyph, toneGlyphStyle[tone])}>
        {toneGlyph[tone].glyph}
      </span>
      <AriaToastContent role={alert ? 'alert' : 'status'} aria-live={alert ? 'assertive' : 'polite'} className={stylex.props(s.content).className ?? ''}>
        <Text slot="title" {...stylex.props(s.title)}>
          {title}
        </Text>
        {description ? (
          <Text slot="description" {...stylex.props(s.description)}>
            {description}
          </Text>
        ) : null}
        {action ? (
          <div {...stylex.props(s.actions)}>
            <ActionButton small onPress={action.onAction}>
              {action.label}
            </ActionButton>
          </div>
        ) : null}
      </AriaToastContent>
      <Button
        slot="close"
        aria-label={labels.close}
        className={({ isHovered, isFocusVisible }) => stylex.props(s.close, isHovered && s.closeHovered, isFocusVisible && s.closeFocus).className ?? ''}
      >
        <IconGlyph name="i-x" size={14} />
      </Button>
    </AriaToast>
  );
}

export type ToastRegionProps = {
  queue: ToastQueue;
  labels?: Partial<ToastLabels>;
};

function ToastList({ labels }: { labels: ToastLabels }) {
  const { ref, tabIndex } = useScrollFocus<HTMLOListElement>();
  const newest = useContext(ToastStateContext)?.visibleToasts[0]?.key;
  useLayoutEffect(() => {
    if (newest && ref.current && !ref.current.querySelector(':focus')) ref.current.scrollTop = 0;
  }, [newest, ref]);
  return (
    <AriaToastList<ToastContent> render={(props) => <ol {...props} ref={ref} tabIndex={tabIndex} />} className={stylex.props(s.list).className ?? ''}>
      {({ toast }) => <ToastView toast={toast} labels={labels} />}
    </AriaToastList>
  );
}

// ToastRegion is the notifications landmark. Render it once near the root. Tab walks the toasts and their buttons,
// and the close button dismisses a toast.
export function ToastRegion({ queue, labels }: ToastRegionProps) {
  const l = { ...defaultToastLabels, ...labels };
  const aria = wrapped.get(queue);
  if (!aria) throw new Error('ToastRegion needs a queue made by createToastQueue');
  return (
    <AriaToastRegion queue={aria} aria-label={l.region} className={({ isFocusVisible }) => stylex.props(s.region, isFocusVisible && s.regionFocus).className ?? ''}>
      <ToastList labels={l} />
    </AriaToastRegion>
  );
}
