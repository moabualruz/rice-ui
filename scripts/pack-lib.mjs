// pack-lib.mjs: the pure parts of scripts/pack-check.mjs, so they can be tested without packing anything.

// globToRegExp: `*` matches within a path segment, `**` across segments (and an optional following slash).
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      re += '.*';
      i++;
      if (glob[i + 1] === '/') i++;
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

// checkFileList compares a tarball's file list with its allow-list entry: every file must match an allowed pattern,
// every required file must be present. Returns the problems as strings (empty when the tarball is acceptable).
export function checkFileList(name, files, rules) {
  if (!rules) return [`${name}: no entry in the allow-list`];
  const problems = [];
  const allowed = rules.allowed.map(globToRegExp);
  for (const f of files) if (!allowed.some((re) => re.test(f))) problems.push(`${name}: unexpected file in the tarball: ${f}`);
  for (const f of rules.required) if (!files.includes(f)) problems.push(`${name}: required file missing from the tarball: ${f}`);
  return problems;
}
