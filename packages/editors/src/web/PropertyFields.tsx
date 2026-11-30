import type { WorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage } from '@moabualruz/rice-ui-core/i18n';
import { choiceName, fieldName, workflowArrayEntry, workflowChoices, workflowDiscriminator, workflowNumeric, workflowScalar } from '@moabualruz/rice-ui-editors';
import { ActionButton, Select, TextField } from '@moabualruz/rice-ui-web';
import * as stylex from '@stylexjs/stylex';
import type { NameMap } from '../workflow/names.js';
import { a } from './styles.js';

export type PropertyFieldsProps = {
  /** Stable prefix of the field ids (model id and element id). */
  entity: string;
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

const fieldId = (entity: string, path: readonly (string | number)[]) => `${entity}:${path.join('.') || 'value'}`;

/** Every canonical scalar, list and object of a construct stays reachable as a labelled field. Ids and kinds are fixed. */
export function PropertyFields(props: PropertyFieldsProps) {
  const { entity, value, onChange, path = [], group = 'node', owner = value, readonly = false, numeric = false, words, fieldNames, choiceNames } = props;
  const child = { entity, group, owner, words, fieldNames, choiceNames };
  if (Array.isArray(value)) {
    const label = fieldName(path, fieldNames);
    const move = (from: number, to: number) => {
      const list = [...value];
      [list[from], list[to]] = [list[to], list[from]];
      onChange(list);
    };
    return (
      <fieldset {...stylex.props(a.entry)} data-testid={`fields-${fieldId(entity, path)}`}>
        <legend {...stylex.props(a.minor)}>{label}</legend>
        {value.map((entry, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: list entries are positional; their position is their identity here
          <div key={index} {...stylex.props(a.stack)}>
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
            <div {...stylex.props(a.actions)}>
              <ActionButton small isDisabled={readonly || index === 0} onPress={() => move(index, index - 1)}>
                {words.moveUp}
              </ActionButton>
              <ActionButton small isDisabled={readonly || index === value.length - 1} onPress={() => move(index, index + 1)}>
                {words.moveDown}
              </ActionButton>
              <ActionButton small variant="danger" isDisabled={readonly} onPress={() => onChange(value.filter((_entry, at) => at !== index))}>
                {words.removeEntry}
              </ActionButton>
            </div>
          </div>
        ))}
        <ActionButton small isDisabled={readonly} onPress={() => onChange([...value, workflowArrayEntry(path, group, owner)])}>
          {formatMessage(words.add, { label })}
        </ActionButton>
      </fieldset>
    );
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return (
      <div {...stylex.props(a.stack)}>
        {Object.entries(record).map(([key, entry]) => {
          const route = [...path, key];
          const options = workflowChoices(key, record, route);
          const fixed = readonly || ((key === 'id' || key === 'kind') && path.length === 0);
          if (options)
            return (
              <Select
                key={key}
                id={fieldId(entity, route)}
                label={fieldName(route, fieldNames)}
                description={fixed && !readonly ? words.stableIdentity : undefined}
                items={options.map((option) => ({ id: option, label: choiceName(option, choiceNames) }))}
                selectedKey={String(entry)}
                isDisabled={fixed}
                onSelectionChange={(next) => onChange(workflowDiscriminator(record, key, String(next)))}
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
      </div>
    );
  }
  const label = fieldName(path, fieldNames);
  if (typeof value === 'boolean')
    return (
      <Select
        id={fieldId(entity, path)}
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
  return (
    <TextField
      focusId={fieldId(entity, path)}
      label={label}
      value={value === null ? 'null' : String(value ?? '')}
      isReadOnly={readonly}
      onChange={(next) => onChange(workflowScalar(next, numeric))}
    />
  );
}
