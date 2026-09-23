import { describe, expect, it } from 'vitest';

// StyleX 0.19 emits no CSS for the `background` shorthand, so `background: 'none'` silently leaves a
// button on the browser's grey and its text unreadable (the reality audit's Order view blocker, about
// 1.02:1). Use `backgroundColor` (and `backgroundImage` when needed). The acceptance harness
// (internal/accept) proves the rendered result; this lint names the line.

// Known offenders, owned by reality-plan lane L5, which replaces them with backgroundColor. The list only
// shrinks: a listed file that no longer uses the shorthand fails too, so the entry gets removed.
const KNOWN = ['views/ContextPanel.tsx', 'views/Order.tsx', 'views/ReleaseView.tsx'];

const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export function shorthandUses(src: string): number[] {
  return src.split('\n').flatMap((line, i) => (/^\s*background\s*:/.test(line) ? [i + 1] : []));
}

describe('StyleX background shorthand', () => {
  it('finds the shorthand and ignores the longhands', () => {
    expect(shorthandUses("a: {\n  background: 'none',\n  backgroundColor: 'red',\n}")).toEqual([2]);
  });

  it('is used only by the known offenders, and every known offender still uses it', () => {
    const offenders = Object.entries(sources)
      .filter(([, src]) => shorthandUses(src).length > 0)
      .map(([path]) => path.replace(/^\.\.\//, ''))
      .sort();
    expect(Object.keys(sources).length).toBeGreaterThan(10);
    expect(offenders).toEqual(KNOWN);
  });
});
