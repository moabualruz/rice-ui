#!/usr/bin/env node
// Component convention checks (UIF component contract, ticket 09). A static scan of the web and native
// source, not a type-aware analysis, so its limits are stated here and in packages/web/manifest/README.md:
//
//   color-literal       a hex, rgb(), rgba(), hsl(), hsla(), oklch(), oklab(), lab() or color() literal, or a
//                       bare named color as a style value, outside the token packages (components take
//                       every color from the generated tokens);
//   inner-html          dangerouslySetInnerHTML anywhere;
//   physical-property   a physical style key where a logical one exists: marginLeft, marginRight,
//                       paddingLeft, paddingRight, borderLeft*, borderRight*, left, right, a textAlign of
//                       left or right, a physical corner radius, float (use the inline-start/end forms);
//   dropped-shorthand   border, a border of one side, background or animation as one value. The StyleX compiler drops them
//                       without a word (0.19.1), so nothing is drawn; write the width, style and color;
//   hard-coded-label    a JSX text node with words, or a string literal on aria-label, accessibilityLabel,
//                       title, alt, placeholder, accessibilityHint, that is not a prop or a default value.
//                       User-visible strings arrive through props (a `labels` prop) with English defaults.
//                       Heuristic: a sprite id that is valid hex (#add) reads as a color, and it does not see text built inside expressions, template literals passed as
//                       props, or strings in other modules, and it can flag a word that is not user-visible.
//
// A line (or the line above it) with `convention-ok: <reason>` is exempt and counted in the report; the
// reason is mandatory. Test files, stories and the generated token files are not scanned.
//
//   node scripts/check-conventions.mjs [--root <dir>] [<scan dir>...]
// Exit 0 when clean, 1 on findings, 2 on a usage error.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_SCAN = ['packages/web/src', 'packages/native/src', 'packages/editors/src/web', 'packages/editors/src/native'];
const SKIP = /\.(test|stories|spec)\.(ts|tsx)$|\/test\//;

const NAMED = 'white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|cyan|magenta|silver|gold|navy|teal|maroon|lime|olive|aqua|fuchsia';
const RULES = [
  {
    id: 'color-literal',
    test: (line) =>
      /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/.test(line) ||
      /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/.test(line) ||
      new RegExp(`:\\s*['"](?:${NAMED})['"]`, 'i').test(line),
    message: 'color literal; take the color from the generated tokens',
  },
  { id: 'inner-html', test: (line) => /dangerouslySetInnerHTML/.test(line), message: 'dangerouslySetInnerHTML is not allowed' },
  {
    id: 'physical-property',
    test: (line) =>
      /\b(?:margin|padding)(?:Left|Right)\b/.test(line) ||
      /\bborder(?:Left|Right)(?:Width|Style|Color)?\b/.test(line) ||
      /\b(?:left|right)\s*:/.test(line) ||
      /\btextAlign\s*:\s*['"](?:left|right)['"]/.test(line) ||
      /\bborder(?:Top|Bottom)(?:Left|Right)Radius\b/.test(line) ||
      /\bfloat\s*:/.test(line),
    message: 'physical style property; use the logical (inline-start/end) form',
  },
  {
    id: 'dropped-shorthand',
    test: (line) => /\b(?:border(?:Top|Bottom|Block|Inline|BlockStart|BlockEnd|InlineStart|InlineEnd)?|background|animation)\s*:\s*[`'"\d]/.test(line),
    message: 'StyleX drops this shorthand; write the longhands, such as borderInlineStartWidth, ...Style and ...Color',
  },
  {
    id: 'hard-coded-label',
    test: (line) => /\b(?:aria-label|accessibilityLabel|accessibilityHint|title|alt|placeholder)="[^"{}]*[A-Za-z]{2,}[^"{}]*"/.test(line) || jsxText(line),
    message: 'hard-coded user-visible string; take it from a prop (a `labels` prop with an English default)',
  },
];

// jsxText finds `>words<` on one line where the words are not an expression. Generic type arguments and
// arrows do not match because the text must be followed by `<` or `</`.
function jsxText(line) {
  for (const m of line.matchAll(/(?<![=-])>([^<>{}]*)</g)) {
    const text = m[1].trim();
    if (/[A-Za-z]{2,}/.test(text) && !/^[=&|?:;,.()[\]]|=>|\bextends\b|\bkeyof\b/.test(text)) return true;
  }
  return false;
}

// stripComments blanks block and line comments (keeping line numbers) so prose never trips a rule. A `//`
// inside a string (a URL) is left alone by requiring whitespace or line start before it.
export function stripComments(source) {
  const out = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return out
    .split('\n')
    .map((line) => line.replace(/(^|\s)\/\/.*$/, (m, lead) => lead + ' '.repeat(m.length - lead.length)))
    .join('\n');
}

export function scanSource(source, file = '(source)') {
  const findings = [];
  const exempt = [];
  const raw = source.split('\n');
  const clean = stripComments(source).split('\n');
  clean.forEach((line, i) => {
    for (const rule of RULES) {
      if (!rule.test(line)) continue;
      const note = [raw[i], raw[i - 1] ?? ''].map((l) => /convention-ok:\s*(\S.*)$/.exec(l)).find(Boolean);
      const entry = { file, line: i + 1, rule: rule.id, message: rule.message, text: raw[i].trim() };
      if (note) exempt.push({ ...entry, reason: note[1].trim() });
      else findings.push(entry);
    }
  });
  return { findings, exempt };
}

function* walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (/\.(ts|tsx)$/.test(name) && !SKIP.test(path.replaceAll('\\', '/'))) yield path;
  }
}

export function scanDirs(root, dirs = DEFAULT_SCAN) {
  const all = { findings: [], exempt: [], files: 0 };
  for (const dir of dirs) {
    const abs = resolve(root, dir);
    if (!existsSync(abs)) throw new Error(`scan directory not found: ${dir}`);
    for (const file of walk(abs)) {
      const { findings, exempt } = scanSource(readFileSync(file, 'utf8'), relative(root, file));
      all.findings.push(...findings);
      all.exempt.push(...exempt);
      all.files += 1;
    }
  }
  return all;
}

function main(argv) {
  const args = [...argv];
  const rootIndex = args.indexOf('--root');
  let root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  if (rootIndex >= 0) {
    root = resolve(args[rootIndex + 1] ?? '');
    args.splice(rootIndex, 2);
  }
  let result;
  try {
    result = scanDirs(root, args.length > 0 ? args : DEFAULT_SCAN);
  } catch (error) {
    console.error(`check-conventions: ${error.message}`);
    return 2;
  }
  for (const f of result.findings) console.error(`${f.file}:${f.line}: ${f.rule}: ${f.message}\n    ${f.text}`);
  console.log(`check-conventions: ${result.files} files, ${result.findings.length} findings, ${result.exempt.length} exemptions with a reason`);
  return result.findings.length > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
