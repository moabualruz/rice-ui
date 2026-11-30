import react from '@vitejs/plugin-react';
import { keycloakify } from 'keycloakify/vite-plugin';
import { defineConfig } from 'vite';

// Three Keycloak login themes, one per rice theme; a realm picks one as its login theme (rice is observatory). The mode
// follows the device's light or dark preference. The account console stays Keycloak's own (docs/auth.md).
export default defineConfig({
  plugins: [react(), keycloakify({ themeName: ['rice', 'rice-atelier', 'rice-terminal'], accountThemeImplementation: 'none' })],
});
