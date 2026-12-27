import type { DateFieldProps } from '@moabualruz/rice-ui-core/contracts';
import {
  asciiDigits,
  type DateParts,
  isLocalDate,
  localDateOfPicker,
  parseDateParts,
  pickerDateOf,
  splitLocalDate,
  todayOf,
  useFocusTarget,
} from '@moabualruz/rice-ui-core/fields';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Drawer } from '../overlays/Drawer.tsx';
import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel, hintOf } from './Chrome.tsx';
import { DoneAccessory, doneAccessoryId } from './DoneAccessory.tsx';

// DateField on native: a calendar button that opens the platform date picker (@react-native-community/datetimepicker,
// MIT, the version Expo SDK 57 bundles), and labelled year, month and day boxes for a keyboard and for screen reader
// users who prefer typing. The picker Date is only transport for calendar parts, fixed to UTC noon, so a device zone
// change cannot move the day. The boxes commit when focus leaves all three: a complete valid date, or "" when all are
// empty. As soon as an edit leaves no such date, the form gets "" instead of the date it had. On iOS the picker sits in a sheet with Done and a Cancel close button; on Android it is the system dialog.

type Part = keyof DateParts;
const PARTS: ReadonlyArray<{ part: Part; max: number }> = [
  { part: 'year', max: 4 },
  { part: 'month', max: 2 },
  { part: 'day', max: 2 },
];
const digits = (text: string) => asciiDigits(text).replace(/[^0-9]/g, '');

/** The parts of a picker that edits one calendar day; DateTimeField reuses it for the time. */
export function PickerSheet({
  open,
  title,
  mode,
  value,
  onDone,
  onDismiss,
  cancelLabel,
  doneLabel,
}: {
  open: boolean;
  title: string;
  mode: 'date' | 'time';
  value: Date;
  onDone: (date: Date) => void;
  onDismiss: () => void;
  cancelLabel: string;
  doneLabel: string;
}) {
  const t = useTheme();
  const [draft, setDraft] = useState(value);
  const seed = value.getTime();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the seed time stands for the Date, which is new on each render
  useEffect(() => setDraft(new Date(seed)), [seed, open]);
  const picker = (
    <DateTimePicker
      testID={`picker-${mode}`}
      value={draft}
      mode={mode}
      is24Hour
      timeZoneName="Etc/UTC"
      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      textColor={t.fg}
      accentColor={t.accent}
      onValueChange={(_, date) => {
        if (Platform.OS === 'android') {
          onDone(date);
          onDismiss();
        } else setDraft(date);
      }}
      onDismiss={onDismiss}
    />
  );
  if (Platform.OS === 'android') return open ? picker : null;
  return (
    <Drawer visible={open} title={title} closeLabel={cancelLabel} onClose={onDismiss}>
      {picker}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: t.sp4 }}>
        <Button
          variant="primary"
          testID="picker-done"
          onPress={() => {
            onDone(draft);
            onDismiss();
          }}
        >
          {doneLabel}
        </Button>
      </View>
    </Drawer>
  );
}

export function DateField(props: DateFieldProps) {
  return <DateEntry {...props} whilePartial="" />;
}

