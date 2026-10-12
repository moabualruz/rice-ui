import * as stylex from '@stylexjs/stylex';

// The design's SVG symbol sprite (docs/design/od/unified/control-plane.html), rendered once by the shell,
// and Icon, which draws one symbol by id. Kind icons are k-<Kind>, status marks s-<status>, controls
// i-<name>. Symbols past the design's set (kinds and nav entries it does not draw) follow its grammar:
// a 16px box, currentColor strokes of 1.6, round caps.
const G = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const SYMBOLS: Record<string, [string, React.ReactNode]> = {
  'k-Issue': ['0 0 16 16', <><circle cx="8" cy="8" r="6" {...G} /><circle cx="8" cy="8" r="1.7" fill="currentColor" /></>],
  'k-PullRequest': ['0 0 16 16', <g {...G}><circle cx="4" cy="3.5" r="1.8" /><circle cx="4" cy="12.5" r="1.8" /><circle cx="12" cy="12.5" r="1.8" /><path d="M4 5.3v5.4M12 10.7V6.5c0-1.4-1-2.5-2.5-2.5H7.5" /></g>],
  'k-ADR': ['0 0 16 16', <g {...G}><path d="M8 1.5 14.5 8 8 14.5 1.5 8z" /><path d="M6 8h4" /></g>],
  'k-Plan': ['0 0 16 16', <path d="M3 4h10M3 8h7M3 12h5" {...G} />],
  'k-Research': ['0 0 16 16', <g {...G}><circle cx="7" cy="7" r="4.2" /><path d="m10.2 10.2 3.3 3.3" /></g>],
  'k-Release': ['0 0 16 16', <g {...G}><path d="M2 2h6l6 6-6 6-6-6z" /><circle cx="5.5" cy="5.5" r="1" fill="currentColor" /></g>],
  'k-Spec': ['0 0 16 16', <g {...G}><path d="M4 1.8h5.5L12.5 5v9.2H4z" /><path d="M6.5 8.5h3.5M6.5 11h3.5" /></g>],
  'k-deps': ['0 0 16 16', <g {...G}><circle cx="3.5" cy="4" r="1.8" /><circle cx="12.5" cy="12" r="1.8" /><path d="M5 5.2 11 10.8" strokeDasharray="2.5 2" /></g>],
  'k-Runner': ['0 0 16 16', <g {...G}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="m5 7 2 1.5L5 10M8.5 10.5H11" /></g>],
  'k-Machine': ['0 0 16 16', <g {...G}><rect x="2" y="2.5" width="12" height="4.5" rx="1" /><rect x="2" y="9" width="12" height="4.5" rx="1" /></g>],
  'k-Pipeline': ['0 0 16 16', <g {...G}><circle cx="3.5" cy="8" r="1.8" /><circle cx="12.5" cy="8" r="1.8" /><path d="M5.3 8h5.4" /></g>],
  'k-frontier': ['0 0 16 16', <path d="M2 12 6 7l3 3 5-7" {...G} />],
  'k-dash': ['0 0 16 16', <g {...G}><rect x="2" y="2" width="5" height="7" rx="1" /><rect x="9" y="2" width="5" height="4" rx="1" /><rect x="2" y="11" width="5" height="3" rx="1" /><rect x="9" y="8" width="5" height="6" rx="1" /></g>],
  'k-Workspace': ['0 0 16 16', <g {...G}><path d="M8 2 14 5 8 8 2 5z" /><path d="m2 8.5 6 3 6-3M2 11.5l6 3 6-3" /></g>],
  'k-Repository': ['0 0 16 16', <g {...G}><path d="M3.5 2.5h8.5v11H5a1.5 1.5 0 0 1-1.5-1.5z" /><path d="M3.5 12a1.5 1.5 0 0 1 1.5-1.5h7" /></g>],
  'k-Job': ['0 0 16 16', <g {...G}><rect x="2.5" y="2.5" width="11" height="11" rx="2" /><path d="m6.5 5.5 4 2.5-4 2.5z" /></g>],
  'k-Project': ['0 0 16 16', <g {...G}><rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M6 2.5v11M10 2.5v7" /></g>],
  'k-Folder': ['0 0 16 16', <path d="M2 4.5V12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H8L6.5 3.5H3a1 1 0 0 0-1 1z" {...G} />],
  'k-Person': ['0 0 16 16', <g {...G}><circle cx="8" cy="5.5" r="2.8" /><path d="M2.8 14a5.2 5.2 0 0 1 10.4 0" /></g>],
  'k-Team': ['0 0 16 16', <g {...G}><circle cx="5.5" cy="6" r="2.2" /><circle cx="11" cy="6" r="2.2" /><path d="M1.5 13.5a4 4 0 0 1 8 0M8.5 13.5a4 4 0 0 1 6-3.4" /></g>],
  'k-Incident': ['0 0 16 16', <g {...G}><path d="M8 2 14.5 13.5h-13z" /><path d="M8 6.5v3M8 11.6v.1" /></g>],
  'k-Failure': ['0 0 16 16', <g {...G}><circle cx="8" cy="8" r="6" /><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4" /></g>],
  'k-Adapter': ['0 0 16 16', <g {...G}><path d="M5.5 2v3M10.5 2v3M3.5 5h9v2.5a4.5 4.5 0 0 1-9 0z" /><path d="M8 12v2" /></g>],
  'k-Deployment': ['0 0 16 16', <g {...G}><path d="M8 13.5V3M4 7l4-4 4 4" /><path d="M3 13.5h10" /></g>],
  'k-View': ['0 0 16 16', <g {...G}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M2 6.5h12M6 6.5V13" /></g>],
  's-ready': ['0 0 10 10', <circle cx="5" cy="5" r="4" fill="currentColor" />],
  's-progress': ['0 0 10 10', <><circle cx="5" cy="5" r="3.9" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M5 1.1a3.9 3.9 0 0 1 0 7.8z" fill="currentColor" /></>],
  's-review': ['0 0 10 10', <path d="M5 .8 9.2 5 5 9.2.8 5z" fill="currentColor" />],
  's-blocked': ['0 0 10 10', <rect x="1" y="1" width="8" height="8" rx="1" fill="currentColor" />],
  's-done': ['0 0 10 10', <circle cx="5" cy="5" r="3.9" fill="none" stroke="currentColor" strokeWidth="1.4" />],
  'i-chev': ['0 0 16 16', <path d="m6 3.5 4.5 4.5L6 12.5" {...G} strokeWidth={1.8} />],
  'i-check': ['0 0 16 16', <path d="m3.5 8.5 3 3 6-7" {...G} strokeWidth={1.8} />],
  'i-open': ['0 0 16 16', <circle cx="8" cy="8" r="5.5" {...G} strokeDasharray="2.5 2" />],
  'i-search': ['0 0 16 16', <g {...G}><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></g>],
  'i-sun': ['0 0 16 16', <g {...G}><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" /></g>],
  'i-moon': ['0 0 16 16', <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" {...G} />],
  'i-x': ['0 0 16 16', <path d="m4 4 8 8M12 4l-8 8" {...G} strokeWidth={1.8} />],
  'i-menu': ['0 0 16 16', <path d="M2.5 4h11M2.5 8h11M2.5 12h11" {...G} />],
  'i-empty': ['0 0 28 28', <g {...G} strokeWidth={1.8}><circle cx="12" cy="12" r="8" /><path d="m18 18 7 7M8.5 12h7" /></g>],
  'i-graph': ['0 0 16 16', <g {...G}><circle cx="4" cy="4" r="1.8" /><circle cx="12" cy="4.5" r="1.8" /><circle cx="8" cy="12" r="1.8" /><path d="M5.6 4.1h4.6M4.9 5.6l2.2 4.8M11.1 6.1l-2.2 4.3" /></g>],
  'i-order': ['0 0 16 16', <g {...G}><path d="M7 4h7M7 8h7M7 12h7" /><path d="M2.5 3 3.5 2.5v3M2.3 7.3a1 1 0 0 1 1.7.7c0 .8-1.7 1.5-1.7 2H4" strokeWidth={1.2} /></g>],
  'i-activity': ['0 0 16 16', <path d="M1.5 8.5h3l2-5 3 9 2-4h3" {...G} />],
  'i-config': ['0 0 16 16', <g {...G}><path d="M3 3v10M8 3v10M13 3v10" /><circle cx="3" cy="10" r="1.6" fill="currentColor" /><circle cx="8" cy="5.5" r="1.6" fill="currentColor" /><circle cx="13" cy="9" r="1.6" fill="currentColor" /></g>],
  'i-plus': ['0 0 16 16', <path d="M8 3v10M3 8h10" {...G} strokeWidth={1.8} />],
  'i-copy': ['0 0 16 16', <g {...G}><rect x="5" y="5" width="8.5" height="8.5" rx="1.5" /><path d="M11 5V3.5A1 1 0 0 0 10 2.5H3.5a1 1 0 0 0-1 1V10a1 1 0 0 0 1 1H5" /></g>],
  'i-alert': ['0 0 16 16', <g {...G}><circle cx="8" cy="8" r="6" /><path d="M8 4.8v3.6M8 11v.1" /></g>],
  'i-link': ['0 0 16 16', <g {...G}><path d="M6.5 9.5 9.5 6.5" /><path d="M7 4.5 8.3 3.2a2.7 2.7 0 0 1 3.8 3.8L10.8 8.3M9 11.5 7.7 12.8a2.7 2.7 0 0 1-3.8-3.8L5.2 7.7" /></g>],
  'i-external': ['0 0 16 16', <g {...G}><path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5" /><path d="M12 10v2.5a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1H6" /></g>],
};

// The sprite: every symbol once, hidden, at the top of the shell.
export function IconSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      {Object.entries(SYMBOLS).map(([id, [box, body]]) => (
        <symbol key={id} id={id} viewBox={box}>
          {body}
        </symbol>
      ))}
    </svg>
  );
}

// kindIcon names a kind's symbol; a kind with no symbol of its own draws the Issue mark.
export const kindIcon = (kind: string) => (`k-${kind}` in SYMBOLS ? `k-${kind}` : 'k-Issue');

// Icon draws one sprite symbol. It is decorative (aria-hidden): the control or text beside it names it.
export function Icon({ name, size = 16, xstyle }: { name: string; size?: number; xstyle?: stylex.StyleXStyles }) {
  return (
    <svg width={size} height={size} aria-hidden="true" data-icon={name} {...stylex.props(s.icon, xstyle)}>
      <use href={`#${name}`} />
    </svg>
  );
}

const s = stylex.create({ icon: { flexShrink: 0 } });
