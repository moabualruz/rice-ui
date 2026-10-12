import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

// The design's SVG symbol sprite, rendered once by the shell, and Icon, which draws one symbol by id.
// Status marks are s-<tone> (success, info, warn, danger, neutral: five distinct shapes, so colour is never
// the only cue) and controls are i-<name>. A product adds its own symbols (item kinds, navigation entries)
// through the symbols prop of IconSprite, in the same grammar: a 16px box, currentColor strokes of 1.6,
// round caps.
const G = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export type IconSymbols = Record<string, [viewBox: string, body: ReactNode]>;

const SYMBOLS: IconSymbols = {
  's-success': ['0 0 10 10', <circle cx="5" cy="5" r="4" fill="currentColor" />],
  's-info': ['0 0 10 10', <><circle cx="5" cy="5" r="3.9" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M5 1.1a3.9 3.9 0 0 1 0 7.8z" fill="currentColor" /></>],
  's-warn': ['0 0 10 10', <path d="M5 .8 9.2 5 5 9.2.8 5z" fill="currentColor" />],
  's-danger': ['0 0 10 10', <rect x="1" y="1" width="8" height="8" rx="1" fill="currentColor" />],
  's-neutral': ['0 0 10 10', <circle cx="5" cy="5" r="3.9" fill="none" stroke="currentColor" strokeWidth="1.4" />],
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

// The sprite: every symbol once, hidden, at the top of the shell. symbols adds (or overrides) a product's own.
export function IconSprite({ symbols }: { symbols?: IconSymbols }) {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      {Object.entries({ ...SYMBOLS, ...symbols }).map(([id, [box, body]]) => (
        <symbol key={id} id={id} viewBox={box}>
          {body}
        </symbol>
      ))}
    </svg>
  );
}

// Icon draws one sprite symbol. It is decorative (aria-hidden): the control or text beside it names it.
export function Icon({ name, size = 16, xstyle }: { name: string; size?: number; xstyle?: stylex.StyleXStyles }) {
  return (
    <svg width={size} height={size} aria-hidden="true" data-icon={name} {...stylex.props(s.icon, xstyle)}>
      <use href={`#${name}`} />
    </svg>
  );
}

const s = stylex.create({ icon: { flexShrink: 0 } });
