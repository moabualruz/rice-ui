import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const digest = (value) => createHash('sha256').update(value).digest('hex');

export function prepareCache(env = process.env) {
  for (const name of ['GITHUB_WORKSPACE', 'GITHUB_OUTPUT', 'GITHUB_ENV']) {
    if (!env[name] || !isAbsolute(env[name]) || /[\r\n]/.test(env[name])) throw new Error(`invalid ${name}`);
  }
  const npm = spawnSync('npm', ['--version'], { env, encoding: 'utf8' });
  if (npm.status !== 0 || !/^\d+\.\d+\.\d+$/.test(npm.stdout.trim())) throw new Error('npm version unavailable');
  const lock = readFileSync(join(env.GITHUB_WORKSPACE, 'package-lock.json'));
  const platform = readFileSync(join(env.GITHUB_WORKSPACE, '.github/workflows/ci.yml'));
  if (lstatSync(env.GITHUB_WORKSPACE).isSymbolicLink()) throw new Error('shared workspace symlink refused');
  const cache = join(env.GITHUB_WORKSPACE, '.npm-download-cache');
  // The provider versions its archive by this stable relative path; the container workspace isolates each writer.
  const path = '.npm-download-cache/_cacache';
  const content = join(cache, '_cacache');
  mkdirSync(cache);
  mkdirSync(content);
  const key = `rice-ui-npm-content-v1-${process.platform}-${process.arch}-node${process.versions.node}-npm${npm.stdout.trim()}-${digest(platform)}-${digest(lock)}`;
  appendFileSync(env.GITHUB_ENV, `NPM_CONFIG_CACHE=${cache}\nnpm_config_cache=${cache}\n`);
  appendFileSync(env.GITHUB_OUTPUT, `path=${path}\nkey=${key}\n`);
  return { cache, path, content, key };
}

export function checkCache(cache) {
  if (!cache || !isAbsolute(cache) || /[\r\n]/.test(cache)) throw new Error('invalid npm cache directory');
  const root = join(cache, '_cacache');
  if (lstatSync(root).isSymbolicLink() || !lstatSync(root).isDirectory()) throw new Error('cache content root refused');
  const sensitive = /auth|cookie|token|password|secret|credential|api[-_]?key/i;
  const checkURL = (value, base) => {
    let url;
    try {
      url = new URL(value, base);
    } catch {
      throw new Error('invalid cache URL refused');
    }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid cache URL refused');
    // Download cache exports never need signed queries or fragments, regardless of the credential parameter's spelling.
    if (url.username || url.password || url.search || url.hash) throw new Error('credential-bearing cache URL refused');
  };
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (lstatSync(path).isSymbolicLink()) throw new Error('cache symlink refused');
      if (entry.isDirectory()) walk(path);
      else if (path.startsWith(join(root, 'index-v5'))) {
        for (const line of readFileSync(path, 'utf8').split('\n').filter(Boolean)) {
          let record;
          try {
            if (!line.includes('\t')) throw new Error();
            record = JSON.parse(line.slice(line.indexOf('\t') + 1));
            if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error();
          } catch {
            throw new Error('invalid cache index entry refused');
          }
          const metadata = record.metadata ?? {};
          if (typeof metadata !== 'object' || Array.isArray(metadata)) throw new Error('invalid cache metadata shape refused');
          if (Object.keys(metadata).some((name) => sensitive.test(name))) throw new Error('credential-bearing cache metadata refused');
          for (const headers of [metadata.reqHeaders, metadata.resHeaders]) {
            if (headers != null && (typeof headers !== 'object' || Array.isArray(headers) || Object.values(headers).some((value) => typeof value !== 'string'))) {
              throw new Error('invalid cache header map refused');
            }
            if (Object.keys(headers ?? {}).some((name) => sensitive.test(name))) throw new Error('credential-bearing cache metadata refused');
          }
          if (metadata.url) checkURL(metadata.url);
          for (const [name, value] of Object.entries(metadata.resHeaders ?? {})) {
            if (name.toLowerCase() === 'location') checkURL(value, metadata.url ?? 'https://cache.invalid/');
            if (name.toLowerCase() === 'link') {
              const links = [...value.matchAll(/<([^>]+)>/g)];
              if (links.length === 0) throw new Error('invalid cache link metadata refused');
              for (const link of links) checkURL(link[1], metadata.url ?? 'https://cache.invalid/');
            }
          }
          if (record.key != null && typeof record.key !== 'string') throw new Error('invalid cache index key refused');
          const keyedURL = record.key?.match(/https?:\/\/\S+$/)?.[0];
          if (keyedURL) checkURL(keyedURL);
        }
      }
    }
  };
  for (const entry of readdirSync(root)) {
    if (!['content-v2', 'index-v5', 'tmp'].includes(entry)) throw new Error('unexpected cache content refused');
  }
  walk(root);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3 || !['prepare', 'check'].includes(process.argv[2])) throw new Error('usage: node scripts/npm-download-cache.mjs prepare|check');
    if (process.argv[2] === 'prepare') prepareCache();
    else checkCache(process.env.NPM_CONFIG_CACHE);
    console.log(`npm-download-cache: ${process.argv[2]} passed`);
  } catch (error) {
    console.error(`npm-download-cache: ${error.message}`);
    process.exitCode = 1;
  }
}
