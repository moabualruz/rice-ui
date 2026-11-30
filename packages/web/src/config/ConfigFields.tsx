import {
  type ConfigField,
  type ConfigFormApi,
  type ConfigLabels,
  type ConfigProblem,
  displayValue,
  editEffect,
  type LayerName,
  type LayerResolution,
  layerWord,
  secretRefText,
} from '@moabualruz/rice-ui-core/config';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';
import { Button as AriaButton, Disclosure, DisclosurePanel, Heading } from 'react-aria-components';
import { Select, Switch, TextArea, TextField } from '../forms';
import { Badge } from '../ui/kit';
import { SecretField } from './SecretField';
import { c } from './styles';

// ConfigFields renders the fields of a configuration as controls chosen by the key type, each with the layer its value
// comes from, a lock or an override note, its problems and a read-only explain panel. It holds no state: the form or the
// wizard that owns the values passes its api.

export type ConfigFieldsProps = {
  fields: readonly ConfigField[];
  api: Pick<ConfigFormApi, 'values' | 'set' | 'problemsFor'>;
  labels: ConfigLabels;
  editLayer: LayerName;
  layers?: readonly LayerResolution[];
};

const messageOf = (problems: ConfigProblem[]): string | undefined => {
  const errors = problems.filter((p) => p.severity === 'error');
  return (errors.length > 0 ? errors : problems).map((p) => p.message).join(' ') || undefined;
};

function Explain({ field, labels, resolution }: { field: ConfigField; labels: ConfigLabels; resolution?: LayerResolution }) {
  const effective = field.effective;
  if (!effective && !resolution) return null;
  return (
    <Disclosure {...stylex.props(c.explain)}>
      <Heading level={4} {...stylex.props(c.heading)}>
        <AriaButton slot="trigger" className={({ isFocusVisible }) => stylex.props(c.explainTrigger, isFocusVisible && c.explainFocused).className ?? ''}>
          {labels.explain}
          <span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
            {`: ${field.label}`}
          </span>
        </AriaButton>
      </Heading>
      <DisclosurePanel>
        <dl {...stylex.props(c.explainPanel)}>
          {effective && (
            <>
              <dt>{labels.explainWinner(layerWord(labels, effective.sourceLayer))}</dt>
              <dd {...stylex.props(c.mono)}>{field.secret ? (secretRefText(effective.value) ?? labels.noValue) : displayValue(effective.value, labels.noValue)}</dd>
              <dt>{labels.defaultValue('')}</dt>
              <dd {...stylex.props(c.mono)}>{field.secret ? (secretRefText(effective.default) ?? labels.noValue) : displayValue(effective.default, labels.noValue)}</dd>
            </>
          )}
          <dt>{labels.explainCandidates}</dt>
          <dd>
            {resolution && resolution.candidates.length > 0 ? (
              <ol {...stylex.props(c.candidates)}>
                {resolution.candidates.map((candidate) => (
                  <li key={candidate.layer}>
                    {layerWord(labels, candidate.layer)}
                    {': '}
                    <span {...stylex.props(c.mono)}>{field.secret ? (secretRefText(candidate.value) ?? labels.noValue) : displayValue(candidate.value, labels.noValue)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              labels.explainNone
            )}
          </dd>
        </dl>
      </DisclosurePanel>
    </Disclosure>
  );
}

function FieldControl({ field, api, labels, error }: { field: ConfigField; api: ConfigFieldsProps['api']; labels: ConfigLabels; error?: string }) {
  const value = api.values[field.key];
  const text = typeof value === 'string' ? value : value === undefined || value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const common = { label: field.label, description: field.description, isDisabled: field.locked, isInvalid: error !== undefined, errorMessage: error };
  const textual = { label: field.label, description: field.description, isDisabled: field.locked, error };
  if (field.secret) return <SecretField {...textual} description={field.description ?? labels.secretHint} value={text} onChange={(v) => api.set(field.key, v)} />;
  if (field.type === 'boolean') {
    return (
      <Switch isDisabled={field.locked} isSelected={value === true || value === 'true'} onChange={(on) => api.set(field.key, on)}>
        {field.label}
      </Switch>
    );
  }
  if (field.enum && field.enum.length > 0) {
    return (
      <Select
        {...common}
        items={field.enum.map((v) => ({ id: String(v), label: String(v) }))}
        selectedKey={text === '' ? null : text}
        onSelectionChange={(key) => api.set(field.key, key === null ? '' : String(key))}
      />
    );
  }
  if (field.type === 'array' || field.type === 'object') return <TextArea {...textual} rows={4} value={text} onChange={(v) => api.set(field.key, v)} />;
  return <TextField {...textual} inputMode={field.type === 'integer' || field.type === 'number' ? 'numeric' : undefined} value={text} onChange={(v) => api.set(field.key, v)} />;
}

export function ConfigFields({ fields, api, labels, editLayer, layers = [] }: ConfigFieldsProps) {
  const uid = useId();
  const groups = new Map<string, ConfigField[]>();
  for (const f of fields) groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
  return (
    <>
      {[...groups.entries()].map(([group, items]) => (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout; a group is not a landmark, so it never collides with a step region of the same name
        <div key={group || 'general'} role="group" aria-labelledby={group ? `${uid}-${group}` : undefined} {...stylex.props(c.group)}>
          {group && (
            <h3 id={`${uid}-${group}`} {...stylex.props(c.groupTitle)}>
              {group}
            </h3>
          )}
          {items.map((field) => {
            const effect = editEffect(field, editLayer);
            const layer = field.effective?.sourceLayer;
            const error = messageOf(api.problemsFor(field.key));
            return (
              <div key={field.key} data-field={field.key} {...stylex.props(c.field)}>
                <FieldControl field={field} api={api} labels={labels} error={error} />
                <div {...stylex.props(c.meta)}>
                  {layer && <span>{labels.source(layerWord(labels, layer))}</span>}
                  {effect === 'locked' && layer && <Badge tone="info">{labels.locked(layerWord(labels, layer))}</Badge>}
                  {effect === 'overridden' && layer && <Badge tone="warn">{labels.overridden(layerWord(labels, layer))}</Badge>}
                </div>
                <Explain field={field} labels={labels} resolution={layers.find((r) => r.key === field.key)} />
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