/** DateField with a word of its own for a partial entry, so that DateTimeField can tell it from an empty one. */
export function DateEntry({ whilePartial, ...props }: DateFieldProps & { whilePartial: string }) {
  const t = useTheme();
  const field = useLabels('field', props.labels);
  const l = useLabels('dateField', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [parts, setParts] = useState(() => splitLocalDate(props.value));
  const partsRef = useRef(parts);
  const [ownError, setOwnError] = useState<'incomplete' | 'invalid' | undefined>(undefined);
  const [focused, setFocused] = useState<Part | null>(null);
  const [open, setOpen] = useState(false);
  const inputs = useRef<Record<Part, TextInput | null>>({ year: null, month: null, day: null });
  useFocusTarget(props.focusId, () => inputs.current.year?.focus());
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inGroup = useRef(false);
  const locked = !!(props.isReadOnly || props.isDisabled);

  useEffect(() => {
    // Adopt an outside change (restore, server refresh) only when it differs from the entry.
    const next = splitLocalDate(props.value);
    const now = partsRef.current;
    if (next.year !== now.year || next.month !== now.month || next.day !== now.day) {
      if (props.value !== whilePartial || parseDateParts(now).kind === 'ok') {
        partsRef.current = next;
        setParts(next);
        setOwnError(undefined);
      }
    }
  }, [props.value, whilePartial]);
  useEffect(() => () => void (leaving.current && clearTimeout(leaving.current)), []);
  useEffect(() => {
    if (locked) setOpen(false);
  }, [locked]);

  const error = props.error || (ownError ? l[ownError] : undefined);
  useAnnounceError(error, field.errorPrefix);
  const shown = isLocalDate(props.value) ? props.value : '';
  const suffix = props.isReadOnly ? `, ${field.readOnly}` : '';
  const words = [props.description, props.isReadOnly ? props.readOnlyReason : undefined].filter(Boolean).join('. ') || undefined;
  const hint = hintOf(words, error, field.errorPrefix);

  // The boxes commit a tick after the blur, when the form may already hold another value than the render of the blur.
  const current = useRef(props.value);
  current.current = props.value;
  const report = (value: string) => {
    if (value !== current.current) props.onChange(value);
  };
  const commit = (next: DateParts) => {
    if (locked) return;
    const parsed = parseDateParts(next);
    if (parsed.kind === 'error') {
      setOwnError(parsed.code);
      return report(whilePartial);
    }
    setOwnError(undefined);
    report(parsed.kind === 'ok' ? parsed.value : '');
  };
  const leave = () => {
    if (leaving.current) clearTimeout(leaving.current);
    // Moving between the boxes can deliver the blur after the next box's focus; wait a tick before leaving the group.
    leaving.current = setTimeout(() => {
      leaving.current = null;
      if (PARTS.some(({ part }) => inputs.current[part]?.isFocused())) return;
      setFocused(null);
      commit(partsRef.current);
      if (inGroup.current) {
        inGroup.current = false;
        props.onFocusChange?.(false);
      }
    }, 0);
  };
  const fromPicker = (date: Date) => {
    if (locked) return;
    const value = localDateOfPicker(date);
    const next = splitLocalDate(value);
    partsRef.current = next;
    setParts(next);
    setOwnError(undefined);
    report(value);
  };
  const close = () => {
    setOpen(false);
    props.onFocusChange?.(false);
  };
  const box = (state: { on: boolean }) => ({
    minHeight: 44,
    paddingHorizontal: t.sp4,
    borderWidth: 2,
    borderRadius: t.rMd,
    borderStyle: props.isReadOnly ? ('dashed' as const) : ('solid' as const),
    borderColor: error ? t.danger : state.on ? t.focus : t.borderStrong,
    backgroundColor: props.isReadOnly ? t.surface : t.surfaceSunk,
    color: t.fg,
    fontSize: t.fs2,
    opacity: props.isDisabled ? 0.55 : 1,
  });

  return (
    <View style={{ direction, gap: t.sp2 }} testID={props.testID ?? 'date-field'}>
      <FieldLabel required={props.isRequired} requiredLabel={field.required}>
        {props.label}
      </FieldLabel>
      <Pressable
        role="button"
        accessibilityLabel={`${formatMessage(l.calendar, { label: props.label })}, ${shown || l.chooseDate}${suffix}`}
        accessibilityHint={hint}
        accessibilityState={{ disabled: !!props.isDisabled, expanded: open }}
        disabled={props.isDisabled}
        onPress={() => {
          if (locked) return;
          setOpen(true);
          props.onFocusChange?.(true);
        }}
        style={{ ...box({ on: open }), justifyContent: 'center' }}
        testID={props.testID ? `${props.testID}-calendar` : 'date-field-calendar'}
      >
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: shown ? t.fg : t.fg3, fontSize: t.fs2 }}>
          {shown || l.chooseDate}
        </Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: t.sp3 }}>
        {PARTS.map(({ part, max }, index) => {
          const accessory = doneAccessoryId(`rice-date-${id}-${part}`, 'number-pad', false, !locked);
          return (
            <View key={part} style={{ flex: part === 'year' ? 2 : 1, gap: t.sp1 }}>
              <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg3, fontSize: t.fs1 }}>
                {l[part]}
              </Text>
              <TextInput
                ref={(node) => {
                  inputs.current[part] = node;
                }}
                testID={`${props.testID ?? 'date-field'}-${part}`}
                accessibilityLabel={`${props.label}, ${l[part]}${props.isRequired ? `, ${field.required}` : ''}${suffix}`}
                accessibilityHint={hint}
                accessibilityState={{ disabled: !!props.isDisabled }}
                aria-invalid={error ? true : undefined}
                editable={!locked}
                showSoftInputOnFocus={!props.isReadOnly}
                value={parts[part]}
                keyboardType="number-pad"
                maxLength={max}
                placeholder={l[`${part}Placeholder`]}
                placeholderTextColor={t.fg3}
                inputAccessoryViewID={accessory}
                onFocus={() => {
                  if (leaving.current) clearTimeout(leaving.current);
                  setFocused(part);
                  if (!inGroup.current) {
                    inGroup.current = true;
                    props.onFocusChange?.(true);
                  }
                }}
                onBlur={leave}
                onChangeText={(text) => {
                  if (locked) return;
                  const next = { ...partsRef.current, [part]: digits(text) };
                  partsRef.current = next;
                  setParts(next);
                  setOwnError(undefined);
                  if (parseDateParts(next).kind === 'error') report(whilePartial);
                  const following = PARTS[index + 1];
                  if (next[part].length === max && following) inputs.current[following.part]?.focus();
                }}
                onSubmitEditing={() => {
                  const following = PARTS[index + 1];
                  if (following) inputs.current[following.part]?.focus();
                  else commit(partsRef.current);
                }}
                submitBehavior={index < PARTS.length - 1 ? 'submit' : 'blurAndSubmit'}
                style={box({ on: focused === part })}
              />
              <DoneAccessory nativeID={accessory} label={field.done} />
            </View>
          );
        })}
      </View>
      <PickerSheet
        open={open}
        title={formatMessage(l.chooseTitle, { label: props.label })}
        mode="date"
        value={pickerDateOf(props.value, todayOf())}
        onDone={fromPicker}
        onDismiss={close}
        cancelLabel={field.cancel}
        doneLabel={field.done}
      />
      <FieldDescription>{words}</FieldDescription>
      <FieldErrorText>{error}</FieldErrorText>
    </View>
  );
}
