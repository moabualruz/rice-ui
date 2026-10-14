import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('the TalkBack tree reports clickable separately from long-clickable', { timeout: 5_000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'rice-talkback-tree-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const xml = join(root, 'tree.xml');
  await writeFile(
    xml,
    '<hierarchy><node text="Action" content-desc="Action row" clickable="true" long-clickable="false" bounds="[10,20][30,40]" />' +
      '<node text="Text" content-desc="Read-only row" clickable="false" long-clickable="true" bounds="[10,50][30,70]" /></hierarchy>',
  );
  await writeFile(
    join(root, 'adb'),
    '#!/bin/sh\ncase "$*" in\n"shell uiautomator dump /sdcard/ui.xml") exit 0 ;;\n"exec-out cat /sdcard/ui.xml") cat "$RICE_TREE_FIXTURE" ;;\n*) exit 67 ;;\nesac\n',
    { mode: 0o755 },
  );
  const actual = execFileSync('bash', [new URL('../apps/native-playground/a11y/android-talkback.sh', import.meta.url).pathname, 'tree'], {
    env: { ...process.env, PATH: `${root}:${process.env.PATH}`, ANDROID_SERIAL: 'emulator-owned-fixture', ANDROID_HOME: '', RICE_TREE_FIXTURE: xml },
    encoding: 'utf8',
    timeout: 3_000,
  });
  assert.deepEqual(actual.trim().split('\n'), ['[10,20][30,40]\ttext=Action\tdesc=Action row\tclickable=true', '[10,50][30,70]\ttext=Text\tdesc=Read-only row\tclickable=false']);
});
