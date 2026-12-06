import { defaultEvidenceLabels, type EvidenceItem, type EvidenceLabels, unreadReliance } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';
import { Badge } from '../ui/kit';
import { bp } from '../ui/media.stylex';

// EvidencePanel keeps two things apart that dashboards tend to blur (CB-15): the evidence a reader looked at, and
// the evidence a decision relied on. An item relied upon but never read is flagged, because a decision should not
// rest on something nobody saw. Both lists say so explicitly when empty.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp7, minWidth: 0 },
  section: { display: 'grid', gap: t.sp3, minWidth: 0 },
  heading: { margin: 0, fontSize: t.fs1, color: t.fg3, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp3 },
  item: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: t.sp3, overflowWrap: 'anywhere' },
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: '24px',
    color: { default: t.accentText, [bp.hover]: { default: t.accentText, ':hover': t.accent } },
    textDecorationLine: 'underline',
    textUnderlineOffset: '2px',
    borderRadius: t.rXs,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  revision: {
    color: t.fg2,
    fontSize: t.fs1,
    fontFamily: t.fontMono,
    backgroundColor: t.surface2,
    paddingInline: t.sp2,
    borderRadius: t.rXs,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
  empty: { margin: 0, color: t.fg3 },
});

export type EvidencePanelProps = {
  read: EvidenceItem[];
  reliedOn: EvidenceItem[];
  /** The heading level of the two section headings (the panel's own heading is the product's). Default 3. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  labels?: Partial<EvidenceLabels>;
};

function Item({ item, flag }: { item: EvidenceItem; flag?: string }) {
  return (
    <li {...stylex.props(s.item)}>
      {item.href ? (
        <a href={item.href} {...stylex.props(s.link)}>
          {item.label}
        </a>
      ) : (
        <span>{item.label}</span>
      )}
      {item.revision && <span {...stylex.props(s.revision)}>{item.revision}</span>}
      {flag && <Badge tone="warn">{flag}</Badge>}
    </li>
  );
}

export function EvidencePanel({ read, reliedOn, headingLevel = 3, labels }: EvidencePanelProps) {
  const l = { ...defaultEvidenceLabels, ...labels };
  const H = `h${headingLevel}` as 'h3';
  const uid = useId();
  const unread = unreadReliance(read, reliedOn);
  return (
    <div {...stylex.props(s.root)}>
      <section aria-labelledby={`${uid}-read`} {...stylex.props(s.section)}>
        <H id={`${uid}-read`} {...stylex.props(s.heading)}>
          {l.read}
        </H>
        {read.length === 0 ? (
          <p {...stylex.props(s.empty)}>{l.nothingRead}</p>
        ) : (
          <ul {...stylex.props(s.list)}>
            {read.map((item) => (
              <Item key={item.id} item={item} />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby={`${uid}-relied`} {...stylex.props(s.section)}>
        <H id={`${uid}-relied`} {...stylex.props(s.heading)}>
          {l.reliedOn}
        </H>
        {reliedOn.length === 0 ? (
          <p {...stylex.props(s.empty)}>{l.nothingReliedOn}</p>
        ) : (
          <ul {...stylex.props(s.list)}>
            {reliedOn.map((item) => (
              <Item key={item.id} item={item} flag={unread.has(item.id) ? l.unread : undefined} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
