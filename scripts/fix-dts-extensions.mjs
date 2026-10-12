// fix-dts-extensions.mjs DIR: make the relative specifiers in the emitted declaration files resolvable by Node's ESM
// rules (ticket rice-ui-v1/06). tsc leaves `./x`, `./x.ts` and `./x.tsx` in .d.ts files (rewriteRelativeImportExtensions
// only rewrites the JavaScript), which `moduleResolution: node16` consumers cannot resolve. Each relative specifier
// is rewritten to the sibling `.js` form: ./x.ts(x) -> ./x.js, ./x -> ./x.js when x.d.ts exists, ./x -> ./x/index.js
// when x/index.d.ts exists. Specifiers that resolve to neither stay and make the run fail.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
let changed = 0;
const unresolved = [];

function rewrite(file, spec) {
  if (/\.(js|mjs|cjs|json|css)$/.test(spec)) return spec;
  const stem = spec.replace(/\.tsx?$/, '');
  const base = resolve(dirname(file), stem);
  if (existsSync(`${base}.d.ts`)) return `${stem}.js`;
  if (existsSync(join(base, 'index.d.ts'))) return `${stem}/index.js`;
  unresolved.push(`${file}: ${spec}`);
  return spec;
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.d.ts')) {
      const before = readFileSync(path, 'utf8');
      const after = before.replace(/(\b(?:from|import)\s*\(?\s*)(['"])(\.{1,2}\/[^'"]*)\2/g, (_m, lead, q, spec) => `${lead}${q}${rewrite(path, spec)}${q}`);
      if (after !== before) {
        writeFileSync(path, after);
        changed++;
      }
    }
  }
}
walk(root);
console.log(`fix-dts-extensions: ${changed} declaration file(s) rewritten under ${root}`);
if (unresolved.length > 0) {
  console.error(`fix-dts-extensions: ${unresolved.length} specifier(s) resolve to no declaration file:\n  ${unresolved.join('\n  ')}`);
  process.exit(1);
}
