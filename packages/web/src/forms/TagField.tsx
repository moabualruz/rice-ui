import { addTags, type TagOptions, type TagRejection } from '@moabualruz/rice-ui-core';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ClipboardEvent, type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { Button, Tag, TagGroup, TagList } from 'react-aria-components';

import { IconGlyph } from '../ui/Icon';
import { x } from '../ui/kit';
import { bp } from '../ui/media.stylex';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// TagField is a labelled list of removable tags with a text input after them. The tags are a React Aria tag group (arrow
// keys move between tags, Delete or Backspace on a focused tag removes it, each tag has a named remove button); the input
// adds tags with Enter or a separator key, adds many from pasted text split on the separators, and removes the last tag
// with Backspace while it is empty. Splitting, trimming and refusing duplicates, over-long values and values past the
// limit is addTags from @moabualruz/rice-ui-core; a refused value is said in a polite live region.

const s = stylex.create({
  box: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: t.sp2,
    minHeight: t.controlMd,
    boxSizing: 'border-box',
    paddingBlock: t.sp2,
    paddingInline: t.sp3,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: { default: t.borderStrong, [bp.hover]: { default: t.borderStrong, ':hover': t.accent } },
    borderRadius: t.rField,
    backgroundColor: t.surfaceSunk,
    minWidth: 0,
    outlineStyle: { default: 'none', ':focus-within': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '1px',
    outlineColor: t.focus,
    transitionProperty: 'border-color, box-shadow',
    transitionDuration: t.durFast,
  },
  list: { display: 'contents' },
  tag: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: t.sp1,
    maxWidth: '100%',
    paddingBlock: 0,
    paddingInlineStart: t.sp3,
    paddingInlineEnd: t.sp1,
    borderRadius: t.rSm,
    backgroundColor: t.surface2,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    color: t.fg,
    fontSize: t.fs1,
    overflowWrap: 'anywhere',
    outlineStyle: 'none',
    cursor: 'default',
  },
  tagFocused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '1px', outlineColor: t.focus },
  remove: {
    display: 'inline-grid',
    placeItems: 'center',
    minWidth: t.targetMin,
    minHeight: t.targetMin,
    padding: 0,
    borderWidth: 0,
    borderRadius: t.rSm,
    backgroundColor: 'transparent',
    color: t.fg2,
    cursor: 'pointer',
    outlineStyle: 'none',
  },
  removeHovered: { backgroundColor: t.border, color: t.fg },
  input: {
    flex: 1,
    minWidth: '8rem',
    minHeight: t.targetMin,
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    outlineStyle: 'none',
  },
});

export type TagFieldLabels = FormLabels & {
  /** The remove button word; React Aria names the button with it and the tag text, as in Remove alpha. */
  remove: string;
  /** The accessible name of the text input, after the field label. */
  add: string;
  /** Said when a value is refused. */
  refused: (value: string, reason: TagRejection['reason']) => string;
};

export const defaultTagFieldLabels: TagFieldLabels = {
  ...defaultFormLabels,
  remove: 'Remove',
  add: 'add a tag',
  refused: (value, reason) =>
    reason === 'duplicate' ? `${value} is already added` : reason === 'too-long' ? `${value} is too long` : `${value} was not added: the limit is reached`,
};

export type TagFieldProps = TagOptions & {
  label: string;
  value?: string[];
  defaultValue?: string[];
  onChange?: (tags: string[]) => void;
  description?: ReactNode;
  /** Shown and announced while the field is invalid. */
  errorMessage?: string;
  isInvalid?: boolean;
  isDisabled?: boolean;
  isRequired?: boolean;
  placeholder?: string;
  labels?: Partial<TagFieldLabels>;
};

