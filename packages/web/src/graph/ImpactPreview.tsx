import {
  adviceText,
  canConfirmImpact,
  defaultImpactLabels,
  type ImpactAdvice,
  type ImpactBlocker,
  type ImpactCategory,
  type ImpactLabels,
  neutralize,
  summarizeImpact,
} from '@moabualruz/rice-ui-core/graph';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useId, useMemo, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { Checkbox } from '../forms/Checkbox';
import { TextField } from '../forms/TextField';
import { Badge } from '../ui/kit';

// ImpactPreview shows what a change would touch before it happens (ticket rice-ui-v1/22): counts per category, what blocks it,
// and a confirm gate. It is used for source deletion propagation (HYP-2), a binding migration (CB-03) and retiring generations
// (CB-05); the relevance advice list (HYP-3) takes unknown denominators. The rules of doc 50 hold: a category nobody counted reads
// "Unknown" and is never a zero, an observed zero is shown as 0, an advice with an unknown denominator shows no percent. The
// confirm button stays in the page, disabled with its reason next to it, until nothing blocks the change, the acknowledgement is
// ticked and, when the product asks for it, the phrase is typed exactly. Confirming only calls `onConfirm`: what happens is the
// product's.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp6, minWidth: 0, overflowWrap: 'anywhere' },
  head: { margin: 0, fontSize: t.fs3, fontWeight: t.fwEmph, color: t.fg },
  sub: { margin: 0, fontSize: t.fs2, fontWeight: t.fwEmph, color: t.fg },
  counts: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: t.sp6, rowGap: t.sp3, margin: 0, alignItems: 'baseline' },
  term: { color: t.fg2, overflowWrap: 'anywhere', minWidth: 0 },
  def: { margin: 0, color: t.fg, fontVariantNumeric: 'tabular-nums', fontWeight: t.fwEmph },
  unknown: { color: t.unknownFg, fontStyle: 'italic', fontWeight: t.fwRead },
  summary: { margin: 0, color: t.fg2, fontSize: t.fs1 },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp3 },
  blocker: {
    display: 'grid',
    gap: t.sp1,
    padding: t.sp4,
    borderRadius: t.rMd,
    backgroundColor: t.surface2,
    boxShadow: `inset 0 0 0 1px ${t.danger}`,
    minWidth: 0,
    color: t.fg,
    overflowWrap: 'anywhere',
  },
  reason: { color: t.fg2, fontSize: t.fs1 },
  advice: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.sp5, color: t.fg, overflowWrap: 'anywhere' },
  adviceText: { color: t.fg2, fontVariantNumeric: 'tabular-nums' },
  gate: { display: 'grid', gap: t.sp4 },
  actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4 },
  note: { color: t.fg2, fontSize: t.fs1 },
});

export type ImpactPreviewProps = {
  title?: string;
  categories: readonly ImpactCategory[];
  blockedBy?: readonly ImpactBlocker[];
  advice?: readonly ImpactAdvice[];
  /** Called when the person confirms. The preview never performs the change. */
  onConfirm: () => void;
  onCancel?: () => void;
  /** The confirm button's word ("Delete the source"); default "Confirm". */
  confirmLabel?: string;
  /** When set, this text must be typed exactly before the button works ("DELETE"). */
  phrase?: string;
  /** Draws the confirm button as the danger variant. */
  danger?: boolean;
  labels?: Partial<ImpactLabels>;
};

export function ImpactPreview({ title, categories, blockedBy = [], advice = [], onConfirm, onCancel, confirmLabel, phrase, danger, labels }: ImpactPreviewProps) {
  const l = useMemo<ImpactLabels>(() => ({ ...defaultImpactLabels, ...labels }), [labels]);
  const summary = useMemo(() => summarizeImpact(categories, blockedBy), [categories, blockedBy]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [typed, setTyped] = useState('');
  const noteId = useId();
  const ok = canConfirmImpact({ blockers: blockedBy, acknowledged, phrase, typed });
  const reason = blockedBy.length > 0 ? l.blockedNote : undefined;
  return (
    <section aria-label={title ?? l.title} {...stylex.props(s.root)}>
      <h3 {...stylex.props(s.head)}>{title ?? l.title}</h3>
      <dl {...stylex.props(s.counts)}>
        {categories.map((c) => {
          const known = c.count !== undefined && c.count !== null && Number.isFinite(c.count);
          return (
            <div key={c.id} style={{ display: 'contents' }}>
              <dt {...stylex.props(s.term)}>{neutralize(c.label)}</dt>
              <dd {...stylex.props(s.def, !known && s.unknown)}>{known ? l.count(c) : l.unknownCount}</dd>
            </div>
          );
        })}
      </dl>
      <p {...stylex.props(s.summary)}>{l.summary(summary.counted, summary.unknown.length)}</p>
      <div>
        <h4 {...stylex.props(s.sub)}>{l.blockedBy}</h4>
        {blockedBy.length === 0 ? (
          <p {...stylex.props(s.note)}>{l.noBlockers}</p>
        ) : (
          <ul {...stylex.props(s.list)}>
            {blockedBy.map((b) => (
              <li key={b.id} {...stylex.props(s.blocker)}>
                <span>
                  <Badge tone="danger">{l.blockedBy}</Badge> {neutralize(b.label)}
                </span>
                <span {...stylex.props(s.reason)}>{neutralize(b.reason)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {advice.length > 0 && (
        <div>
          <h4 {...stylex.props(s.sub)}>{l.advice}</h4>
          <ul {...stylex.props(s.list)}>
            {advice.map((a) => (
              <li key={a.id} {...stylex.props(s.advice)}>
                <span>{neutralize(a.label)}</span>
                <span {...stylex.props(s.adviceText)}>{adviceText(a, l)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div {...stylex.props(s.gate)}>
        <Checkbox isSelected={acknowledged} onChange={setAcknowledged} isDisabled={blockedBy.length > 0}>
          {l.acknowledge}
        </Checkbox>
        {phrase !== undefined && <TextField label={l.typePhrase(phrase)} value={typed} onChange={setTyped} isDisabled={blockedBy.length > 0} autoComplete="off" />}
        <div {...stylex.props(s.actions)}>
          <ActionButton variant={danger ? 'danger' : 'primary'} isDisabled={!ok} onPress={onConfirm} aria-describedby={reason ? noteId : undefined}>
            {confirmLabel ?? l.confirm}
          </ActionButton>
          {onCancel && <ActionButton onPress={onCancel}>{l.cancel}</ActionButton>}
          {reason && (
            <span id={noteId} {...stylex.props(s.note)}>
              {reason}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
