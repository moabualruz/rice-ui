import { checkJson, formatJson } from '@moabualruz/rice-ui-core';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useState } from 'react';
import { TextArea as AriaTextArea, TextField as AriaTextField, Button } from 'react-aria-components';

import { Description, FieldError, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// CodeEditor is a labelled monospace text field for configuration and payloads, on React Aria TextField. It is a plain
// text area: Tab moves focus out of the field as everywhere else (no focus trap), the browser's undo and selection keep
// working, and text is never interpreted as markup. With language json the text is parsed as it changes; a parse error
// makes the field invalid (aria-invalid, the message with its line and column, a glyph) and disables Format, which
// pretty-prints valid JSON. Empty text is valid unless the field is required.

const s = stylex.create({
  area: { fontFamily: t.fontMono, fontSize: t.fs1, lineHeight: t.lhBody, tabSize: 2, whiteSpace: 'pre', overflowX: 'auto' },
  bar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: t.sp3, minWidth: 0 },
  action: {
    minHeight: t.targetMin,
    paddingBlock: t.sp1,
    paddingInline: t.sp4,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: t.borderStrong,
    borderRadius: t.rSm,
    backgroundColor: t.surface,
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: t.fs1,
    cursor: 'pointer',
    outlineStyle: 'none',
  },
  actionHovered: { backgroundColor: t.surface2 },
});

export type CodeEditorLabels = Pick<FormLabels, 'required'> & {
  /** The Format button for JSON. */
  format: string;
  /** Builds the error shown for invalid JSON from the parser's message and the 1-based position. */
  invalidJson: (message: string, line: number, column: number) => string;
};

export const defaultCodeEditorLabels: CodeEditorLabels = {
  required: defaultFormLabels.required,
  format: 'Format',
  invalidJson: (message, line, column) => `Invalid JSON at line ${line}, column ${column}: ${message}`,
};

export type CodeEditorProps = {
  label: string;
  /** json validates and offers Format; text is free text. Defaults to json. */
  language?: 'json' | 'text';
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  description?: ReactNode;
  /** An error from the product (a server refusal, say); shown in addition to the JSON check. */
  errorMessage?: string;
  isRequired?: boolean;
  isReadOnly?: boolean;
  isDisabled?: boolean;
  rows?: number;
  placeholder?: string;
  labels?: Partial<CodeEditorLabels>;
};

export function CodeEditor({
  label,
  language = 'json',
  value,
  defaultValue = '',
  onChange,
  description,
  errorMessage,
  isRequired,
  isReadOnly,
  isDisabled,
  rows = 10,
  placeholder,
  labels,
}: CodeEditorProps) {
  const l = { ...defaultCodeEditorLabels, ...labels };
  const [own, setOwn] = useState(defaultValue);
  const text = value ?? own;
  const change = (next: string) => {
    if (value === undefined) setOwn(next);
    onChange?.(next);
  };
  const checked = language === 'json' && text.trim() !== '' ? checkJson(text) : null;
  const jsonError = checked && !checked.ok ? l.invalidJson(checked.message, checked.line, checked.column) : null;
  const message = [jsonError, errorMessage].filter(Boolean).join(' ');
  const format = () => {
    const pretty = formatJson(text);
    if (pretty !== null) change(pretty);
  };
  return (
    <AriaTextField
      value={text}
      onChange={change}
      isRequired={isRequired}
      isReadOnly={isReadOnly}
      isDisabled={isDisabled}
      isInvalid={message !== ''}
      validationBehavior="aria"
      className={stylex.props(f.field).className ?? ''}
    >
      <div {...stylex.props(s.bar)}>
        <Label required={isRequired} requiredLabel={l.required}>
          {label}
        </Label>
        {language === 'json' && !isReadOnly ? (
          <Button
            onPress={format}
            isDisabled={isDisabled || jsonError !== null || text.trim() === ''}
            className={({ isHovered, isFocusVisible, isDisabled: off }) =>
              stylex.props(s.action, isHovered && !off && s.actionHovered, isFocusVisible && f.focused, off && f.disabled).className ?? ''
            }
          >
            {l.format}
          </Button>
        ) : null}
      </div>
      <AriaTextArea
        rows={rows}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        placeholder={placeholder}
        className={({ isFocusVisible, isInvalid, isDisabled: off }) =>
          stylex.props(f.input, f.textarea, s.area, isFocusVisible && f.focused, isInvalid && f.invalid, off && f.disabled).className ?? ''
        }
      />
      <Description>{description}</Description>
      <FieldError>{message}</FieldError>
    </AriaTextField>
  );
}