export function TagField({
  label,
  value,
  defaultValue = [],
  onChange,
  description,
  errorMessage,
  isInvalid,
  isDisabled,
  isRequired,
  placeholder,
  labels,
  ...options
}: TagFieldProps) {
  const l = { ...defaultTagFieldLabels, ...labels };
  const id = useId();
  const [own, setOwn] = useState(defaultValue);
  const tags = value ?? own;
  const [text, setText] = useState('');
  const [said, setSaid] = useState('');
  const separators = options.separators ?? [',', '\n'];
  const invalid = Boolean(isInvalid || (errorMessage && isInvalid !== false));

  const update = (next: string[]) => {
    if (value === undefined) setOwn(next);
    onChange?.(next);
  };
  const commit = (input: string) => {
    const result = addTags(tags, input, options);
    if (result.tags.length !== tags.length) update(result.tags);
    setSaid(result.rejected.map((r) => l.refused(r.value, r.reason)).join(' '));
    setText('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // While an input method composes (Japanese, Chinese, Korean and others), Enter confirms the composition, not a tag.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' || separators.includes(event.key)) {
      if (event.key === 'Enter' && !text.trim()) return;
      event.preventDefault();
      commit(text);
    } else if (event.key === 'Backspace' && !text && tags.length > 0) {
      update(tags.slice(0, -1));
    }
  };
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (!separators.some((separator) => pasted.includes(separator))) return;
    event.preventDefault();
    // The paste replaces the selection of the draft, as typing would.
    const { selectionStart, selectionEnd } = event.currentTarget;
    const start = selectionStart ?? text.length;
    commit(text.slice(0, start) + pasted + text.slice(selectionEnd ?? start));
  };
  const describedBy = [description ? `${id}-description` : '', invalid && errorMessage ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;

  return (
    <div {...stylex.props(f.field)}>
      <span id={`${id}-label`} {...stylex.props(f.label)}>
        {label}
        {isRequired && <span {...stylex.props(f.required)}> ({l.required})</span>}
      </span>
      <div {...stylex.props(s.box, invalid && f.invalid, isDisabled && f.disabled)}>
        <TagGroup
          aria-labelledby={`${id}-label`}
          disabledKeys={isDisabled ? tags : undefined}
          onRemove={isDisabled ? undefined : (keys) => update(tags.filter((tag) => !keys.has(tag)))}
          className={stylex.props(s.list).className ?? ''}
        >
          <TagList items={tags.map((tag) => ({ id: tag }))} className={stylex.props(s.list).className ?? ''}>
            {(item) => (
              <Tag id={item.id} textValue={item.id} className={({ isFocusVisible }) => stylex.props(s.tag, isFocusVisible && s.tagFocused).className ?? ''}>
                {({ allowsRemoving }) => (
                  <>
                    {item.id}
                    {allowsRemoving && (
                      <Button
                        slot="remove"
                        aria-label={l.remove}
                        className={({ isHovered, isFocusVisible }) => stylex.props(s.remove, isHovered && s.removeHovered, isFocusVisible && s.tagFocused).className ?? ''}
                      >
                        <IconGlyph name="i-x" size={12} />
                      </Button>
                    )}
                  </>
                )}
              </Tag>
            )}
          </TagList>
        </TagGroup>
        <input
          type="text"
          aria-label={`${label}, ${l.add}`}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          aria-required={isRequired || undefined}
          disabled={isDisabled}
          value={text}
          placeholder={tags.length === 0 ? placeholder : undefined}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => text.trim() && commit(text)}
          {...stylex.props(s.input)}
        />
      </div>
      {description && (
        <span id={`${id}-description`} {...stylex.props(f.description)}>
          {description}
        </span>
      )}
      {invalid && errorMessage && (
        <span id={`${id}-error`} {...stylex.props(f.error)}>
          <span aria-hidden="true" {...stylex.props(f.errorGlyph)}>
            !
          </span>
          <span>{errorMessage}</span>
        </span>
      )}
      <span role="status" aria-live="polite" {...stylex.props(x.sr)}>
        {said}
      </span>
    </div>
  );
}
