import { defaultIntegrationLabels, type IntegrationLabels, type SourceState } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Badge, x } from '../ui/kit';
import { FreshnessBadge, type FreshnessBadgeProps } from './FreshnessBadge';

// IntegrationTile is one connected product as the reader needs to judge it (CB-15): which product and version,
// what scope it may read, the permission epoch it was last granted, when it was last observed against its
// freshness budget, and how many deliveries are still pending. A count that was not reported is unknown, and a
// zero is shown only when the source said zero.

const s = stylex.create({
  list: { display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: t.sp5, rowGap: t.sp3, margin: 0, alignItems: 'baseline' },
  term: { fontSize: t.fs1, color: t.fg3, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph },
  def: { margin: 0, minWidth: 0, overflowWrap: 'anywhere' },
  product: {
    margin: 0,
    fontFamily: t.fontDisplay,
    fontSize: t.fs3,
    fontWeight: t.fwAnnounce,
    paddingBlockEnd: t.sp3,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
    overflowWrap: 'anywhere',
  },
  tile: { display: 'grid', gap: t.sp5, minWidth: 0 },
});

export type IntegrationTileProps = {
  product: string;
  version: string | null;
  scope: string | null;
  permissionEpoch: number | string | null;
  /** Deliveries still waiting. null: not reported, shown as unknown and never as 0. */
  pendingDeliveries: number | null;
  freshness: FreshnessBadgeProps;
  /** What the source said about itself; unavailable and denied make the freshness unknown. */
  state?: SourceState;
  labels?: Partial<IntegrationLabels>;
};

export function IntegrationTile({ product, version, scope, permissionEpoch, pendingDeliveries, freshness, state, labels }: IntegrationTileProps) {
  const l = { ...defaultIntegrationLabels, ...labels };
  const unknown = <Badge tone="unknown">{l.notReported}</Badge>;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout
    <div role="group" aria-label={product} {...stylex.props(x.frame, s.tile)}>
      <p {...stylex.props(s.product)}>{product}</p>
      <dl {...stylex.props(s.list)}>
        <dt {...stylex.props(s.term)}>{l.version}</dt>
        <dd {...stylex.props(s.def, x.mono)}>{version ?? unknown}</dd>
        <dt {...stylex.props(s.term)}>{l.scope}</dt>
        <dd {...stylex.props(s.def)}>{scope ?? unknown}</dd>
        <dt {...stylex.props(s.term)}>{l.epoch}</dt>
        <dd {...stylex.props(s.def, x.mono)}>{permissionEpoch ?? unknown}</dd>
        <dt {...stylex.props(s.term)}>{l.pending}</dt>
        <dd {...stylex.props(s.def, x.num)}>{pendingDeliveries ?? unknown}</dd>
        <dt {...stylex.props(s.term)}>{l.observed}</dt>
        <dd {...stylex.props(s.def)}>
          <FreshnessBadge {...freshness} state={freshness.state ?? state} />
        </dd>
      </dl>
    </div>
  );
}
