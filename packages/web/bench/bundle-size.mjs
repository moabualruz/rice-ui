// Bundle size of the form-state libraries and the JSON Schema validator (ticket rice-ui-v1/15). Each entry is bundled
// with rolldown for the browser, minified, React external, and its gzip size is printed in bytes.
//   node bench/bundle-size.mjs
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { rolldown } from 'rolldown';

const ENTRIES = {
  baseline: ['export const x = 1;'],
  '@tanstack/react-form 1.33.5 (useForm)': ["export { useForm } from '@tanstack/react-form';"],
  'react-hook-form 7.90.0 (useForm, Controller)': ["export { useForm, Controller } from 'react-hook-form';"],
  '@hookform/resolvers 5.9.1 (standard-schema)': ["export { standardSchemaResolver } from '@hookform/resolvers/standard-schema';"],
  'ajv 8.20.0 (2020-12 draft, no formats)': ["import Ajv2020 from 'ajv/dist/2020.js'; export const make = () => new Ajv2020({ strict: false });"],
  '@cfworker/json-schema 4.1.1 (Validator)': ["export { Validator } from '@cfworker/json-schema';"],
};

// The entries live inside this package so bare imports resolve from its node_modules.
const dir = mkdtempSync(join(process.cwd(), 'bench', '.tmp-'));
const out = {};
try {
  for (const [name, lines] of Object.entries(ENTRIES)) {
    const entry = join(dir, `${Object.keys(out).length}.mjs`);
    writeFileSync(entry, `${lines.join('\n')}\n`);
    try {
      const bundle = await rolldown({ input: entry, external: ['react', 'react-dom', 'react/jsx-runtime'], cwd: process.cwd(), platform: 'browser', logLevel: 'silent' });
      const { output } = await bundle.generate({ format: 'esm', minify: true });
      const code = output[0].code;
      out[name] = { minified: Buffer.byteLength(code), gzip: gzipSync(code).length };
    } catch (error) {
      out[name] = { error: String(error.message ?? error).split('\n')[0] };
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(JSON.stringify(out, null, 2));
