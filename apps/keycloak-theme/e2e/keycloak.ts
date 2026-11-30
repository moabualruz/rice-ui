import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';

// A disposable Keycloak for the real-Keycloak proof (docs/auth.md). One container per run, named
// riceui-kc-<random>, bound to 127.0.0.1 on a free port, with the theme jar mounted read only. It never touches another
// container. Fails closed: no container runtime or no jar is an error, not a skip.

export const KEYCLOAK_IMAGE = process.env.RICE_KEYCLOAK_IMAGE ?? 'quay.io/keycloak/keycloak:26.8.2';
const CONTEXT = process.env.RICE_KEYCLOAK_DOCKER_CONTEXT ?? 'desktop-linux';
// The bootstrap admin exists only inside this throwaway container, reachable on loopback for the length of the run.
export const ADMIN = { username: 'admin', password: `proof-${randomBytes(9).toString('base64url')}` };

const docker = (args: string[], options: { capture?: boolean } = {}) => {
  const result = spawnSync('docker', ['--context', CONTEXT, ...args], { encoding: 'utf8', stdio: options.capture ? 'pipe' : ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw new Error(`keycloak-proof: docker unavailable (${(result.error as NodeJS.ErrnoException).code ?? 'spawn'})`);
  if (result.status !== 0) throw new Error(`keycloak-proof: docker ${args[0]} failed with status ${result.status}`);
  return result.stdout.trim();
};

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(new Error('keycloak-proof: no port'))));
    });
  });
}

export type KeycloakInstance = { name: string; baseUrl: string; version: string; adminPassword: string };

export async function startKeycloak(jarPath: string): Promise<KeycloakInstance> {
  if (!existsSync(jarPath)) throw new Error('keycloak-proof: theme jar missing; run the keycloak theme build first');
  const port = await freePort();
  const name = `riceui-kc-${randomBytes(4).toString('hex')}`;
  docker([
    'run',
    '-d',
    '--rm',
    '--name',
    name,
    '-p',
    `127.0.0.1:${port}:8080`,
    '-v',
    `${jarPath}:/opt/keycloak/providers/rice-theme.jar:ro`,
    '-e',
    `KC_BOOTSTRAP_ADMIN_USERNAME=${ADMIN.username}`,
    '-e',
    `KC_BOOTSTRAP_ADMIN_PASSWORD=${ADMIN.password}`,
    KEYCLOAK_IMAGE,
    'start-dev',
    '--features=recovery-codes',
  ]);
  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 180_000;
  for (;;) {
    try {
      const response = await fetch(`${baseUrl}/realms/master`);
      if (response.ok) break;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) {
      stopKeycloak(name);
      throw new Error('keycloak-proof: Keycloak did not start within 180 s');
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  const info = await adminClient(baseUrl, ADMIN.password).call<{ systemInfo: { version: string } }>('GET', '', undefined, '/admin/serverinfo');
  return { name, baseUrl, version: info.systemInfo.version, adminPassword: ADMIN.password };
}

export function stopKeycloak(name: string): void {
  if (!/^riceui-kc-[0-9a-f]{8}$/.test(name)) throw new Error('keycloak-proof: refusing to stop a container this run did not start');
  spawnSync('docker', ['--context', CONTEXT, 'rm', '-f', name], { stdio: 'ignore' });
}

export function containerRuntimeAvailable(): boolean {
  try {
    execFileSync('docker', ['--context', CONTEXT, 'version', '--format', '{{.Server.Version}}'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

/** A minimal admin REST client for the fixtures. Errors carry the path and status only. */
export function adminClient(baseUrl: string, password: string) {
  let token: string | undefined;
  async function login() {
    const body = new URLSearchParams({ client_id: 'admin-cli', username: ADMIN.username, password, grant_type: 'password' });
    const response = await fetch(`${baseUrl}/realms/master/protocol/openid-connect/token`, { method: 'POST', body });
    if (!response.ok) throw new Error(`keycloak-proof: admin login ${response.status}`);
    token = ((await response.json()) as { access_token: string }).access_token;
  }
  async function call<T = unknown>(method: string, path: string, body?: unknown, prefix = '/admin/realms'): Promise<T> {
    if (!token) await login();
    const send = () =>
      fetch(`${baseUrl}${prefix}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    let response = await send();
    if (response.status === 401) {
      await login();
      response = await send();
    }
    if (!response.ok) {
      // Keycloak's error key (never a value) helps a fixture author; the body is otherwise dropped.
      const key = await response.json().then(
        (b: { errorMessage?: unknown; error?: unknown }) => String(b.errorMessage ?? b.error ?? '').slice(0, 120),
        () => '',
      );
      throw new Error(`keycloak-proof: ${method} ${path.split('?')[0]} ${response.status} ${key}`.trim());
    }
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
  return { call };
}

export type AdminClient = ReturnType<typeof adminClient>;
