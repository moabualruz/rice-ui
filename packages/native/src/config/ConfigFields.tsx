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
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Select } from '../forms/Select.tsx';
import { Switch } from '../forms/Switch.tsx';
import { TextField } from '../forms/TextField.tsx';
import { Badge } from '../status/Badge.tsx';
import { useTheme } from '../theme.tsx';
import { SecretField } from './SecretField.tsx';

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
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const effective = field.effective;
  if (!effective && !resolution) return null;
  const show = (v: unknown) => (field.secret ? (secretRefText(v) ?? labels.noValue) : displayValue(v, labels.noValue));
  return (
    <View style={{ gap: t.sp2 }}>
      <Pressable
        role="button"
        accessibilityLabel={`${labels.explain}: ${field.label}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 44, justifyContent: 'center' }}
        testID={`explain-${field.key}`}
      >
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.accentText, fontSize: t.fs1 }}>
          {open ? '▾' : '▸'} {labels.explain}
        </Text>
      </Pressable>
      {open && (
        <View style={{ gap: t.sp2, padding: t.sp4, borderRadius: t.rMd, backgroundColor: t.surfaceSunk }} testID={`explain-panel-${field.key}`}>
          {effective && (
            <>
              <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{labels.explainWinner(layerWord(labels, effective.sourceLayer))}</Text>
              <Text style={{ color: t.fg, fontSize: t.fs1 }}>{show(effective.value)}</Text>
              <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{labels.defaultValue(show(effective.default))}</Text>
            </>
          )}
          <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{resolution && resolution.candidates.length > 0 ? labels.explainCandidates : labels.explainNone}</Text>
          {resolution?.candidates.map((candidate) => (
            <Text key={candidate.layer} style={{ color: t.fg, fontSize: t.fs1 }}>{`${layerWord(labels, candidate.layer)}: ${show(candidate.value)}`}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

function FieldControl({ field, api, labels, error }: { field: ConfigField; api: ConfigFieldsProps['api']; labels: ConfigLabels; error?: string }) {
  const value = api.values[field.key];
  const text = typeof value === 'string' ? value : value === undefined || value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const common = { label: field.label, description: field.description, error, isDisabled: field.locked, testID: `input-${field.key}` };
  if (field.secret) return <SecretField {...common} description={field.description ?? labels.secretHint} value={text} onChangeText={(v) => api.set(field.key, v)} />;
  if (field.type === 'boolean')
    return <Switch label={field.label} value={value === true || value === 'true'} onValueChange={(on) => api.set(field.key, on)} isDisabled={field.locked} />;
  if (field.enum && field.enum.length > 0) {
    return (
      <Select
        {...common}
        items={field.enum.map((v) => ({ id: String(v), label: String(v) }))}
        selectedKey={text === '' ? null : text}
        onSelectionChange={(key) => api.set(field.key, key)}
      />
    );
  }
  if (field.type === 'array' || field.type === 'object')
    return <TextField {...common} multiline value={text} onChangeText={(v) => api.set(field.key, v)} autoCapitalize="none" autoCorrect={false} />;
  return (
    <TextField
      {...common}
      value={text}
      onChangeText={(v) => api.set(field.key, v)}
      keyboardType={field.type === 'integer' || field.type === 'number' ? 'numeric' : 'default'}
      autoCapitalize="none"
      autoCorrect={false}
    />
  );
}

export function ConfigFields({ fields, api, labels, editLayer, layers = [] }: ConfigFieldsProps) {
  const t = useTheme();
  const groups = new Map<string, ConfigField[]>();
  for (const f of fields) groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
  return (
    <>
      {[...groups.entries()].map(([group, items]) => (
        <View key={group || 'general'} style={{ gap: t.sp6 }}>
          {group ? (
            <Text accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs3, fontWeight: '700' }}>
              {group}
            </Text>
          ) : null}
          {items.map((field) => {
            const effect = editEffect(field, editLayer);
            const layer = field.effective?.sourceLayer;
            const error = messageOf(api.problemsFor(field.key));
            return (
              <View key={field.key} style={{ gap: t.sp3 }} testID={`field-${field.key}`}>
                <FieldControl field={field} api={api} labels={labels} error={error} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.sp3 }}>
                  {layer && <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{labels.source(layerWord(labels, layer))}</Text>}
                  {effect === 'locked' && layer && <Badge tone="info">{labels.locked(layerWord(labels, layer))}</Badge>}
                  {effect === 'overridden' && layer && <Badge tone="warn">{labels.overridden(layerWord(labels, layer))}</Badge>}
                </View>
                <Explain field={field} labels={labels} resolution={layers.find((r) => r.key === field.key)} />
              </View>
            );
          })}
        </View>
      ))}
    </>
  );
}
