import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

// flatLayers renames the layers `<name>.priority2` of StyleX to `<name>-2`. StyleX can only nest them below a prefix, and a
// bundler may move the statement of the empty first layer to the top of a product's sheet: that alone would place the whole
// parent, and so every rule of the kit, below the base rules that the product loads first (`button { font: inherit }`).
// StyleX writes assets/stylex.css in its own writeBundle, so this runs after it.
export function flatLayers(name: string): Plugin {
  return {
    name: 'rice-ui-flat-layers',
    apply: 'build',
    enforce: 'post',
    writeBundle: {
      order: 'post',
      sequential: true,
      handler({ dir }) {
        const sheet = join(dir ?? 'dist', 'assets', 'stylex.css');
        const css = readFileSync(sheet, 'utf8');
        if (!css.includes(`${name}.priority`)) throw new Error(`${sheet} holds no layer ${name}.priority to rename`);
        writeFileSync(sheet, css.replaceAll(`${name}.priority`, `${name}-`));
      },
    },
  };
}
