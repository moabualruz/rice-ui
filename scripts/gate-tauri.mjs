import { statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { runGate } from './gate.mjs';

const env = { ...process.env, PATH: `${homedir()}/.cargo/bin${delimiter}${process.env.PATH ?? ''}` };
console.log(`gate: Tauri native prerequisites (${process.platform}); runner=${process.env.RUNNER_NAME ?? 'local'}`);
const checkBinary = process.argv.length === 3 && process.argv[2] === '--check-binary';
if (process.argv.length > 2 && !checkBinary) {
  console.error('usage: node scripts/gate-tauri.mjs [--check-binary]');
  process.exit(2);
}
const packDirectory = resolve(process.env.RICE_UI_PACK_DIR ?? '.pack');
const target = process.env.CARGO_TARGET_DIR ?? join(packDirectory, 'fixtures', 'tauri', 'src-tauri', 'target');
const binary = join(target, 'release', 'replace-me-desktop');
if (checkBinary) {
  try {
    if (!statSync(binary).isFile()) throw new Error('not-a-file');
  } catch {
    console.error('gate: Tauri Release binary is missing or not a regular file');
    process.exit(1);
  }
}
const steps = checkBinary
  ? [['file', [binary]]]
  : [
      ['df', ['-h', process.cwd()]],
      ['rustc', ['--version']],
    ];
if (!checkBinary && process.platform === 'linux') steps.push(['pkg-config', ['--modversion', 'webkit2gtk-4.1']]);
process.exitCode = runGate(steps, { env });
