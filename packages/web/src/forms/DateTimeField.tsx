import { type CalendarDateTime, parseDateTime } from '@internationalized/date';
import type { DateTimeFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { committedDateTime, type DateTimeDraft, resolveDateTime, useFocusTarget } from '@moabualruz/rice-ui-core/fields';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import * as stylex from '@stylexjs/stylex';
import { useId, useRef } from 'react';
import { DateField as AriaDateField, DateInput, DateSegment } from 'react-aria-components';

import { ActionButton } from '../aria/ActionButton';
import { FieldError, Label, Words } from './Chrome';
import { dateGroupClass, dateSegmentClass } from './DateField';
import { Select } from './Select';
import { f } from './styles';

// DateTimeField on web: locale-ordered date and minute segments (React Aria) for the wall clock, the shared Select for
// the zone, and, at a daylight saving transition, a second Select that asks for the earlier or the later instant. React
// Aria never applies its own transition choice: the draft is resolved by the core model with the explicit zone, and
// onCommit receives an instant only when it is complete and decided (on blur of the wall clock, or on a zone or
// transition choice).

const wallOf = (draft: DateTimeDraft): CalendarDateTime | null => {
  try {
    return draft.localDate && draft.localTime ? parseDateTime(`${draft.localDate}T${draft.localTime}:00`) : null;
  } catch {
    return null;
  }
};
const pad = (value: number) => String(value).padStart(2, '0');

export function DateTimeField(props: DateTimeFieldProps) {
  const field = useLabels('field', props.labels);
  const l = useLabels('dateTimeField', props.labels);
  const words = { id: useId(), description: props.description, reason: props.isReadOnly ? props.readOnlyReason : undefined };
  const group = useRef<HTMLDivElement>(null);
  useFocusTarget(props.focusId, () => group.current?.querySelector<HTMLElement>('[role="spinbutton"]')?.focus());
  const draft = useRef(props.value);
  draft.current = props.value;
  const locked = props.isReadOnly || props.isDisabled;
  const resolution = resolveDateTime(props.value);
  const named = (template: string) => formatMessage(template, { label: props.label });
  const ownError = resolution.kind === 'error' ? { incomplete: l.incomplete, zone: l.zoneInvalid, unavailable: l.unavailable }[resolution.code] : undefined;
  const error = props.error || ownError;
  const emit = (next: DateTimeDraft) => {
    draft.current = next;
    props.onChange(next);
    const value = committedDateTime(resolveDateTime(next));
    if (value !== undefined) props.onCommit?.(value);
  };
  return (
    <div {...stylex.props(f.stack)} data-testid={props.testID}>
      <AriaDateField
        value={wallOf(props.value)}
        granularity="minute"
        hourCycle={24}
        isInvalid={error ? true : undefined}
        isReadOnly={props.isReadOnly}
        isDisabled={props.isDisabled}
        isRequired={props.isRequired}
        validationBehavior="aria"
        aria-describedby={words.description || words.reason ? words.id : undefined}
        onFocusChange={(focused) => {
          if (!focused && !locked) {
            const value = committedDateTime(resolveDateTime(draft.current));
            if (value !== undefined) props.onCommit?.(value);
          }
          props.onFocusChange?.(focused);
        }}
        onChange={(next) => {
          if (locked) return;
          // A wall-time edit drops an earlier transition choice.
          const value: DateTimeDraft = {
            localDate: next ? `${String(next.year).padStart(4, '0')}-${pad(next.month)}-${pad(next.day)}` : '',
            localTime: next ? `${pad(next.hour)}:${pad(next.minute)}` : '',
            zone: props.value.zone,
          };
          draft.current = value;
          props.onChange(value);
        }}
        className={stylex.props(f.field).className ?? ''}
      >
        <Label required={props.isRequired} requiredLabel={field.required}>
          {props.label}
        </Label>
        <DateInput ref={group} data-testid={props.testID ? `${props.testID}-wall` : undefined} className={dateGroupClass(props.isReadOnly)}>
          {(segment) => <DateSegment segment={segment} className={dateSegmentClass} />}
        </DateInput>
        <Words {...words} />
        <FieldError>{error}</FieldError>
      </AriaDateField>
      <Select
        label={named(l.zone)}
        items={[...props.zones]}
        selectedKey={props.value.zone || null}
        isDisabled={locked}
        onSelectionChange={(zone) => {
          if (locked || zone === null) return;
          emit({ localDate: props.value.localDate, localTime: props.value.localTime, zone: String(zone) });
        }}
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
            if (locked || (choice !== 'earlier' && choice !== 'later')) return;
            emit({ ...props.value, disambiguation: choice });
          }}
        />
      ) : null}
      {!locked && (props.value.localDate || props.value.localTime) ? (
        <div>
          <ActionButton
            variant="ghost"
            small
            onPress={() => {
              draft.current = { localDate: '', localTime: '', zone: props.value.zone };
              props.onChange(draft.current);
              props.onCommit?.(null);
            }}
          >
            {named(l.clear)}
          </ActionButton>
        </div>
      ) : null}
    </div>
  );
}
