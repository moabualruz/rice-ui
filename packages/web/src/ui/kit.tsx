import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import { type ToneName, toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import * as stylex from '@stylexjs/stylex';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { IconGlyph } from './Icon';
import { bp } from './media.stylex';

// The design system's shared parts, ported from the tokens.css shell classes (.btn, .icon-btn, .seg,
// .badge, .st, .empty, .head, .hints, .legend, .caps, .mono, .frame, .panel-h) as StyleX on
// the generated tokens. Hover is gated by (hover: hover) so touch never sticks a hover state; presses
// scale down on the design's fast ease (themes.css zeroes durations under reduced motion).

export const x = stylex.create({
  mono: { fontFamily: t.fontMono, fontSize: '0.93em', fontVariantNumeric: 'tabular-nums' },
  caps: { fontSize: t.fs1, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph, color: t.fg3, margin: 0 },
  muted: { color: t.fg3 },
  num: { fontVariantNumeric: 'tabular-nums' },
  n: { fontSize: t.fs0, color: t.fg3, fontVariantNumeric: 'tabular-nums', letterSpacing: 0, textTransform: 'none', fontWeight: t.fwRead },
  sr: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' },
  select: {
    height: '34px',
    paddingBlock: 0,
    paddingInline: t.sp4,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: 'inherit',
  },
  input: {
    height: '34px',
    paddingBlock: 0,
    paddingInline: t.sp5,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    minWidth: 0,
  },
  frame: { backgroundColor: t.surface, borderRadius: t.rLg, boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.border}`, padding: t.sp5 },
  truncate: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 },
});

// tb is the design's .tbl for simple lists: sticky caps headers over hairline rows, a hover and a selected
// row, and the design's hide-md and hide-sm column classes.
export const tb = stylex.create({
  table: { width: '100%', borderCollapse: 'collapse' },
  th: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    backgroundColor: t.bg,
    textAlign: 'start',
    height: '34px',
    paddingBlock: 0,
    paddingInline: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.borderStrong,
    fontSize: t.fs1,
    letterSpacing: t.trackCaps,
    textTransform: 'uppercase',
    fontWeight: t.fwEmph,
    color: t.fg3,
    whiteSpace: 'nowrap',
  },
  td: { padding: t.sp4, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: t.border, verticalAlign: 'middle', position: 'relative' },
  r: { textAlign: 'end' },
  row: {
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineColor: t.focus,
    outlineOffset: '-2px',
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface } },
  },
  on: { backgroundColor: { default: t.accentSoft, [bp.hover]: { default: t.accentSoft, ':hover': t.accentSoft } } },
  hideMd: { display: { default: null, [bp.narrow]: 'none' } },
  hideSm: { display: { default: null, [bp.small]: 'none' } },
  t1: { fontWeight: t.fwEmph, color: t.fg, lineHeight: t.lhSnug, overflowWrap: 'anywhere' },
  t2: { fontSize: t.fs1, color: t.fg3, marginTop: '2px', overflowWrap: 'anywhere' },
  num: { fontVariantNumeric: 'tabular-nums', fontWeight: t.fwAnnounce },
});

const b = stylex.create({
  btn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: t.sp4,
    minHeight: '34px',
    maxWidth: '100%',
    paddingBlock: 0,
    paddingInline: t.sp6,
    borderWidth: 0,
    borderRadius: t.rMd,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: t.fwEmph,
    letterSpacing: t.trackUi,
    textAlign: 'center',
    overflowWrap: 'anywhere',
    cursor: { default: 'pointer', ':disabled': 'not-allowed' },
    opacity: { default: 1, ':disabled': 0.55 },
    backgroundColor: { default: t.surface2, [bp.hover]: { default: t.surface2, ':hover': t.border } },
    color: t.fg,
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    transform: { default: null, ':active': 'scale(0.97)' },
    transitionProperty: 'transform, background-color',
    transitionDuration: t.durFast,
    transitionTimingFunction: t.easeOut,
  },
  primary: {
    backgroundColor: { default: t.accent, [bp.hover]: { default: t.accent, ':hover': t.accentText } },
    color: t.accentFg,
    boxShadow: 'none',
  },
  ghost: {
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
    boxShadow: 'none',
  },
  danger: { color: t.danger, boxShadow: `inset 0 0 0 1px ${t.danger}` },
  small: { minHeight: '28px', paddingInline: t.sp5, fontSize: t.fs1 },
  icon: {
    display: 'inline-grid',
    placeItems: 'center',
    width: '34px',
    height: '34px',
    // A 34px hit target even in a crowded flex row (the phone top bar), where it would shrink to its icon.
    flexShrink: 0,
    padding: 0,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
    cursor: 'pointer',
    transform: { default: null, ':active': 'scale(0.97)' },
    transitionProperty: 'transform',
    transitionDuration: t.durFast,
    transitionTimingFunction: t.easeOut,
  },
});

type Btn = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' | 'danger'; small?: boolean; xstyle?: stylex.StyleXStyles };

// Button is .btn with the design's variants: default (surface), primary (the one accent action per
// view), ghost (quiet), danger (destructive).
export function Button({ variant = 'default', small, xstyle, type = 'button', ...rest }: Btn) {
  return (
    <button
      type={type}
      {...rest}
      {...stylex.props(b.btn, variant === 'primary' && b.primary, variant === 'ghost' && b.ghost, variant === 'danger' && b.danger, small && b.small, xstyle)}
    />
  );
}

// IconButton is .icon-btn: an 18px symbol in a 34px target, named by its label.
export function IconButton({ icon, label, xstyle, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; label: string; xstyle?: stylex.StyleXStyles }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} {...stylex.props(b.icon, xstyle)}>
      <IconGlyph name={icon} size={18} />
    </button>
  );
}

const kb = stylex.create({
  // .btn kbd: on a button the key is outlined in the button's own colour, not filled.
  inButton: { backgroundColor: 'transparent', color: 'inherit', boxShadow: 'inset 0 0 0 1px currentColor', opacity: 0.85 },
});

// Kbd is a key cap (the base kbd rule in themes.css); inButton outlines it for a button face.
export function Kbd({ children, inButton }: { children: ReactNode; inButton?: boolean }) {
  return <kbd {...stylex.props(inButton && kb.inButton)}>{children}</kbd>;
}

const sg = stylex.create({
  seg: {
    display: 'inline-flex',
    flexWrap: 'wrap',
    gap: t.sp1,
    padding: '3px',
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
  opt: {
    minHeight: '28px',
    maxWidth: '100%',
    paddingBlock: 0,
    paddingInline: t.sp5,
    borderWidth: 0,
    borderRadius: t.rSm,
    backgroundColor: 'transparent',
    fontFamily: 'inherit',
    fontSize: t.fs1,
    fontWeight: t.fwEmph,
    textAlign: 'center',
    overflowWrap: 'anywhere',
    cursor: 'pointer',
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
  },
  on: { backgroundColor: t.surface2, color: t.fg, boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}` },
});

