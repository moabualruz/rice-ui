import type { DecisionAuthoringLabels } from '@moabualruz/rice-ui-core/i18n';
import { formatMessage } from '@moabualruz/rice-ui-core/i18n';
import { Button, Select, TextField, useTheme } from '@moabualruz/rice-ui-native';
import { Text, View } from 'react-native';

import {
  type Catalogue,
  decisionArrayEntry,
  decisionDiscriminator,
  decisionScalar,
  describeFields,
  fieldLabel,
  inputColumnAt,
  moveEntry,
  rowKey,
  setField,
} from '../decision/index.js';

// DecisionFields on native: the same recursive typed form as the web renderer (finite choices as a Select, lists with
// explicit move, remove and add buttons, exact scalar text fields), so every canonical field is reachable on a phone.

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
  const t = useTheme();
  const { value, onChange, mint, path = [], readonly = false, numeric = false, columnBody = false, variables = [], allowFact = false, catalogue, l } = props;
  const label = fieldLabel(path, l);
  if (inputColumnAt(path) && !columnBody) {
    const direct = typeof value === 'string';
    return (
      <View style={{ gap: t.sp3 }}>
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
      </View>
    );
  }
  if (Array.isArray(value)) {
    return (
      <View style={{ gap: t.sp4, paddingStart: t.sp4, borderStartWidth: 2, borderColor: t.border }}>
        <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{label}</Text>
        {value.map((entry, index) => (
          <View key={rowKey(entry, index)} style={{ gap: t.sp3 }}>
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>
              <Button disabled={readonly || index === 0} onPress={() => onChange(moveEntry(value, index, -1))}>
                {l.moveEarlier}
              </Button>
              <Button disabled={readonly || index === value.length - 1} onPress={() => onChange(moveEntry(value, index, 1))}>
                {l.moveLater}
              </Button>
              <Button variant="danger" disabled={readonly} onPress={() => onChange(value.filter((_entry, at) => at !== index))}>
                {l.removeEntry}
              </Button>
            </View>
          </View>
        ))}
        <Button disabled={readonly} onPress={() => onChange([...value, decisionArrayEntry(path, mint)])}>
          {formatMessage(l.addEntry, { field: label })}
        </Button>
      </View>
    );
  }
  if (value !== null && typeof value === 'object') {
    const parent = value as Record<string, unknown>;
    return (
      <View style={{ gap: t.sp3 }}>
        {describeFields(parent, path, l, catalogue, allowFact).map((field) =>
          field.kind === 'choice' ? (
            <Select
              key={field.key}
              label={fieldLabel(field.path, l)}
              items={field.options.map((option) => ({ id: option.value, label: option.label }))}
              selectedKey={String(parent[field.key])}
              isDisabled={readonly || field.fixed}
              onSelectionChange={(next) => onChange(decisionDiscriminator(parent, field.key, next))}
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
      </View>
    );
  }
  return (
    <View style={{ gap: t.sp3 }}>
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
      ) : (
        <TextField
          label={label}
          value={value === null ? 'null' : String(value ?? '')}
          multiline={typeof value === 'string' && value.includes('\n')}
          isDisabled={readonly}
          onChangeText={(next) => onChange(decisionScalar(next, numeric))}
        />
      )}
      {path.at(-1) === 'input' && variables.length > 0 ? (
        <Select
          label={l.insertVariable}
          items={variables.map((name) => ({ id: name, label: name }))}
          selectedKey={variables.includes(String(value)) ? String(value) : null}
          isDisabled={readonly}
          onSelectionChange={(next) => onChange(next)}
        />
      ) : null}
    </View>
  );
}
