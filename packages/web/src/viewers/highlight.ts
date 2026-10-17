import type { Highlighter, HighlightToken, SyntaxKind } from './parts';

// createShikiHighlighter is the Highlighter for Diff backed by shiki 4.5.0 (MIT) with its JavaScript regular expression
// engine (no WebAssembly). shiki is an optional peer dependency: it is imported the first time a language is asked for, so a
// product that never highlights never loads it. Missing dependencies or exhausted budgets leave the code plain. Shiki's own colors are not used. Each token's TextMate scope is mapped to one of the five
// syntax kinds, and the kinds take the theme's syntax-* roles, so highlighted code follows the Rice themes, modes and
// contrast gate. A language shiki does not know returns undefined and the lines stay plain.

type Scope = { scopeName: string };
type Explained = { content: string; explanation?: { scopes: Scope[] }[] };
type Engine = {
  codeToTokens: (code: string, options: Record<string, unknown>) => { tokens: Explained[][] };
  loadLanguage: (...langs: string[]) => Promise<void>;
  getLoadedLanguages: () => string[];
};

const RULES: [RegExp, SyntaxKind][] = [
  [/^comment/, 'comment'],
  [/^string/, 'string'],
  [/^constant\.numeric/, 'number'],
  [/^constant\.(language|character|other)/, 'number'],
  [/^(keyword|storage|variable\.language|support\.type\.primitive)/, 'keyword'],
  [/^(entity\.name|support\.(function|class|type)|meta\.function-call|meta\.definition)/, 'name'],
];

/** kindOfScopes picks the kind of the most specific scope that has one. */
export function kindOfScopes(scopes: readonly string[]): SyntaxKind | undefined {
  for (let i = scopes.length - 1; i >= 0; i--) {
    for (const [pattern, kind] of RULES) if (pattern.test(scopes[i] as string)) return kind;
  }
  return undefined;
}

export type ShikiHighlighterOptions = {
  /** Languages loaded up front; others load on first use. */
  langs?: string[];
  /** Tokenization budget in milliseconds, clamped to 0.001..30000; defaults to 5000. */
  tokenizeTimeLimit?: number;
};

export function createShikiHighlighter(options: ShikiHighlighterOptions = {}): Highlighter {
  const budget = options.tokenizeTimeLimit;
  const tokenizeTimeLimit = budget !== undefined && Number.isFinite(budget) ? Math.min(30_000, Math.max(0.001, budget)) : 5_000;
  let engine: Promise<Engine> | undefined;
  const load = () => {
    engine ??= (async () => {
      const shiki = await import('shiki');
      const created = await shiki.createHighlighter({ themes: ['github-dark'], langs: options.langs ?? [], engine: shiki.createJavaScriptRegexEngine() });
      return created as unknown as Engine;
    })();
    return engine;
  };
  return async (lines, language) => {
    // The caller renders undefined as React text, never HTML. Bound work before loading grammars.
    if (lines.reduce((size, line) => size + line.length + 1, 0) > 2_000_000) return undefined;
    try {
      const h = await load();
      if (!h.getLoadedLanguages().includes(language)) {
        try {
          await h.loadLanguage(language);
        } catch {
          return undefined;
        }
      }
      const started = performance.now();
      const { tokens } = h.codeToTokens(lines.join('\n'), { lang: language, theme: 'github-dark', includeExplanation: 'scopeName', tokenizeTimeLimit });
      // Shiki does not expose stoppedEarly and can return partial tokens or throw when its grammar expires.
      // A whole-call budget also rejects any line that exhausted the per-line deadline.
      if (performance.now() - started >= tokenizeTimeLimit || tokens.length !== lines.length || tokens.some((line, i) => line.map((token) => token.content).join('') !== lines[i]))
        return undefined;
      return tokens.map((line) => {
        const out: HighlightToken[] = [];
        for (const token of line) {
          const kind = kindOfScopes((token.explanation ?? []).flatMap((e) => e.scopes.map((s) => s.scopeName)));
          const last = out[out.length - 1];
          if (last && last.kind === kind) last.text += token.content;
          else out.push(kind ? { text: token.content, kind } : { text: token.content });
        }
        return out;
      });
    } catch {
      return undefined;
    }
  };
}