export type SegOption<V extends string> = { value: V; label: string; count?: number };

// Seg is the design's segmented filter (.seg): one pressed option, each optionally with its count.
export function Seg<V extends string>({ label, options, value, onChange }: { label: string; options: SegOption<V>[]; value: V; onChange: (v: V) => void }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout
    <div role="group" aria-label={label} {...stylex.props(sg.seg)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} {...stylex.props(sg.opt, o.value === value && sg.on)}>
          {o.label}
          {o.count !== undefined && <span {...stylex.props(x.n)}> {o.count}</span>}
        </button>
      ))}
    </div>
  );
}

const st = stylex.create({
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: t.sp3,
    minHeight: '22px',
    maxWidth: '100%',
    paddingBlock: 0,
    paddingInlineStart: t.sp3,
    paddingInlineEnd: t.sp4,
    borderRadius: t.rSm,
    fontSize: t.fs1,
    fontWeight: t.fwEmph,
    backgroundColor: t.surface2,
    color: t.fg2,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    overflowWrap: 'anywhere',
  },
  st: { display: 'inline-flex', alignItems: 'center', gap: t.sp3, fontSize: t.fs1, fontWeight: t.fwEmph, whiteSpace: 'nowrap' },
  why: { display: 'inline-flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.sp3, rowGap: t.sp1 },
  whyText: { fontSize: t.fs1, overflowWrap: 'anywhere' }, // an error can be one long URL
  success: { color: t.success },
  info: { color: t.info },
  warn: { color: t.warn },
  danger: { color: t.danger },
  neutral: { color: t.fg3 },
  badgeSuccess: { color: t.success, backgroundColor: t.successSoft, boxShadow: `inset 0 0 0 1px ${t.success}` },
  badgeInfo: { color: t.info, backgroundColor: t.infoSoft, boxShadow: `inset 0 0 0 1px ${t.info}` },
  badgeWarn: { color: t.warn, backgroundColor: t.warnSoft, boxShadow: `inset 0 0 0 1px ${t.warn}` },
  badgeDanger: { color: t.danger, backgroundColor: t.dangerSoft, boxShadow: `inset 0 0 0 1px ${t.danger}` },
  badgeNeutral: { color: t.fg2, backgroundColor: t.surface2, boxShadow: `inset 0 0 0 1px ${t.border}` },
  badgeStale: { color: t.staleFg, backgroundColor: t.staleBg, boxShadow: `inset 0 0 0 1px ${t.staleBorder}` },
  badgeUnknown: { color: t.unknownFg, backgroundColor: t.unknownBg, boxShadow: `inset 0 0 0 1px ${t.unknownBorder}`, fontStyle: 'italic' },
  badgePartial: { color: t.partialFg, backgroundColor: t.partialBg, boxShadow: `inset 0 0 0 1px ${t.partialBorder}` },
  glyph: { fontSize: '0.9em', lineHeight: 1 },
});

