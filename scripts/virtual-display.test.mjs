import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const helper = new URL('./virtual-display.sh', import.meta.url).pathname;

function fixture(payload, setup = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'rice-ui-display-'));
  let completed = false;
  try {
    setup(root);
    const syntax = spawnSync('bash', ['-n'], { input: payload, encoding: 'utf8' });
    assert.equal(syntax.status, 0, syntax.stderr);
    const result = spawnSync('bash', ['-c', payload, 'display-fixture', helper, root], {
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 1024 * 1024,
    });
    completed = result.status === 0;
    if (!completed) result.stderr += `\nRetained failed fixture: ${root}\n`;
    return result;
  } finally {
    if (completed) rmSync(root, { recursive: true, force: true });
  }
}

test('a reaped unregistered child is refused without another numeric signal', {
  skip: process.platform === 'win32',
}, (t) => {
  const result = fixture(`set -euo pipefail
WORK=$2
source "$1"
true &
reaped=$!
wait "$reaped"
PIDS+=("$reaped")
kill() { printf '%s\\n' "$*" >> "$WORK/signals"; }
rc=0
vd_reap || rc=$?
if [ -e "$WORK/signals" ]; then cat "$WORK/signals"; exit 23; fi
[ "$rc" -ne 0 ]
`);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  t.diagnostic(result.stdout.trim());
});

test('held display ownership stops a retained descendant and leaves another owner running', {
  skip: process.platform !== 'linux',
}, (t) => {
  const result = fixture(
    `set -euo pipefail
WORK=$2
source "$1"
trap 'vd_reap' EXIT
# The leaf ignores TERM, so it is always escalated to KILL; a short grace keeps the fixture inside its budget.
export VD_TERM_GRACE_SECONDS=1
vd_spawn foreign bash -c 'exec sleep 30'
foreign=$VD_OWNER
vd_spawn retained bash "$WORK/retained.sh" "$WORK"
retained=$VD_OWNER
for _ in {1..100}; do vd_running "$retained" || break; read -r -t 0.02 _ < /dev/null || true; done
[ -s "$WORK/descendant" ]
descendant=$(cat "$WORK/descendant")
vd_stop "$retained"
vd_running "$foreign"
if [ -e "/proc/$descendant/stat" ]; then
  state=$(ps -o stat= -p "$descendant")
  case "$state" in *Z*) ;; *) exit 24 ;; esac
fi
grep -q '^child-exit=7$' "$WORK/vd-owner-$retained/result"
vd_stop "$foreign"
vd_reap
trap - EXIT
`,
    (root) => {
      for (const [name, source] of [
        ['leaf.sh', 'trap "" TERM\nexec sleep 30\n'],
        ['retained.sh', 'bash "$1/leaf.sh" &\nprintf "%s\\n" "$!" > "$1/descendant"\nexit 7\n'],
      ]) {
        const script = join(root, name);
        writeFileSync(script, source);
        assert.equal(spawnSync('bash', ['-n', script]).status, 0);
      }
    },
  );
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  t.diagnostic(result.stdout.trim());
});

test('a member that exits slowly after TERM completes within the grace without KILL', {
  skip: process.platform !== 'linux',
}, (t) => {
  // Regression: on a loaded host Xwayland needed more than the former single 1 s wait after a clean TERM.
  const result = fixture(`set -euo pipefail
WORK=$2
source "$1"
vd_spawn slow bash -c 'trap "sleep 2; exit 0" TERM; sleep 30 & wait'
owner=$VD_OWNER
for _ in {1..100}; do vd_running "$owner" && break; sleep 0.02; done
vd_stop "$owner"
grep -qx term-complete "$WORK/vd-owner-$owner/result"
grep -qx 'child-exit=0' "$WORK/vd-owner-$owner/result"
`);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  t.diagnostic(result.stdout.trim());
});

test('an inventory refusal remains a cleanup failure after owned termination', {
  skip: process.platform !== 'linux',
}, (t) => {
  const result = fixture(
    `set -euo pipefail
WORK=$2
source "$1"
PATH="$WORK/bin:$PATH"
export PATH
vd_spawn inventory bash -c 'exec sleep 30'
owner=$VD_OWNER
rc=0
vd_stop "$owner" || rc=$?
[ "$rc" -ne 0 ]
grep -q 'inventory-refused' "$WORK/vd-owner-$owner/result"
`,
    (root) => {
      mkdirSync(join(root, 'bin'));
      const ps = join(root, 'bin', 'ps');
      writeFileSync(ps, '#!/bin/sh\nexit 71\n');
      chmodSync(ps, 0o700);
      assert.equal(spawnSync('sh', ['-n', ps]).status, 0);
    },
  );
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  t.diagnostic(result.stdout.trim());
});

test('the launched tool cannot write the anchor event descriptor', {
  skip: process.platform !== 'linux',
}, (t) => {
  const result = fixture(`set -euo pipefail
WORK=$2
source "$1"
trap 'vd_reap' EXIT
vd_spawn descriptor bash -c 'if [ -e /proc/self/fd/3 ]; then exit 23; fi; printf closed > "$1/descriptor"; exec sleep 30' child "$WORK"
owner=$VD_OWNER
for _ in {1..100}; do [ -s "$WORK/descriptor" ] && break; sleep 0.02; done
[ "$(cat "$WORK/descriptor")" = closed ]
vd_running "$owner"
vd_stop "$owner"
vd_reap
trap - EXIT
`);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  t.diagnostic(result.stdout.trim());
});
