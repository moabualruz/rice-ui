import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { ajvValidator } from '@moabualruz/rice-ui-core/ajv';
import { cfworkerValidator } from '@moabualruz/rice-ui-core/cfworker';
import { buildFields, type ConfigField, configStandardSchema, createDraftStore } from '@moabualruz/rice-ui-core/config';
import {
  Attribution,
  Button,
  Checkbox,
  ConfigForm,
  EvidencePanel,
  FreshnessBadge,
  IntegrationTile,
  MetricTile,
  Radio,
  RadioGroup,
  RatioBar,
  Select,
  Slider,
  StatusMatrix,
  Switch,
  TextField,
  useTheme,
  Wizard,
} from '@moabualruz/rice-ui-native';
import { useForm as useTanForm } from '@tanstack/react-form';
import { useRef, useState } from 'react';
import { Controller, useForm as useHookForm } from 'react-hook-form';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { effective, schema, steps, values } from './catalog/fixtures';

// The forms screen (ticket rice-ui-v1/15), selected with EXPO_PUBLIC_RICE_SCREEN=forms. Five views, one at a time so a
// Maestro flow stays simple: Probe (does ajv run on this JavaScript engine, and how do TanStack Form and React Hook Form
// behave with React Native inputs, shown as text), Controls (the native form controls), ConfigForm and Wizard (the
// golden CFG-0 fixture) and Status (the status and freshness vocabulary of ticket 19, on a fixed clock).

type View_ = 'probe' | 'controls' | 'config' | 'wizard' | 'status';
const VIEWS: [View_, string][] = [
  ['probe', 'Probe'],
  ['controls', 'Controls'],
  ['config', 'Config'],
  ['wizard', 'Setup wizard'],
  ['status', 'Status'],
];

function attempt(run: () => unknown): string {
  try {
    run();
    return 'ok';
  } catch (error) {
    return `failed (${error instanceof Error ? error.name : 'error'}: ${error instanceof Error ? error.message.slice(0, 60) : ''})`;
  }
}

function engines(): { ajv: string; cfworker: string; engine: string } {
  const sample = { type: 'object', properties: { a: { type: 'integer', minimum: 1 } } };
  const ajv = attempt(() => {
    const problems = ajvValidator(sample)({ a: 0 });
    if (problems[0]?.code !== 'schema-minimum') throw new Error('wrong result');
  });
  const cfworker = attempt(() => {
    const problems = cfworkerValidator(sample)({ a: 0 });
    if (problems[0]?.code !== 'schema-minimum') throw new Error('wrong result');
  });
  const hermes = (globalThis as { HermesInternal?: unknown }).HermesInternal !== undefined;
  return { ajv, cfworker, engine: hermes ? 'Hermes' : 'not Hermes' };
}

function TanProbe() {
  const t = useTheme();
  const renders = useRef(0);
  renders.current += 1;
  const fields: ConfigField[] = buildFields({ product: 'p', configSchemaVersion: '1.0.0', keys: [{ key: 'name', type: 'string', secret: false }] });
  const form = useTanForm({ defaultValues: { name: '' }, validators: { onChange: configStandardSchema(fields) as never } });
  const [text, setText] = useState('');
  return (
    <View style={{ gap: t.sp3 }}>
      <Text accessibilityLabel="TanStack Form field" style={{ color: t.fg }}>
        TanStack Form
      </Text>
      <form.Field name="name">
        {(field) => (
          <TextInput
            accessibilityLabel="TanStack name"
            value={field.state.value}
            onChangeText={(v) => {
              field.handleChange(v);
              setText(v);
            }}
            style={{ borderWidth: 1, borderColor: t.borderStrong, color: t.fg, minHeight: 44, paddingHorizontal: 8 }}
          />
        )}
      </form.Field>
      <Text testID="probe-tanstack" style={{ color: t.fg }}>{`tanstack value: ${text} renders: ${renders.current}`}</Text>
    </View>
  );
}

function HookProbe() {
  const t = useTheme();
  const renders = useRef(0);
  renders.current += 1;
  const fields: ConfigField[] = buildFields({ product: 'p', configSchemaVersion: '1.0.0', keys: [{ key: 'name', type: 'string', secret: false }] });
  const { control, watch } = useHookForm<{ name: string }>({
    defaultValues: { name: '' },
    resolver: standardSchemaResolver(configStandardSchema(fields) as never),
    mode: 'onChange',
  });
  const name = watch('name');
  return (
    <View style={{ gap: t.sp3 }}>
      <Text style={{ color: t.fg }}>React Hook Form</Text>
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextInput
            accessibilityLabel="Hook form name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            style={{ borderWidth: 1, borderColor: t.borderStrong, color: t.fg, minHeight: 44, paddingHorizontal: 8 }}
          />
        )}
      />
      <Text testID="probe-rhf" style={{ color: t.fg }}>{`rhf value: ${name} renders: ${renders.current}`}</Text>
    </View>
  );
}

function Probe() {
  const t = useTheme();
  const [result] = useState(engines);
  return (
    <View style={{ gap: t.sp5 }}>
      <Text style={{ color: t.fg }} testID="probe-engine">{`engine: ${result.engine}`}</Text>
      <Text style={{ color: t.fg }} testID="probe-ajv">{`ajv: ${result.ajv}`}</Text>
      <Text style={{ color: t.fg }} testID="probe-cfworker">{`cfworker: ${result.cfworker}`}</Text>
      <TanProbe />
      <HookProbe />
    </View>
  );
}

