import { execFileSync } from 'node:child_process';
import { devNull } from 'node:os';

// A hook can supply an unrelated index, object store, config or worktree. Inherit only PATH.
export function localGit(cwd, ...args) {
  return execFileSync('git', ['-c', `core.hooksPath=${devNull}`, '-c', 'core.fsmonitor=false', ...args], {
    cwd,
    maxBuffer: 16 * 1024 * 1024,
    env: {
      PATH: process.env.PATH,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: devNull,
      GIT_NO_LAZY_FETCH: '1',
      GIT_ALLOW_PROTOCOL: '',
      GIT_NO_REPLACE_OBJECTS: '1',
      GIT_OPTIONAL_LOCKS: '0',
      GIT_TERMINAL_PROMPT: '0',
    },
  });
}
