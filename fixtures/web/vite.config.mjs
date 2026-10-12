import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The packages ship compiled output and a compiled stylex.css, so the consumer needs no StyleX plugin.
export default defineConfig({ plugins: [react()], build: { assetsInlineLimit: 0 } });
