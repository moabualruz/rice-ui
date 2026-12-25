// bin-modes.mjs: make every built `bin` file of the packages executable. TypeScript writes it without the mode, and npm sets it only when the
// file is already there at install time, so the archive of a package would depend on whether its checkout was built before.
import { chmodSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function setBinModes(root) {
  const files = readdirSync(join(root, 'packages')).flatMap((dir) => {
    const { bin = {} } = JSON.parse(readFileSync(join(root, 'packages', dir, 'package.json'), 'utf8'));
    return (typeof bin === 'string' ? [bin] : Object.values(bin)).map((file) => join(root, 'packages', dir, file));
  });
  for (const file of files) chmodSync(file, 0o755);
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) setBinModes(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
