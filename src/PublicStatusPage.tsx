import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { getPublicStatus, type PublicStatus } from './lib/api';
import { bp } from './ui/media.stylex';
import { t } from './tokens/tokens.stylex';

const styles = stylex.create({
  page: {
    boxSizing: 'border-box',
    minHeight: '100vh',
    backgroundColor: t.bg,
    color: t.fg,
    paddingBlock: t.sp10,
    paddingInline: { default: t.sp10, [bp.narrow]: t.sp5 },
  },
  content: { display: 'grid', gap: t.sp9, maxWidth: '52rem', marginInline: 'auto' },
  header: { display: 'grid', gap: t.sp4 },
  brand: { margin: 0, fontSize: t.fs1, fontWeight: t.fwEmph, letterSpacing: '0.08em', textTransform: 'uppercase' },
  title: { margin: 0, fontSize: t.fs5, lineHeight: 1.15 },
  description: { margin: 0, fontSize: t.fs2, lineHeight: 1.5 },
  groups: { display: 'grid', gap: t.sp8 },
  group: { display: 'grid', gap: t.sp4 },
  groupTitle: { margin: 0, fontSize: t.fs3 },
  list: { display: 'grid', gap: t.sp3, listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.sp5,
    backgroundColor: t.surface,
    padding: t.sp5,
    borderRadius: t.rMd,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
  entryTitle: { fontWeight: t.fwEmph },
  status: { fontSize: t.fs1, fontWeight: t.fwEmph },
  empty: {
    margin: 0,
    padding: t.sp5,
    backgroundColor: t.surface,
    borderRadius: t.rMd,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
});

export function PublicStatusPage() {
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    document.title = 'Public status | rice-observe';
    let active = true;
    void getPublicStatus()
      .then((result) => {
        if (active) setStatus(result);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.content)}>
        <header {...stylex.props(styles.header)}>
          <p {...stylex.props(styles.brand)}>rice-observe</p>
          <h1 {...stylex.props(styles.title)}>Service status</h1>
          <p {...stylex.props(styles.description)}>Current status of operator-published services and incidents.</p>
        </header>

        {failed ? (
          <p role="alert">Status information is temporarily unavailable.</p>
        ) : status === null ? (
          <p role="status" aria-busy="true">Loading status information...</p>
        ) : (
          <div {...stylex.props(styles.groups)}>
            {[
              { id: 'services', title: 'Services', items: status.services, empty: 'No public services are configured.' },
              { id: 'incidents', title: 'Incidents', items: status.incidents, empty: 'No public incidents are published.' },
            ].map((group) => (
              <section key={group.id} aria-labelledby={`${group.id}-heading`} {...stylex.props(styles.group)}>
                <h2 id={`${group.id}-heading`} {...stylex.props(styles.groupTitle)}>{group.title}</h2>
                {group.items.length === 0 ? (
                  <p {...stylex.props(styles.empty)}>{group.empty}</p>
                ) : (
                  <ul {...stylex.props(styles.list)}>
                    {group.items.map((item, index) => (
                      <li key={`${group.id}-${index}`} {...stylex.props(styles.row)}>
                        {item.title && <span {...stylex.props(styles.entryTitle)}>{item.title}</span>}
                        <span {...stylex.props(styles.status)}>{item.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
