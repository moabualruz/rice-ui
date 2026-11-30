import { type PasswordPolicy, type PasswordRuleId, type PasswordScore, passwordStrength } from '@moabualruz/rice-ui-core';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useMemo, useState } from 'react';
import { Meter } from 'react-aria-components';

import { x } from '../ui/kit';

// PasswordStrength shows how strong a password is while it is typed: a meter of four segments named "Password strength"
// with the strength word as its value text, the word itself beside it (never a color alone), the length requirement
// (the only rule that blocks a password) and the hints that make it stronger, each with a met or unmet glyph and words.
// The score comes from passwordStrength in @moabualruz/rice-ui-core. A polite live region repeats the word once typing
// settles, so a screen reader is not interrupted on every key.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp3, minWidth: 0, fontSize: t.fs1, color: t.fg2 },
  segments: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: t.sp2 },
  segment: { height: '6px', borderRadius: t.rPill, backgroundColor: t.surfaceSunk, boxShadow: `inset 0 0 0 1px ${t.border}` },
  weak: { backgroundColor: t.danger, boxShadow: 'none' },
  fair: { backgroundColor: t.warn, boxShadow: 'none' },
  good: { backgroundColor: t.info, boxShadow: 'none' },
  strong: { backgroundColor: t.success, boxShadow: 'none' },
  line: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: t.sp3, minWidth: 0 },
  word: { fontWeight: t.fwEmph, color: t.fg },
  unmet: { color: t.danger },
  met: { color: t.success },
  warn: { margin: 0, color: t.warn, fontWeight: t.fwEmph },
  heading: { margin: 0, fontWeight: t.fwEmph, color: t.fg },
  list: { display: 'grid', gap: t.sp2, margin: 0, padding: 0, listStyleType: 'none' },
  item: { display: 'flex', alignItems: 'baseline', gap: t.sp3, overflowWrap: 'anywhere' },
  glyph: { flexShrink: 0, inlineSize: '1em', textAlign: 'center', fontWeight: t.fwAnnounce },
});

const tone = { 1: s.weak, 2: s.fair, 3: s.good, 4: s.strong } as const;

export type PasswordStrengthLabels = {
  /** The accessible name of the meter. */
  meter: string;
  /** The strength word for each score. */
  scores: Record<PasswordScore, string>;
  /** The length rule, from the policy numbers. */
  length: (min: number, max: number) => string;
  long: (recommended: number) => string;
  case: string;
  digit: string;
  symbol: string;
  /** Shown instead of the length rule while the password is too short or too long. */
  tooShort: (missing: number) => string;
  tooLong: (over: number) => string;
  requirementMet: string;
  requirementNotMet: string;
  guessable: string;
  requirementHeading: string;
  hintsHeading: string;
  /** Read after each rule, for a screen reader. */
  met: string;
  notMet: string;
};

export const defaultPasswordStrengthLabels: PasswordStrengthLabels = {
  meter: 'Password strength',
  scores: { 0: 'Empty', 1: 'Weak', 2: 'Fair', 3: 'Good', 4: 'Strong' },
  length: (min, max) => `${min} to ${max} characters`,
  long: (recommended) => `${recommended} or more characters`,
  case: 'Uppercase and lowercase letters',
  digit: 'A number',
  symbol: 'A symbol',
  tooShort: (missing) => `${missing} more character${missing === 1 ? '' : 's'} needed`,
  tooLong: (over) => `${over} character${over === 1 ? '' : 's'} over the limit`,
  requirementMet: 'Requirement met',
  requirementNotMet: 'Requirement not met',
  guessable: 'Easy to guess',
  requirementHeading: 'Password requirement',
  hintsHeading: 'For a stronger password',
  met: 'met',
  notMet: 'not met',
};

export type PasswordStrengthProps = {
  password: string;
  policy?: PasswordPolicy;
  labels?: Partial<PasswordStrengthLabels>;
  /** Renders nothing while the password is empty. */
  quietWhenEmpty?: boolean;
  /** Milliseconds of no typing before the live region speaks. Defaults to 700. */
  announceDelay?: number;
  id?: string;
};

function Rule({ met, text, l }: { met: boolean; text: string; l: PasswordStrengthLabels }) {
  return (
    <li {...stylex.props(s.item)}>
      <span aria-hidden="true" {...stylex.props(s.glyph, met ? s.met : null)}>
        {met ? '✓' : '·'}
      </span>
      <span>{text}</span>
      <span {...stylex.props(x.sr)}>{met ? l.met : l.notMet}</span>
    </li>
  );
}

export function PasswordStrength({ password, policy, labels, quietWhenEmpty, announceDelay = 700, id }: PasswordStrengthProps) {
  const l = { ...defaultPasswordStrengthLabels, ...labels, scores: { ...defaultPasswordStrengthLabels.scores, ...labels?.scores } };
  const { minLength = 8, maxLength = 128, recommendedLength = 15 } = policy ?? {};
  const strength = useMemo(() => passwordStrength(password, policy), [password, policy]);
  const word = l.scores[strength.score];
  const announcement = strength.lengthState === 'empty' ? '' : `${l.meter}: ${word}`;
  const [spoken, setSpoken] = useState('');
  useEffect(() => {
    if (!announcement) {
      setSpoken('');
      return;
    }
    const timer = setTimeout(() => setSpoken(announcement), announceDelay);
    return () => clearTimeout(timer);
  }, [announcement, announceDelay]);

  if (quietWhenEmpty && !password) return null;
  const rule = (ruleId: PasswordRuleId) => strength.rules.find((r) => r.id === ruleId)?.met ?? false;
  const lengthText =
    strength.lengthState === 'too-short'
      ? l.tooShort(minLength - strength.characters)
      : strength.lengthState === 'too-long'
        ? l.tooLong(strength.characters - maxLength)
        : l.length(minLength, maxLength);
  const hints: [PasswordRuleId, string][] = [
    ['long', l.long(recommendedLength)],
    ['case', l.case],
    ['digit', l.digit],
    ['symbol', l.symbol],
  ];
  return (
    <div id={id} {...stylex.props(s.root)}>
      <Meter aria-label={l.meter} value={strength.score} minValue={0} maxValue={4} valueLabel={word}>
        <span {...stylex.props(s.segments)}>
          {[1, 2, 3, 4].map((segment) => (
            <span key={segment} {...stylex.props(s.segment, segment <= strength.score && strength.score > 0 && tone[strength.score as 1 | 2 | 3 | 4])} />
          ))}
        </span>
      </Meter>
      <span {...stylex.props(s.line)}>
        <span {...stylex.props(s.word)}>{word}</span>
        {strength.lengthState !== 'empty' && <span {...stylex.props(strength.acceptable ? s.met : s.unmet)}>{strength.acceptable ? l.requirementMet : l.requirementNotMet}</span>}
      </span>
      {strength.guessable && <p {...stylex.props(s.warn)}>{l.guessable}</p>}
      <p {...stylex.props(s.heading)}>{l.requirementHeading}</p>
      <ul {...stylex.props(s.list)}>
        <Rule met={rule('length')} text={lengthText} l={l} />
      </ul>
      <p {...stylex.props(s.heading)}>{l.hintsHeading}</p>
      <ul {...stylex.props(s.list)}>
        {hints.map(([ruleId, text]) => (
          <Rule key={ruleId} met={rule(ruleId)} text={text} l={l} />
        ))}
      </ul>
      <span role="status" aria-live="polite" {...stylex.props(x.sr)}>
        {spoken}
      </span>
    </div>
  );
}
