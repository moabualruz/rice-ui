import type { DateTimeFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { committedDateTime, type DateTimeDraft, INCOMPLETE_DATE, isWallTime, pickerDateOf, resolveDateTime, todayOf } from '@moabualruz/rice-ui-core/fields';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel, hintOf } from './Chrome.tsx';
import { DateEntry, PickerSheet } from './DateField.tsx';
import { Select } from './Select.tsx';

// DateTimeField on native: the kit DateField for the day, a time button that opens the platform time picker (24-hour,
// in a fixed transport zone so the device zone never moves it), the kit Select for the IANA zone and, at a daylight
// saving transition, a second Select that asks for the earlier or the later instant. Every edit reaches onChange, with
// INCOMPLETE_DATE for a day typed in part, which resolves as incomplete and never as empty; onCommit
// receives an instant only when the draft is complete and decided, and null when the field is cleared.

const pad = (value: number) => String(value).padStart(2, '0');

export function DateTimeField(props: DateTimeFieldProps) {
  const t = useTheme();
  const field = useLabels('field', props.labels);
  const l = useLabels('dateTimeField', props.labels);
  const direction = useI18n().direction ?? 'inherit';
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const locked = !!(props.isReadOnly || props.isDisabled);
  const resolution = resolveDateTime(props.value);
  const named = (template: string) => formatMessage(template, { label: props.label });
  const ownError = resolution.kind === 'error' ? { incomplete: l.incomplete, zone: l.zoneInvalid, unavailable: l.unavailable }[resolution.code] : undefined;
  // Nobody is told that a day is incomplete while still typing it.
  const error = props.error || (typing && props.value.localDate === INCOMPLETE_DATE ? undefined : ownError);
  useAnnounceError(error, field.errorPrefix);
  const suffix = props.isReadOnly ? `, ${field.readOnly}` : '';
  const emit = (next: DateTimeDraft) => {
    if (locked) return;
    props.onChange(next);
    const value = committedDateTime(resolveDateTime(next));
    if (value !== undefined) props.onCommit?.(value);
  };
  const timeSeed = () => {
    const seed = pickerDateOf(props.value.localDate, todayOf());
    const [hour, minute] = isWallTime(props.value.localTime) ? props.value.localTime.split(':').map(Number) : [12, 0];
    seed.setUTCHours(hour ?? 12, minute ?? 0, 0, 0);
    return seed;
  };
  const time = props.value.localTime || l.chooseTime;
  return (
    <View style={{ direction, gap: t.sp4 }} testID={props.testID ?? 'date-time-field'}>
      <DateEntry
        whilePartial={INCOMPLETE_DATE}
        label={named(l.date)}
        value={props.value.localDate}
        isRequired={props.isRequired}
        isDisabled={props.isDisabled}
        isReadOnly={props.isReadOnly}
        readOnlyReason={props.readOnlyReason}
        onFocusChange={(next) => {
          setTyping(next);
          props.onFocusChange?.(next);
        }}
        labels={props.labels}
        focusId={props.focusId}
        testID={props.testID ? `${props.testID}-date` : undefined}
        onChange={(localDate) => emit({ localDate, localTime: props.value.localTime, zone: props.value.zone })}
      />
      <View style={{ gap: t.sp2 }}>
        <FieldLabel required={props.isRequired} requiredLabel={field.required}>
          {named(l.time)}
        </FieldLabel>
        <Pressable
          role="button"
          accessibilityLabel={`${named(l.time)}, ${time}${suffix}`}
          accessibilityHint={hintOf(props.description, error, field.errorPrefix)}
          accessibilityState={{ disabled: !!props.isDisabled, expanded: open }}
          disabled={props.isDisabled}
          onPress={() => {
            if (locked) return;
            setOpen(true);
            props.onFocusChange?.(true);
          }}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            paddingHorizontal: t.sp5,
            borderWidth: 2,
            borderRadius: t.rMd,
            borderStyle: props.isReadOnly ? 'dashed' : 'solid',
            borderColor: error ? t.danger : t.borderStrong,
            backgroundColor: props.isReadOnly ? t.surface : t.surfaceSunk,
            opacity: props.isDisabled ? 0.55 : 1,
          }}
          testID={`${props.testID ?? 'date-time-field'}-time`}
        >
          <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: props.value.localTime ? t.fg : t.fg3, fontSize: t.fs2 }}>
            {time}
          </Text>
        </Pressable>
      </View>
      <PickerSheet
        open={open}
        title={named(l.chooseTimeTitle)}
        mode="time"
        value={timeSeed()}
        onDone={(date) => emit({ localDate: props.value.localDate, localTime: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`, zone: props.value.zone })}
        onDismiss={() => {
          setOpen(false);
          props.onFocusChange?.(false);
        }}
        cancelLabel={field.cancel}
        doneLabel={field.done}
      />
      <Select
        label={named(l.zone)}
        items={[...props.zones]}
        selectedKey={props.value.zone || null}
        isDisabled={locked}
        onSelectionChange={(zone) => emit({ localDate: props.value.localDate, localTime: props.value.localTime, zone })}
      />
      {resolution.kind === 'choice' ? (
        <Select
          label={named(l.clockChange)}
          description={resolution.reason === 'gap' ? l.gap : l.overlap}
          placeholder={l.chooseValidTime}
          items={resolution.options.map((o) => ({ id: o.choice, label: formatMessage(l.option, { date: o.localDate, time: o.localTime, offset: o.offset }) }))}
          selectedKey={props.value.disambiguation ?? null}
          isDisabled={locked}
          onSelectionChange={(choice) => {
            if (choice === 'earlier' || choice === 'later') emit({ ...props.value, disambiguation: choice });
          }}
        />
      ) : null}
      {!locked && (props.value.localDate || props.value.localTime) ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Button
            variant="ghost"
            onPress={() => {
              props.onChange({ localDate: '', localTime: '', zone: props.value.zone });
              props.onCommit?.(null);
            }}
          >
            {named(l.clear)}
          </Button>
        </View>
      ) : null}
      <FieldDescription>{props.description}</FieldDescription>
      <FieldErrorText>{error}</FieldErrorText>
    </View>
  );
}
