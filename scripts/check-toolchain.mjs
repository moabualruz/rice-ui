#!/usr/bin/env node
// Toolchain parity guard (ui01). rice-ui and the products that consume it (first Rice Observe) test and build the
// catalog with one pinned toolchain. This fails when:
//   1. a workspace (or the root) declares a TOOLCHAIN package with any spec other than the exact pin;
//   2. the lockfile resolves a TOOLCHAIN package to another version, in any copy;
//   3. the locked vitest, or the locked @vitest/coverage-v8, has a peer range the locked vite or vitest breaks;
//   4. the Storybook recipe (packages/web/.storybook/main.ts) lost an invariant a product relies on, today the
//      single-stylesheet build (`cssCodeSplit: false`) and a `stories` glob on one line.
// `--recipe <main.ts>` compares a product's Storybook main file with the recipe: only the `stories` glob and whole-line
// comments may differ. Node only, no dependencies; checkToolchain() and recipeDiff() are pure and tested in
// scripts/check-toolchain.test.mjs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { satisfies } from './check-pins.mjs';

// The versions Rice Observe's web/ package.json and lock resolve (wayfinder decision 04). A product that consumes the
// recipe pins the same set; bump these together with the products.
export const TOOLCHAIN = {
  vitest: '5.0.3',
  '@vitest/coverage-v8': '5.0.3',
  '@testing-library/react': '16.3.3',
  storybook: '10.6.2',
  '@storybook/react-vite': '10.6.2',
  '@storybook/addon-a11y': '10.6.2',
};

const VITE_VULNERABLE_VERSIONS = ['8.3.0', '8.3.1', '8.3.2'];

export const RECIPE_PATH = 'packages/web/.storybook/main.ts';
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const STORIES_LINE = /^\s*stories:\s*\[[^\]\n]*\],?\s*$/;

// recipeLines is the code of a Storybook main file: whole-line comments and blank lines dropped, the single
// `stories` line replaced by a placeholder. It returns undefined when there is not exactly one such line.
function recipeLines(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '' && !/^\s*\/\//.test(line));
  const stories = lines.filter((line) => STORIES_LINE.test(line));
  if (stories.length !== 1) return undefined;
  return lines.map((line) => (STORIES_LINE.test(line) ? '  stories: [<product story glob>],' : line));
}

/**
 * recipeDiff compares a product's Storybook main file with the recipe. Returns the problems, empty when the product
 * differs only in its `stories` glob and comments.
 */
export function recipeDiff(recipeText, productText) {
  const recipe = recipeLines(recipeText);
  const product = recipeLines(productText);
  const errors = [];
  if (!recipe) errors.push('the recipe needs exactly one single-line `stories: [...]` entry');
  if (!product) errors.push('the product main file needs exactly one single-line `stories: [...]` entry');
  if (!recipe || !product) return errors;
  const missing = recipe.filter((line) => !product.includes(line));
  const extra = product.filter((line) => !recipe.includes(line));
  for (const line of missing) errors.push(`recipe line missing from the product: ${line.trim()}`);
  for (const line of extra) errors.push(`product line not in the recipe: ${line.trim()}`);
  if (errors.length === 0 && recipe.join('\n') !== product.join('\n')) errors.push('the product reorders the recipe lines');
  return errors;
}

