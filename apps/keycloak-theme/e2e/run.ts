import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// npm run proof:keycloak: build the theme and its jars (Keycloakify needs Apache Maven for the jar; run under
// `mise exec maven@3.9.11 --` when mvn is not on PATH), then run the Playwright proof against a disposable Keycloak.
const app = fileURLToPath(new URL('..', import.meta.url));
const run = (command: string, args: string[]) => {
  const result = spawnSync(command, args, { cwd: app, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
};
if (!process.env.RICE_KEYCLOAK_SKIP_BUILD) {
  if (spawnSync('mvn', ['-v'], { stdio: 'ignore' }).status !== 0) {
    console.error('keycloak-proof: Apache Maven is required for the theme jar; run `mise exec maven@3.9.11 -- npm run proof:keycloak`');
    process.exit(1);
  }
  run('npx', ['vite', 'build']);
  run('npx', ['keycloakify', 'build']);
}
run('npx', ['playwright', 'test', '-c', 'playwright.config.ts', ...process.argv.slice(2)]);
