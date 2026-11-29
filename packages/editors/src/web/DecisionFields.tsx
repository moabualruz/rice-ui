import type { DecisionAuthoringLabels } from '@moabualruz/rice-ui-core/i18n';
import { formatMessage } from '@moabualruz/rice-ui-core/i18n';
import { decision } from '@moabualruz/rice-ui-editors';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { ActionButton, Select, TextArea, TextField } from '@moabualruz/rice-ui-web';
import * as stylex from '@stylexjs/stylex';
import type { Catalogue } from '../decision/index.js';

// The headless helpers come from the package root, which the web bundle keeps external (one copy for every renderer).
const { decisionArrayEntry, decisionDiscriminator, decisionScalar, describeFields, fieldLabel, inputColumnAt, moveEntry, rowKey, setField } = decision;

// DecisionFields: the typed form of one proposal, recursive over the canonical model. Objects show each field (a finite
// choice as a Select, anything else nested), lists show each entry with explicit move and remove buttons and an add
// button, and scalars are text fields that keep exact integers. Identity and pinned fields are read only.

const s = stylex.create({
  group: { display: 'grid', gap: t.sp3, minWidth: 0 },
  entries: { display: 'grid', gap: t.sp4, paddingInlineStart: t.sp4, borderInlineStartWidth: 2, borderInlineStartStyle: 'solid', borderInlineStartColor: t.border },
  label: { margin: 0, fontSize: t.fs1, color: t.fg2 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: t.sp2 },
});

export type DecisionFieldsProps = {
  value: unknown;
  onChange: (value: unknown) => void;
  mint: (kind: 'table' | 'rule' | 'output') => string;
  path?: readonly (string | number)[];
  readonly?: boolean;
  numeric?: boolean;
  columnBody?: boolean;
  variables?: readonly string[];
  allowFact?: boolean;
  catalogue?: Catalogue;
  l: DecisionAuthoringLabels;
};

export function DecisionFields(props: DecisionFieldsProps) {
  const { value, onChange, mint, path = [], readonly = false, numeric = false, columnBody = false, variables = [], allowFact = false, catalogue, l } = props;
  const label = fieldLabel(path, l);
  if (inputColumnAt(path) && !columnBody) {
    const direct = typeof value === 'string';
    return (
      <div {...stylex.props(s.group)}>
        <Select
          label={l.columnSource}
          items={[
            { id: 'fact', label: l.columnFact },
            { id: 'decision', label: l.columnDecision },
          ]}
          selectedKey={direct ? 'fact' : 'decision'}
          isDisabled={readonly}
          onSelectionChange={(kind) => onChange(kind === 'fact' ? '' : { name: '', decision: '', output: '' })}
        />
        <DecisionFields {...props} columnBody />
      </div>
    );
  }
  if (Array.isArray(value)) {
    return (
      <div {...stylex.props(s.entries)}>
        <p {...stylex.props(s.label)}>{label}</p>
        {value.map((entry, index) => (
          <div key={rowKey(entry, index)} {...stylex.props(s.group)}>
            <DecisionFields
              value={entry}
              mint={mint}
              path={[...path, index]}
              readonly={readonly}
              variables={variables}
              catalogue={catalogue}
              l={l}
              onChange={(next) => {
                const list = [...value];
                list[index] = next;
                onChange(list);
              }}
            />
            <div {...stylex.props(s.actions)}>
              <ActionButton small isDisabled={readonly || index === 0} onPress={() => onChange(moveEntry(value, index, -1))}>
                {l.moveEarlier}
              </ActionButton>
              <ActionButton small isDisabled={readonly || index === value.length - 1} onPress={() => onChange(moveEntry(value, index, 1))}>
                {l.moveLater}
              </ActionButton>
              <ActionButton small variant="danger" isDisabled={readonly} onPress={() => onChange(value.filter((_entry, at) => at !== index))}>
                {l.removeEntry}
              </ActionButton>
            </div>
          </div>
        ))}
        <ActionButton small isDisabled={readonly} onPress={() => onChange([...value, decisionArrayEntry(path, mint)])}>
          {formatMessage(l.addEntry, { field: label })}
        </ActionButton>
      </div>
    );
  }
  if (value !== null && typeof value === 'object') {
    const parent = value as Record<string, unknown>;
    return (
      <div {...stylex.props(s.group)}>
        {describeFields(parent, path, l, catalogue, allowFact).map((field) =>
          field.kind === 'choice' ? (
            <Select
              key={field.key}
              label={fieldLabel(field.path, l)}
              items={field.options.map((option) => ({ id: option.value, label: option.label }))}
              selectedKey={String(parent[field.key])}
              isDisabled={readonly || field.fixed}
              onSelectionChange={(next) => onChange(decisionDiscriminator(parent, field.key, String(next)))}
            />
          ) : (
            <DecisionFields
              key={field.key}
              value={parent[field.key]}
              mint={mint}
              path={field.path}
              readonly={readonly || field.fixed}
              numeric={field.numeric}
              allowFact={field.allowFact}
              variables={variables}
              catalogue={catalogue}
              l={l}
              onChange={(next) => onChange(setField(parent, field.key, next))}
            />
          ),
        )}
      </div>
    );
  }
  return (
    <div {...stylex.props(s.group)}>
      {typeof value === 'boolean' ? (
        <Select
          label={label}
          items={[
            { id: 'true', label: l.yes },
            { id: 'false', label: l.no },
          ]}
          selectedKey={String(value)}
          isDisabled={readonly}
          onSelectionChange={(next) => onChange(next === 'true')}
        />
      ) : typeof value === 'string' && value.includes('\n') ? (
        <TextArea label={label} value={value} isReadOnly={readonly} onChange={(next) => onChange(decisionScalar(next, numeric))} />
      ) : (
        <TextField label={label} value={value === null ? 'null' : String(value ?? '')} isReadOnly={readonly} onChange={(next) => onChange(decisionScalar(next, numeric))} />
      )}
      {path.at(-1) === 'input' && variables.length > 0 ? (
        <Select
          label={l.insertVariable}
          items={variables.map((name) => ({ id: name, label: name }))}
          selectedKey={variables.includes(String(value)) ? String(value) : null}
          isDisabled={readonly}
          onSelectionChange={(next) => onChange(String(next))}
        />
      ) : null}
    </div>
  );
}
