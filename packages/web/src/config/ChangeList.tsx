import { type ConfigLabels, displayValue, type PlannedChange } from '@moabualruz/rice-ui-core/config';
import * as stylex from '@stylexjs/stylex';
import { Badge } from '../ui/kit';
import { c } from './styles';

// ChangeList lists the pending changes as the plan contract does: added, changed or removed, with the value before and
// after. A secret change shows the reference only (a redacted record), never a value.
function refOf(value: unknown): unknown {
  return typeof value === 'object' && value !== null && 'ref' in value ? (value as { ref: unknown }).ref : value;
}

export function ChangeList({ changes, labels }: { changes: PlannedChange[]; labels: ConfigLabels }) {
  if (changes.length === 0) return <p {...stylex.props(c.explain)}>{labels.noChanges}</p>;
  const kind = { added: labels.changeAdded, changed: labels.changeChanged, removed: labels.changeRemoved };
  return (
    <ul aria-label={labels.pendingChanges(changes.length)} {...stylex.props(c.changes)}>
      {changes.map((change) => (
        <li key={change.key} {...stylex.props(c.change)}>
          <Badge tone={change.kind === 'removed' ? 'danger' : change.kind === 'added' ? 'success' : 'info'}>{kind[change.kind]}</Badge>{' '}
          <span {...stylex.props(c.mono)}>{change.key}</span>{' '}
          {change.kind !== 'added' && <span {...stylex.props(c.mono)}>{displayValue(refOf(change.before), labels.noValue)}</span>}{' '}
          {change.kind === 'changed' && (
            <span aria-hidden="true" {...stylex.props(c.arrow)}>
              {'\u2192'}
            </span>
          )}{' '}
          {change.kind !== 'removed' && <span {...stylex.props(c.mono)}>{displayValue(refOf(change.after), labels.noValue)}</span>}
          {change.secret && <span {...stylex.props(c.arrow)}> ({labels.secretRedacted})</span>}
        </li>
      ))}
    </ul>
  );
}
