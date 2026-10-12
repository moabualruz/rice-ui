import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import manifest from '../manifest/components.json';

// The platform availability table of the catalog: components.json (generated from manifest/components/*.json
// by scripts/manifest.mjs) as a table product teams can read. Availability is a word and a glyph, never color
// alone: available, fallback (use the named counterpart) or unavailable (with the reason).

type Availability = { status: 'available' | 'fallback' | 'unavailable'; reason?: string; counterpart?: string };
type Entry = (typeof manifest.components)[number];

const GLYPH: Record<Availability['status'], string> = { available: '✓', fallback: '≈', unavailable: '×' };

const s = stylex.create({
  wrap: { overflowX: 'auto', maxWidth: '100%' },
  table: { borderCollapse: 'collapse', width: '100%', fontSize: t.fs1, color: t.fg },
  caption: { textAlign: 'start', paddingBlock: t.sp4, color: t.fg2 },
  th: {
    textAlign: 'start',
    paddingBlock: t.sp3,
    paddingInline: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.borderStrong,
    whiteSpace: 'nowrap',
  },
  td: { verticalAlign: 'top', paddingBlock: t.sp3, paddingInline: t.sp4, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: t.border },
  name: { fontWeight: t.fwEmph },
  muted: { color: t.fg3 },
  available: { fontWeight: t.fwEmph },
});

function Cell({ value }: { value: Availability }) {
  return (
    <td {...stylex.props(s.td)}>
      <span {...stylex.props(value.status === 'available' && s.available)}>
        <span aria-hidden="true">{GLYPH[value.status]} </span>
        {value.status}
      </span>
      {value.counterpart && <div {...stylex.props(s.muted)}>use {value.counterpart.split(':')[1]}</div>}
      {value.reason && <div {...stylex.props(s.muted)}>{value.reason}</div>}
    </td>
  );
}

const shortPackage = (name: string) => name.replace('@moabualruz/rice-ui-', '');

export function PlatformAvailability({ entries = manifest.components as Entry[] }: { entries?: Entry[] }) {
  return (
    // A scrollable region must be keyboard reachable (axe scrollable-region-focusable) and named.
    // biome-ignore lint/a11y/noNoninteractiveTabindex: the focusable stop is what lets a keyboard user scroll this region
    <section {...stylex.props(s.wrap)} aria-label="Platform availability table" tabIndex={0}>
      <table {...stylex.props(s.table)}>
        {/* convention-ok: catalog documentation page, English only, not exported from the package */}
        <caption {...stylex.props(s.caption)}>Platform availability of every exported component. Source: components.json, built from the per-component metadata files.</caption>
        <thead>
          <tr>
            {['Component', 'Web', 'Native (iOS, Android)', 'Tauri desktop', 'Base library', 'Role and keyboard', 'Screen reader'].map((h) => (
              <th key={h} scope="col" {...stylex.props(s.th)}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={`${e.package}:${e.name}`}>
              <th scope="row" {...stylex.props(s.td, s.name)} style={{ textAlign: 'start' }}>
                {e.name}
                <div {...stylex.props(s.muted)}>
                  {shortPackage(e.package)} {e.kind}
                </div>
              </th>
              <Cell value={e.platforms.web as Availability} />
              <Cell value={e.platforms.native as Availability} />
              <Cell value={e.platforms.tauri as Availability} />
              <td {...stylex.props(s.td)}>{e.base.length === 0 ? 'none' : e.base.map((b) => `${b.name} ${b.version} (${b.license})`).join(', ')}</td>
              <td {...stylex.props(s.td)}>
                {e.accessibility.role ?? 'not exposed'}
                {e.accessibility.keyboard.length > 0 && <div {...stylex.props(s.muted)}>{e.accessibility.keyboard.join('; ')}</div>}
              </td>
              <td {...stylex.props(s.td)}>{e.accessibility.screenReader}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