function lockCopies(lock, name) {
  const found = [];
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`)) found.push({ path, entry });
  }
  return found;
}

/**
 * checkToolchain is pure. input: { rootPackage, workspaces: [{ path, package }], lock, recipe }.
 * Returns { errors: string[] }.
 */
export function checkToolchain({ rootPackage, workspaces = [], lock, recipe }) {
  const errors = [];
  const declared = [{ path: '(root)', package: rootPackage }, ...workspaces];
  for (const { path, package: pkg } of declared) {
    for (const field of DEPENDENCY_FIELDS) {
      const spec = pkg?.[field]?.vite;
      if (spec === undefined) continue;
      const membership = VITE_VULNERABLE_VERSIONS.map((version) => satisfies(version, spec, { unknown: null }));
      const vulnerableVersion = VITE_VULNERABLE_VERSIONS.findLast((_, index) => membership[index] === true);
      if (vulnerableVersion) {
        errors.push(`${path}: ${field}.vite admits vulnerable version ${vulnerableVersion}`);
      } else if (membership.includes(null)) {
        errors.push(`${path}: ${field}.vite cannot be checked for vulnerable versions: "${spec}"`);
      }
    }
    for (const field of DEPENDENCY_FIELDS) {
      for (const [name, spec] of Object.entries(pkg?.[field] ?? {})) {
        if (Object.hasOwn(TOOLCHAIN, name) && spec !== TOOLCHAIN[name]) {
          errors.push(`${path}: ${field}.${name} is "${spec}"; the toolchain pin is exactly "${TOOLCHAIN[name]}"`);
        }
      }
    }
  }
  for (const name of Object.keys(TOOLCHAIN)) {
    for (const { path, entry } of lockCopies(lock, name)) {
      if (entry.version !== TOOLCHAIN[name]) errors.push(`lockfile ${path} resolves ${name} ${entry.version}; the toolchain pin is ${TOOLCHAIN[name]}`);
    }
  }
  const viteCopies = lockCopies(lock, 'vite');
  for (const { path, entry } of viteCopies) {
    if (VITE_VULNERABLE_VERSIONS.includes(entry.version)) {
      errors.push(`lockfile ${path} resolves vulnerable vite ${entry.version}`);
    }
  }
  const vite = viteCopies.map(({ entry }) => entry.version);
  for (const { path, entry } of lockCopies(lock, 'vitest')) {
    for (const version of vite) {
      const range = entry.peerDependencies?.vite;
      if (range && !satisfies(version, range)) errors.push(`lockfile ${path} needs vite ${range}; the lockfile resolves vite ${version}`);
    }
  }
  for (const { path, entry } of lockCopies(lock, '@vitest/coverage-v8')) {
    const range = entry.peerDependencies?.vitest;
    if (range && range !== TOOLCHAIN.vitest) errors.push(`lockfile ${path} needs vitest ${range}; the toolchain pin is ${TOOLCHAIN.vitest}`);
  }
  if (recipe === undefined) {
    errors.push(`${RECIPE_PATH} is missing`);
  } else {
    if (!recipeLines(recipe)) errors.push(`${RECIPE_PATH} needs exactly one single-line \`stories: [...]\` entry`);
    if (!/cssCodeSplit:\s*false/.test(recipe)) {
      errors.push(
        `${RECIPE_PATH} must set build.cssCodeSplit to false: with code splitting the shared atomic StyleX rules land in one story chunk and the other stories render unstyled`,
      );
    }
  }
  return { errors };
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function loadCheckout(root) {
  const workspaces = [];
  for (const group of ['packages', 'apps']) {
    const dir = join(root, group);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name, 'package.json');
      if (entry.isDirectory() && existsSync(file)) workspaces.push({ path: `${group}/${entry.name}`, package: readJson(file) });
    }
  }
  const recipeFile = join(root, RECIPE_PATH);
  return {
    rootPackage: readJson(join(root, 'package.json')),
    workspaces,
    lock: readJson(join(root, 'package-lock.json')),
    recipe: existsSync(recipeFile) ? readFileSync(recipeFile, 'utf8') : undefined,
  };
}

function main(argv) {
  const rootIndex = argv.indexOf('--root');
  const root = resolve(rootIndex >= 0 ? argv[rootIndex + 1] : join(dirname(fileURLToPath(import.meta.url)), '..'));
  const recipeIndex = argv.indexOf('--recipe');
  if (recipeIndex >= 0) {
    const product = argv[recipeIndex + 1];
    if (!product || !existsSync(product) || !existsSync(join(root, RECIPE_PATH))) {
      console.error('check-toolchain: usage: --recipe <product .storybook/main.ts> [--root <rice-ui checkout>]');
      return 2;
    }
    const errors = recipeDiff(readFileSync(join(root, RECIPE_PATH), 'utf8'), readFileSync(product, 'utf8'));
    for (const error of errors) console.error(`check-toolchain: ${error}`);
    if (errors.length > 0) return 1;
    console.log('check-toolchain: the product Storybook main file differs from the recipe only in its stories glob');
    return 0;
  }
  let input;
  try {
    input = loadCheckout(root);
  } catch (error) {
    console.error(`check-toolchain: ${error.message}`);
    return 2;
  }
  const { errors } = checkToolchain(input);
  if (errors.length > 0) {
    for (const error of errors) console.error(`check-toolchain: ${error}`);
    console.error(`check-toolchain: ${errors.length} problem(s). The pins match the products that consume rice-ui; see "Toolchain pins" in AGENTS.md.`);
    return 1;
  }
  console.log(
    `check-toolchain: ok (${Object.entries(TOOLCHAIN)
      .map(([name, version]) => `${name} ${version}`)
      .join(', ')})`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
