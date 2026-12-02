import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { adminClient, containerRuntimeAvailable, KEYCLOAK_IMAGE, startKeycloak, stopKeycloak } from './keycloak.ts';
import { seedRealms } from './realms.ts';

// Keycloak 22 to 25 read the theme from its own jar; 11 to 21 and 26 and later from the other (Keycloakify).
function jarFor(image: string): string {
  const major = Number(/:(\d+)\./.exec(image)?.[1] ?? 26);
  const name = major >= 22 && major <= 25 ? 'keycloak-theme-for-kc-22-to-25.jar' : 'keycloak-theme-for-kc-all-other-versions.jar';
  return fileURLToPath(new URL(`../dist_keycloak/${name}`, import.meta.url));
}

export default async function globalSetup() {
  if (!containerRuntimeAvailable()) throw new Error('keycloak-proof: no container runtime; the proof does not skip');
  // The app callback page, on its own free port so parallel runs never share it.
  const app = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><title>App</title><p>Signed in</p>');
  });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  process.env.RICE_APP_REDIRECT = `http://127.0.0.1:${(app.address() as AddressInfo).port}/callback`;
  const keycloak = await startKeycloak(jarFor(KEYCLOAK_IMAGE));
  try {
    await seedRealms(adminClient(keycloak.baseUrl, keycloak.adminPassword), keycloak.baseUrl, keycloak.version);
  } catch (error) {
    stopKeycloak(keycloak.name);
    app.close();
    throw error;
  }
  process.env.RICE_KC_URL = keycloak.baseUrl;
  process.env.RICE_KC_ADMIN = keycloak.adminPassword;
  process.env.RICE_KC_VERSION = keycloak.version;
  console.log(`keycloak-proof: Keycloak ${keycloak.version} (${KEYCLOAK_IMAGE}) at ${keycloak.baseUrl}, container ${keycloak.name}`);
  return () => {
    stopKeycloak(keycloak.name);
    app.close();
  };
}