function Controls() {
  const t = useTheme();
  const [name, setName] = useState('');
  const [format, setFormat] = useState<string | null>(null);
  const [tls, setTls] = useState(false);
  const [summary, setSummary] = useState(false);
  const [profile, setProfile] = useState<string | undefined>('team');
  const [days, setDays] = useState(90);
  const error = name !== '' && name.length < 2 ? 'Use at least 2 characters.' : undefined;
  return (
    <View style={{ gap: t.sp6 }}>
      <TextField testID="display-name" label="Display name" description="Shown next to your work." error={error} value={name} onChangeText={setName} isRequired />
      <Select
        label="Report format"
        selectedKey={format}
        onSelectionChange={setFormat}
        items={[
          { id: 'json', label: 'JSON' },
          { id: 'html', label: 'HTML' },
          { id: 'pdf', label: 'PDF', isDisabled: true },
        ]}
      />
      <Switch label="Require TLS" value={tls} onValueChange={setTls} />
      <Checkbox label="Send me a summary" isSelected={summary} onChange={setSummary} />
      <RadioGroup label="Profile" value={profile} onValueChange={setProfile}>
        <Radio label="Local" value="local" />
        <Radio label="Team" value="team" />
      </RadioGroup>
      <Slider label="Retention (days)" value={days} onValueChange={(v) => setDays(Math.round(v))} minimumValue={1} maximumValue={365} format={(v) => `${Math.round(v)} days`} />
      <Text
        style={{ color: t.fg }}
        testID="controls-state"
      >{`state: name=${name} format=${format ?? 'none'} tls=${tls ? 'on' : 'off'} summary=${summary ? 'yes' : 'no'} profile=${profile ?? 'none'}`}</Text>
    </View>
  );
}

// The status vocabulary of ticket rice-ui-v1/19 on a fixed clock, so the words a screen reader speaks are the same on every run.
const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const freshAt = (ago: number | null) => ({ now: NOW, budgetMs: 5 * MIN, observedAt: ago === null ? null : NOW - ago });

function StatusView() {
  const t = useTheme();
  return (
    <View style={{ gap: t.sp6 }}>
      <FreshnessBadge {...freshAt(2 * MIN)} />
      <FreshnessBadge {...freshAt(3 * 3_600_000)} />
      <FreshnessBadge {...freshAt(null)} />
      <FreshnessBadge {...freshAt(MIN)} state="partial" />
      <MetricTile label="Runners online" value={7} denominator={10} unknown={2} freshness={freshAt(MIN)} />
      <MetricTile label="Failed jobs" value={0} state="unavailable" freshness={freshAt(MIN)} />
      <RatioBar label="Checks passed" ratio={{ numerator: 5, denominator: 10, unknown: 3 }} />
      <StatusMatrix
        accessibilityLabel="Change status"
        items={[
          { id: 'forge', label: 'Forge approval', tone: 'success', word: 'Approved' },
          { id: 'policy', label: 'Policy result', tone: 'danger', word: 'Failed' },
          { id: 'coverage', label: 'Coverage', tone: 'partial', word: 'Partial' },
        ]}
      />
      <Attribution owner={{ name: 'Mo', kind: 'human' }} delegate={undefined} />
      <EvidencePanel read={[{ id: 'r1', label: 'Build log' }]} reliedOn={[{ id: 'x', label: 'Signed attestation' }]} />
      <IntegrationTile product="Gateway" version="1.4.2" scope="read: work" permissionEpoch={12} pendingDeliveries={null} freshness={freshAt(MIN)} />
    </View>
  );
}

const validator = (() => {
  try {
    return ajvValidator(values);
  } catch {
    return cfworkerValidator(values);
  }
})();

export function FormsScreen() {
  const t = useTheme();
  const [view, setView] = useState<View_>('probe');
  const [finished, setFinished] = useState<string>('not finished');
  const [draft] = useState(() => createDraftStore('forms-screen-draft'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ padding: t.sp6, gap: t.sp4 }}>
        <Pressable accessible={false} onPress={() => Keyboard.dismiss()}>
          <Text role="heading" style={{ color: t.fg, fontSize: t.fs5, fontWeight: '700' }}>
            Rice UI forms
          </Text>
        </Pressable>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
          {VIEWS.map(([id, label]) => (
            <Button key={id} variant={id === view ? 'primary' : 'default'} onPress={() => setView(id)}>
              {label}
            </Button>
          ))}
        </View>
      </View>
      {view === 'probe' && (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: t.sp6, gap: t.sp6 }}>
          <Probe />
        </ScrollView>
      )}
      {view === 'controls' && (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: t.sp6, gap: t.sp6 }}>
          <Controls />
        </ScrollView>
      )}
      {view === 'status' && (
        <ScrollView contentContainerStyle={{ padding: t.sp6, gap: t.sp6 }}>
          <StatusView />
        </ScrollView>
      )}
      {view === 'config' && <ConfigForm accessibilityLabel="Review configuration" schema={schema} valuesSchema={values} effective={effective} validator={validator} />}
      {view === 'wizard' && (
        <View style={{ flex: 1 }}>
          <Wizard
            accessibilityLabel="Setup"
            schema={schema}
            valuesSchema={values}
            effective={effective}
            steps={steps}
            validator={validator}
            draft={draft}
            onFinish={(typed, changes) => setFinished(`finished: ${changes.length} changes, retention ${String(typed['retention.reportsDays'])}`)}
          />
          <Text style={{ color: t.fg, paddingHorizontal: t.sp6, paddingBottom: t.sp4 }} testID="wizard-result">
            {finished}
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}
