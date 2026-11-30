import type { WorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage } from '@moabualruz/rice-ui-core/i18n';
import { Button, Select, TextField, useTheme } from '@moabualruz/rice-ui-native';
import { Text, View } from 'react-native';

import { choiceName, fieldName, type NameMap } from '../workflow/names.js';
import { workflowArrayEntry, workflowChoices, workflowDiscriminator, workflowNumeric, workflowScalar } from '../workflow/values.js';

export type NativePropertyFieldsProps = {
  value: unknown;
  onChange: (value: unknown) => void;
  path?: readonly (string | number)[];
  group?: 'node' | 'model';
  owner?: unknown;
  readonly?: boolean;
  numeric?: boolean;
  words: WorkflowAuthoringLabels;
  fieldNames?: NameMap;
  choiceNames?: NameMap;
};

/** The native form of every canonical scalar, list and object of a construct; the same rules as the web fields. */
export function PropertyFields(props: NativePropertyFieldsProps) {
  const t = useTheme();
  const { value, onChange, path = [], group = 'node', owner = value, readonly = false, numeric = false, words, fieldNames, choiceNames } = props;
  const child = { group, owner, words, fieldNames, choiceNames };
  if (Array.isArray(value)) {
    const label = fieldName(path, fieldNames);
    const move = (from: number, to: number) => {
      const list = [...value];
      [list[from], list[to]] = [list[to], list[from]];
      onChange(list);
    };
    return (
      <View style={{ gap: t.sp3, paddingStart: t.sp4, borderStartWidth: 2, borderColor: t.border }}>
        <Text role="heading" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
          {label}
        </Text>
        {value.map((entry, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: list entries are positional; their position is their identity here
          <View key={index} style={{ gap: t.sp3 }}>
            <PropertyFields
              {...child}
              value={entry}
              path={[...path, index]}
              readonly={readonly}
              onChange={(next) => {
                const list = [...value];
                list[index] = next;
                onChange(list);
              }}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2 }}>
              <Button disabled={readonly || index === 0} onPress={() => move(index, index - 1)}>
                {words.moveUp}
              </Button>
              <Button disabled={readonly || index === value.length - 1} onPress={() => move(index, index + 1)}>
                {words.moveDown}
              </Button>
              <Button variant="danger" disabled={readonly} onPress={() => onChange(value.filter((_entry, at) => at !== index))}>
                {words.removeEntry}
              </Button>
            </View>
          </View>
        ))}
        <Button disabled={readonly} onPress={() => onChange([...value, workflowArrayEntry(path, group, owner)])}>
          {formatMessage(words.add, { label })}
        </Button>
      </View>
    );
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return (
      <View style={{ gap: t.sp4 }}>
        {Object.entries(record).map(([key, entry]) => {
          const route = [...path, key];
          const options = workflowChoices(key, record, route);
          const fixed = readonly || ((key === 'id' || key === 'kind') && path.length === 0);
          if (options)
            return (
              <Select
                key={key}
                label={fieldName(route, fieldNames)}
                description={fixed && !readonly ? words.stableIdentity : undefined}
                items={options.map((option) => ({ id: option, label: choiceName(option, choiceNames) }))}
                selectedKey={String(entry)}
                isDisabled={fixed}
                onSelectionChange={(next) => onChange(workflowDiscriminator(record, key, next))}
              />
            );
          return (
            <PropertyFields
              key={key}
              {...child}
              value={entry}
              path={route}
              readonly={fixed}
              numeric={workflowNumeric(key, record)}
              onChange={(next) => {
                const changed: Record<string, unknown> = { ...record, [key]: next };
                if (key === 'required' && 'factPath' in record) {
                  if (next) changed.unknown = record.unknown ?? 'hold';
                  else delete changed.unknown;
                }
                onChange(changed);
              }}
            />
          );
        })}
      </View>
    );
  }
  const label = fieldName(path, fieldNames);
  if (typeof value === 'boolean')
    return (
      <Select
        label={label}
        items={[
          { id: 'true', label: words.yes },
          { id: 'false', label: words.no },
        ]}
        selectedKey={String(value)}
        isDisabled={readonly}
        onSelectionChange={(next) => onChange(next === 'true')}
      />
    );
  return <TextField label={label} value={value === null ? 'null' : String(value ?? '')} isDisabled={readonly} onChangeText={(next) => onChange(workflowScalar(next, numeric))} />;
}