const badgeTone = {
  success: st.badgeSuccess,
  info: st.badgeInfo,
  warn: st.badgeWarn,
  danger: st.badgeDanger,
  neutral: st.badgeNeutral,
  stale: st.badgeStale,
  unknown: st.badgeUnknown,
  partial: st.badgePartial,
} as const;

// Tone names the meaning of a status mark, not a product's vocabulary: a product maps its own states
// (ready, blocked, queued) onto these five and passes its own word.
export type Tone = 'success' | 'info' | 'warn' | 'danger' | 'neutral';

// Badge is a small labelled chip. With a tone it also draws that tone's glyph (src/tones.ts in the tokens
// package), so the meaning never rests on color: the tone is a shape, the color and the product's word.
export function Badge({ icon, tone, children }: { icon?: string; tone?: ToneName; children: ReactNode }) {
  return (
    <span {...stylex.props(st.badge, tone && badgeTone[tone])} data-tone={tone}>
      {tone && (
        <span aria-hidden="true" data-glyph={toneGlyph[tone].shape} {...stylex.props(st.glyph)}>
          {toneGlyph[tone].glyph}
        </span>
      )}
      {icon && <IconGlyph name={icon} size={13} />}
      {children}
    </span>
  );
}

// Status is the design's status mark: shape plus colour plus word, so colour is never the only cue
// (circle success, half circle info, diamond warn, square danger, ring neutral).
// wordStyle styles the word (a table hides it on phones, keeping it for assistive tech). why is the
// reason behind the state (a runner's offlineReason): muted beside the mark, and in both tooltips.
export function Status({ tone, word, wordStyle, why }: { tone: Tone; word: string; wordStyle?: stylex.StyleXStyles; why?: string | null }) {
  const tip = why ? `${word}: ${why}` : word;
  const mark = (
    <span {...stylex.props(st.st, st[tone])} data-tone={tone} title={tip}>
      <IconGlyph name={`s-${tone}`} size={10} />
      {wordStyle ? <span {...stylex.props(wordStyle)}>{word}</span> : word}
    </span>
  );
  if (!why) return mark;
  return (
    <span {...stylex.props(st.why)}>
      {mark}
      <span title={tip} {...stylex.props(x.muted, st.whyText)}>
        {why}
      </span>
    </span>
  );
}

const pulse = stylex.keyframes({ '0%': { opacity: 0.5 }, '50%': { opacity: 1 }, '100%': { opacity: 0.5 } });

const e = stylex.create({
  empty: { display: 'grid', justifyItems: 'start', gap: t.sp3, paddingBlock: t.sp10, paddingInline: t.sp6, color: t.fg2 },
  icon: { color: t.fg3 },
  bad: { color: t.danger },
  title: { color: t.fg, fontWeight: t.fwAnnounce, fontSize: t.fs3 },
  p: { margin: 0, maxWidth: '52ch' },
  skel: { display: 'grid', gap: t.sp4, paddingBlock: t.sp6 },
  bar: {
    height: '14px',
    borderRadius: t.rSm,
    backgroundColor: t.surface2,
    animationName: pulse,
    animationDuration: '1.4s',
    animationIterationCount: 'infinite',
  },
});

