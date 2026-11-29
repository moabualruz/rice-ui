import type { FederationPanelProps } from '@moabualruz/rice-ui-core/contracts';
import { defaultFederationLabels, federationRowText, neutralize, ownerLink } from '@moabualruz/rice-ui-core/federation';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

const s = stylex.create({
  root: { display: 'grid', gap: t.sp4, color: t.fg, minWidth: 0, overflowWrap: 'anywhere' },
  title: { margin: 0, fontSize: t.fs3, fontWeight: t.fwEmph },
  list: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: t.sp3 },
  row: { display: 'grid', gap: t.sp2, padding: t.sp4, backgroundColor: t.surface2, borderRadius: t.rMd },
  text: { margin: 0, fontSize: t.fs2 },
  note: { margin: 0, color: t.fg2, fontSize: t.fs1 },
  link: { color: t.fg, textDecorationLine: 'underline', minHeight: 44, display: 'inline-flex', alignItems: 'center' },
});

// FederationPanel takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { FederationPanelProps } from '@moabualruz/rice-ui-core/contracts';

export function FederationPanel({ view, label, labels = defaultFederationLabels, onOpenOwner }: FederationPanelProps) {
  return (
    <section aria-label={label ?? labels.title} {...stylex.props(s.root)}>
      <h3 {...stylex.props(s.title)}>{label ?? labels.title}</h3>
      {view.noSibling ? (
        <p role="status" {...stylex.props(s.note)}>
          {labels.noSibling}
        </p>
      ) : null}
      {view.loading ? (
        <p role="status" {...stylex.props(s.note)}>
          {labels.loading}
        </p>
      ) : null}
      {!view.loading && view.rows.length === 0 ? <p {...stylex.props(s.note)}>{labels.empty}</p> : null}
      <ul {...stylex.props(s.list)}>
        {view.rows.map((row) => {
          const link = row.link ? ownerLink(row.link) : undefined;
          return (
            <li key={row.key} aria-label={neutralize(federationRowText(row, labels))} {...stylex.props(s.row)}>
              <p {...stylex.props(s.text)}>{neutralize(federationRowText(row, labels))}</p>
              {link && row.state !== 'denied' && row.state !== 'unavailable' && row.state !== 'unsupported-version' ? (
                <>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...stylex.props(s.link)}
                    onClick={
                      onOpenOwner
                        ? (event) => {
                            event.preventDefault();
                            onOpenOwner(link);
                          }
                        : undefined
                    }
                  >
                    {neutralize(link.label)}
                  </a>
                  <p {...stylex.props(s.note)}>{labels.ownerAuthentication}</p>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
