import { type ChildProcess, execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { basename, dirname } from 'node:path';

// A disposable Keycloak for the real-Keycloak proof (docs/auth.md). One container per run, named
// riceui-kc-<random>, bound to 127.0.0.1 on a free port, with the theme jar mounted read only. It never touches another
// container. Fails closed: no container runtime or no jar is an error, not a skip.
//
// RICE_KEYCLOAK_SSH=<host> runs the container on that host instead (docker through ssh, the jar copied in, and an ssh
// tunnel from the same loopback port here), so the issuer stays http://127.0.0.1:<port> for the loopback-only checks.

export const KEYCLOAK_IMAGE = process.env.RICE_KEYCLOAK_IMAGE ?? 'quay.io/keycloak/keycloak:26.8.2';
const CONTEXT = process.env.RICE_KEYCLOAK_DOCKER_CONTEXT ?? 'desktop-linux';
// The bootstrap admin exists only inside this throwaway container, reachable on loopback for the length of the run.
export const ADMIN = { username: 'admin', password: `proof-${randomBytes(9).toString('base64url')}` };

const REMOTE = process.env.RICE_KEYCLOAK_SSH;
let tunnel: ChildProcess | undefined;

const dockerCommand = (args: string[]): [string, string[]] => (REMOTE ? ['ssh', [REMOTE, 'docker', '--context', CONTEXT, ...args]] : ['docker', ['--context', CONTEXT, ...args]]);

const docker = (args: string[], options: { capture?: boolean; input?: Buffer } = {}) => {
  const [command, argv] = dockerCommand(args);
  const result = spawnSync(command, argv, { encoding: 'utf8', input: options.input, maxBuffer: 64 * 1024 * 1024, stdio: [options.input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
  if (result.error) throw new Error(`keycloak-proof: docker unavailable (${(result.error as NodeJS.ErrnoException).code ?? 'spawn'})`);
  if (result.status !== 0)
    throw new Error(`keycloak-proof: docker ${args[0]} failed with status ${result.status}: ${String(result.stderr).trim().split('\n')[0]?.slice(0, 200) ?? ''}`);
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
    'create',
    '--name',
    name,
    '-p',
    `127.0.0.1:${port}:8080`,
    '-e',
    `KC_BOOTSTRAP_ADMIN_USERNAME=${ADMIN.username}`,
    '-e',
    `KC_BOOTSTRAP_ADMIN_PASSWORD=${ADMIN.password}`,
    // Keycloak 25 and earlier read the admin bootstrap from these names.
    '-e',
    `KEYCLOAK_ADMIN=${ADMIN.username}`,
    '-e',
    `KEYCLOAK_ADMIN_PASSWORD=${ADMIN.password}`,
    KEYCLOAK_IMAGE,
    'start-dev',
    '--features=recovery-codes',
  ]);
  try {
    // The jar goes in as a tar stream, so the same path works for a local and a remote engine. macOS tar would carry the
    // com.apple.provenance attribute, which the Linux engine refuses, so extended attributes stay out.
    const archive = execFileSync(
      'tar',
      ['--no-xattrs', '--no-mac-metadata', '-cf', '-', '-C', dirname(jarPath), '-s', `/${basename(jarPath)}/rice-theme.jar/`, basename(jarPath)],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    docker(['cp', '-', `${name}:/opt/keycloak/providers/`], { input: archive });
    docker(['start', name]);
    if (REMOTE) tunnel = spawn('ssh', ['-N', '-o', 'ExitOnForwardFailure=yes', '-L', `127.0.0.1:${port}:127.0.0.1:${port}`, REMOTE], { stdio: 'ignore' });
  } catch (error) {
    stopKeycloak(name);
    throw error;
  }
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
  tunnel?.kill();
  tunnel = undefined;
  const [command, argv] = dockerCommand(['rm', '-f', name]);
  spawnSync(command, argv, { stdio: 'ignore' });
}

export function containerRuntimeAvailable(): boolean {
  try {
    const [command, argv] = dockerCommand(['version', '--format', '{{.Server.Version}}']);
    execFileSync(command, argv, { stdio: 'pipe' });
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
