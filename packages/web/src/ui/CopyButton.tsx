import { type ClipboardWriter, type CopyResult, copyText } from '@moabualruz/rice-ui-core';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button as AriaButton } from 'react-aria-components';

import { IconGlyph } from './Icon';
import { x } from './kit';

// CopyButton copies a value to the clipboard: a React Aria button named by its label, a check glyph and the copied word
// for a short time after a copy, and a polite live region that says whether the copy worked, so the result is not a glyph
// alone. The clipboard defaults to navigator.clipboard; a product or a test passes its own writer.

const s = stylex.create({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.sp3,
    minWidth: t.targetMin,
    minHeight: t.targetMin,
    paddingBlock: 0,
    paddingInline: t.sp3,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: t.surface,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    color: t.fg2,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: t.fwEmph,
    cursor: 'pointer',
    outlineStyle: 'none',
    flexShrink: 0,
    transitionProperty: 'background-color, color, box-shadow',
    transitionDuration: t.durFast,
  },
  hovered: { backgroundColor: t.surface2, color: t.fg, boxShadow: `inset 0 0 0 1px ${t.borderStrong}` },
  focused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
  disabled: { opacity: 0.55, cursor: 'not-allowed' },
  copied: { backgroundColor: t.successSoft, color: t.success, boxShadow: `inset 0 0 0 1px ${t.success}` },
  failed: { backgroundColor: t.dangerSoft, color: t.danger, boxShadow: `inset 0 0 0 1px ${t.danger}` },
});

export type CopyButtonLabels = {
  /** The accessible name while idle; `label` overrides it. */
  copy: string;
  /** The accessible name and announcement after a copy. */
  copied: string;
  /** The announcement when the copy failed or no clipboard exists. */
  failed: string;
};

export const defaultCopyButtonLabels: CopyButtonLabels = { copy: 'Copy', copied: 'Copied', failed: 'Copy failed' };

export type CopyButtonProps = {
  /** The text written to the clipboard. */
  value: string;
  /** The accessible name, for example "Copy key". Defaults to labels.copy. */
  label?: string;
  labels?: Partial<CopyButtonLabels>;
  /** Visible text after the glyph; without it the button shows the glyph only and is named by label. */
  children?: ReactNode;
  isDisabled?: boolean;
  /** How long the copied state stays, in milliseconds. Defaults to 2000. */
  resetAfter?: number;
  /** The clipboard writer; defaults to navigator.clipboard. */
  clipboard?: ClipboardWriter | null;
  onCopy?: (result: CopyResult) => void;
};

const browserClipboard = (): ClipboardWriter | undefined => (typeof navigator === 'undefined' ? undefined : navigator.clipboard);

export function CopyButton({ value, label, labels, children, isDisabled, resetAfter = 2000, clipboard, onCopy }: CopyButtonProps) {
  const l = { ...defaultCopyButtonLabels, ...labels };
  const [result, setResult] = useState<CopyResult | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const outcome = await copyText(value, clipboard === undefined ? browserClipboard() : clipboard);
    setResult(outcome);
    onCopy?.(outcome);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResult(null), resetAfter);
  };

  const copied = result === 'copied';
  const failed = result === 'failed' || result === 'unavailable';
  const name = copied ? l.copied : (label ?? l.copy);
  return (
    <>
      <AriaButton
        aria-label={children ? undefined : name}
        isDisabled={isDisabled}
        onPress={copy}
        className={({ isHovered, isFocusVisible, isDisabled: off }) =>
          stylex.props(s.base, isHovered && !off && s.hovered, copied && s.copied, failed && s.failed, isFocusVisible && s.focused, off && s.disabled).className ?? ''
        }
      >
        <IconGlyph name={copied ? 'i-check' : failed ? 'i-alert' : 'i-copy'} size={15} />
        {children}
      </AriaButton>
      <span role="status" aria-live="polite" {...stylex.props(x.sr)}>
        {copied ? l.copied : failed ? l.failed : ''}
      </span>
    </>
  );
}