// Empty is the design's .empty state: an icon, a title, a scoped explanation and an optional action.
// tone bad draws an error: the same shape, so a failure reads as clearly as an empty list.
export function Empty({ title, children, action, icon = 'i-empty', bad }: { title: string; children?: ReactNode; action?: ReactNode; icon?: string; bad?: boolean }) {
  return (
    <div {...stylex.props(e.empty)} role={bad ? 'alert' : undefined}>
      <IconGlyph name={icon} size={28} xstyle={bad ? e.bad : e.icon} />
      <b {...stylex.props(e.title)}>{title}</b>
      {children && <p {...stylex.props(e.p)}>{children}</p>}
      {action}
    </div>
  );
}

// Failed renders a request failure as a readable Empty with a retry. labels replaces the English defaults.
export function Failed({ what, error, retry, labels }: { what: string; error: string; retry?: () => void; labels?: { title?: (what: string) => string; retry?: string } }) {
  const title = labels?.title ?? ((subject: string) => `Could not load ${subject}`);
  return (
    <Empty title={title(what)} icon="i-alert" bad action={retry && <Button onClick={retry}>{labels?.retry ?? 'Try again'}</Button>}>
      {error.replace(/^Error: /, '')}
    </Empty>
  );
}

// Skeleton is the loading state: placeholder bars in the shape of the rows to come.
export function Skeleton({ rows = 6, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div {...stylex.props(e.skel)} role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholder bars have no identity, only a position
        <span key={i} {...stylex.props(e.bar)} style={{ width: `${90 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

const h = stylex.create({
  head: {
    display: 'flex',
    flexDirection: { default: 'row', [bp.narrow]: 'column' },
    alignItems: { default: 'flex-end', [bp.narrow]: 'flex-start' },
    gap: { default: t.sp8, [bp.narrow]: t.sp5 },
    paddingTop: t.sp8,
    paddingBottom: t.sp6,
  },
  h1: { margin: 0, fontFamily: t.fontDisplay, fontSize: t.fs5, lineHeight: t.lhTight, fontWeight: t.fwAnnounce, letterSpacing: t.trackDisplay },
  p: { marginTop: t.sp3, marginBottom: 0, color: t.fg2, maxWidth: t.measure, textWrap: 'pretty' },
  act: { marginInlineStart: { default: 'auto', [bp.narrow]: 0 }, display: 'flex', gap: t.sp4, flexShrink: 0, flexWrap: 'wrap' },
  hints: { display: 'flex', flexWrap: 'wrap', rowGap: t.sp3, columnGap: t.sp7, paddingBlock: t.sp5, paddingInline: t.sp4, color: t.fg3, fontSize: t.fs1 },
  hint: { display: 'inline-flex', alignItems: 'center', gap: t.sp3 },
});

// ViewHead is the view's .head: the h1, a one-line summary and the view's actions.
export function ViewHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div {...stylex.props(h.head)}>
      <div>
        <h1 {...stylex.props(h.h1)}>{title}</h1>
        {sub && <p {...stylex.props(h.p)}>{sub}</p>}
      </div>
      {actions && <div {...stylex.props(h.act)}>{actions}</div>}
    </div>
  );
}

// Hints is the keyboard row: each hint is its keys then what they do.
export function Hints({ items, label = 'Keyboard shortcuts' }: { items: [string[], string][]; label?: string }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout
    <div {...stylex.props(h.hints)} role="group" aria-label={label}>
      {items.map(([keys, what]) => (
        <span key={what} {...stylex.props(h.hint)}>
          {keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}{' '}
          {what}
        </span>
      ))}
    </div>
  );
}

const lg = stylex.create({
  legend: { display: 'flex', flexWrap: 'wrap', rowGap: t.sp3, columnGap: t.sp7, paddingTop: t.sp5, paddingInline: t.sp2, fontSize: t.fs1, color: t.fg2 },
  item: { display: 'inline-flex', alignItems: 'center', gap: t.sp3, maxWidth: '100%', overflowWrap: 'anywhere' },
  title: { color: t.fg3, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph },
});

// Legend is .legend: a caps title then swatches, each a mark and its meaning.
export function Legend({ label, children, xstyle }: { label: string; children: ReactNode; xstyle?: stylex.StyleXStyles }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout
    <div {...stylex.props(lg.legend, xstyle)} role="group" aria-label={label}>
      {children}
    </div>
  );
}
export const LegendTitle = ({ children }: { children: ReactNode }) => <span {...stylex.props(lg.item, lg.title)}>{children}</span>;
export const LegendItem = ({ children }: { children: ReactNode }) => <span {...stylex.props(lg.item)}>{children}</span>;
